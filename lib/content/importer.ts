import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { MAX_IMAGE_BYTES, detectImageType } from "@/lib/media";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AdminUser } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { domainOf, hasErrors, type CoursePackage, type PackageLesson, type PackageQuestion, type Problem } from "@/lib/content/package";

/**
 * Imports a course package as drafts. Rules:
 *  - New courses, modules, lessons and questions are created unpublished.
 *  - Something imported earlier is updated only if nobody has edited it in the
 *    admin since (its current state still matches what was imported) and, for
 *    lessons, it isn't published (unless the admin asks to update published
 *    lessons too). Everything else is left exactly as it is.
 *  - Images in the package's media/ folder are uploaded once and reused.
 *  - Something imported and later deleted in the admin is not re-created.
 *  - Each module's question bank becomes an unpublished module practice quiz;
 *    new bank questions are added to that quiz on later imports.
 *  - Each exam in exams/exams.json becomes an unpublished timed mock exam whose
 *    pool is every question in its domains; new questions join it later.
 *  - Student records are never read or written.
 *  - Everything happens in one transaction: an error saves nothing.
 */

export type ItemAction = "create" | "update" | "unchanged" | "keep-edited" | "keep-published" | "deleted";
export type PlanItem = { kind: "course" | "objective" | "module" | "lesson" | "question" | "quiz" | "exam"; key: string; label: string; action: ItemAction };
export type ImportResult = { courseId: string | null; items: PlanItem[]; problems: Problem[]; applied: boolean };

type Db = Prisma.TransactionClient | PrismaClient;

/** Bank key used for exams/questions.json. */
const EXAM_BANK = "__exams";

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

const moduleHash = (m: { title: string; description: string | null }) => hash([m.title, m.description ?? null]);
const lessonHash = (l: { title: string; description: string | null; content: string; contentFormat: string | null; labId: string | null; labObjectives: string | null; labTasks: string | null }) =>
  hash([l.title, l.description ?? null, l.content, l.contentFormat, l.labId, l.labObjectives, l.labTasks]);
type HashedQuestion = {
  text: string;
  explanation: string;
  topic: string;
  difficulty: string;
  kind?: string;
  options: { text: string; correct: boolean; position?: number; match?: string | null; why?: string | null }[];
};
/** Single-answer questions hash exactly as before the other formats existed, so nothing re-imports. */
const questionHash = (q: HashedQuestion) => {
  const options = [...q.options].sort((a, b) => a.text.localeCompare(b.text));
  // An option's reason only counts once it has one, so questions without reasons keep the hash they had.
  const base = [q.text, q.explanation, q.topic, q.difficulty, options.map((o) => (o.why ? [o.text, o.correct, o.why] : [o.text, o.correct]))];
  if (!q.kind || q.kind === "single") return hash(base);
  return hash([...base, q.kind, options.map((o) => [o.position ?? 0, o.match ?? null])]);
};

function lessonData(lesson: PackageLesson) {
  return {
    title: lesson.title,
    description: lesson.description,
    content: lesson.content,
    contentFormat: "rich",
    labId: lesson.labId,
    labObjectives: lesson.labObjectives,
    labTasks: lesson.labTasks ? JSON.stringify(lesson.labTasks) : null,
  };
}

const questionData = (question: PackageQuestion) => ({
  text: question.text,
  explanation: question.explanation,
  topic: question.topic,
  difficulty: question.difficulty,
  kind: question.kind,
  options: question.options,
});

const optionRows = (options: PackageQuestion["options"]) =>
  options.map((o) => ({ text: o.text, isCorrect: o.correct, position: o.position ?? 0, match: o.match ?? null, why: o.why || null }));

/** Work out (and, with apply, perform) what an import would do. */
export type ImportOptions = { updatePublished?: boolean };

/** Lesson content with each package image (media/x.png) pointing at its uploaded copy. */
function withImages(content: string, ids: Map<string, string>) {
  return content.replace(/^(!\[[^\]]*\]\()media\/([A-Za-z0-9._-]+)\)$/gm, (line, start: string, name: string) => (ids.has(name) ? `${start}/media/${ids.get(name)})` : line));
}

/** A drawing with nothing active in it: no scripts, event handlers, links, embedded HTML or entities. */
function safeSvg(bytes: Uint8Array) {
  const text = Buffer.from(bytes).toString("utf8");
  return /^\s*<svg[\s>]/.test(text) && !/<script|<foreignObject|<!ENTITY|<!DOCTYPE|\son[a-z]+\s*=|href\s*=|<iframe|<object|<embed|javascript:/i.test(text);
}

/** Upload the package's images (or find the copy uploaded by an earlier import). Preview mode uploads nothing. */
async function packageImages(db: Db, pkg: CoursePackage, apply: boolean, problems: Problem[]) {
  const ids = new Map<string, string>();
  for (const [name, file] of Object.entries(pkg.mediaFiles)) {
    const bytes = new Uint8Array(await readFile(file));
    const filename = `package:${pkg.slug}/${name}`;
    const same = await db.mediaAsset.findMany({ where: { filename, size: bytes.byteLength }, select: { id: true, data: true } });
    const existing = same.find((asset) => Buffer.from(asset.data).equals(Buffer.from(bytes)));
    if (existing) {
      ids.set(name, existing.id);
      continue;
    }
    // SVG is only accepted from course packages (files in the project, not uploads), and only plain drawings.
    const mimeType = name.toLowerCase().endsWith(".svg") ? (safeSvg(bytes) ? "image/svg+xml" : null) : detectImageType(bytes);
    if (!mimeType || bytes.byteLength > MAX_IMAGE_BYTES) {
      problems.push({ file: `${pkg.slug}/media/${name}`, level: "error", message: "Images must be PNG, JPEG, GIF, WebP or plain SVG files (no scripts or links) of 5 MB or less." });
      continue;
    }
    if (!apply) {
      ids.set(name, `new-${name}`);
      continue;
    }
    const created = await db.mediaAsset.create({ data: { filename, mimeType, size: bytes.byteLength, data: Buffer.from(bytes) }, select: { id: true } });
    ids.set(name, created.id);
  }
  return ids;
}

async function sync(db: Db, pkg: CoursePackage, apply: boolean, options: ImportOptions = {}): Promise<ImportResult> {
  const items: PlanItem[] = [];
  const problems: Problem[] = [...pkg.problems];
  const note = (item: PlanItem) => items.push(item);
  const keyOf = (kind: string, key: string) => `${pkg.slug}/${kind}/${key}`;
  const records = new Map(
    (await db.contentImport.findMany({ where: { key: { startsWith: `${pkg.slug}/` } } })).map((record) => [record.key, record])
  );
  // Everything imported before is read in two queries up front, instead of one query per lesson
  // and per question: a course with a thousand questions otherwise takes seconds just to preview.
  const recordIds = (kind: string) => [...records.values()].filter((record) => record.kind === kind).map((record) => record.recordId);
  const currentLessons = new Map(
    (
      await db.lesson.findMany({
        where: { id: { in: recordIds("lesson") } },
        select: { id: true, title: true, description: true, content: true, contentFormat: true, labId: true, labObjectives: true, labTasks: true, isPublished: true },
      })
    ).map((lesson) => [lesson.id, lesson])
  );
  const currentQuestions = new Map(
    (
      await db.question.findMany({
        where: { id: { in: recordIds("question") } },
        select: {
          id: true,
          text: true,
          explanation: true,
          topic: true,
          difficulty: true,
          kind: true,
          options: { select: { text: true, isCorrect: true, position: true, match: true, why: true } },
          objectives: { select: { objectiveId: true } },
        },
      })
    ).map((question) => [question.id, question])
  );
  const remember = async (kind: string, key: string, recordId: string, contentHash: string) => {
    if (!apply) return;
    const fullKey = keyOf(kind, key);
    await db.contentImport.upsert({
      where: { key: fullKey },
      create: { key: fullKey, kind, recordId, contentHash },
      update: { recordId, contentHash },
    });
  };

  const imageIds = await packageImages(db, pkg, apply, problems);

  // Images must already be uploaded.
  const mediaIds = [...new Set(pkg.modules.flatMap((m) => m.lessons.flatMap((l) => l.mediaIds)))];
  if (mediaIds.length) {
    const found = new Set((await db.mediaAsset.findMany({ where: { id: { in: mediaIds } }, select: { id: true } })).map((m) => m.id));
    for (const mod of pkg.modules) {
      for (const lesson of mod.lessons) {
        for (const id of lesson.mediaIds) {
          if (!found.has(id)) problems.push({ file: `${pkg.slug}/modules/${mod.dir}/lessons/${lesson.file}`, level: "error", message: `Image /media/${id} hasn't been uploaded.` });
        }
      }
    }
  }

  // Course: created once; never overwritten afterwards (edit details in the admin).
  // It's found by the importer's own record first, so renaming the course or changing its URL slug
  // in the admin doesn't make it look deleted. The folder name is only used for a course never imported.
  const courseRecord = records.get(keyOf("course", "course"));
  const courseSelect = { id: true, name: true, imageUrl: true, isFree: true } as const;
  const existingCourse =
    (courseRecord ? await db.course.findUnique({ where: { id: courseRecord.recordId }, select: courseSelect }) : null) ??
    (await db.course.findUnique({ where: { slug: pkg.slug }, select: courseSelect }));
  let courseId: string | null = existingCourse?.id ?? null;
  if (existingCourse && courseRecord?.recordId !== existingCourse.id) {
    problems.push({
      file: `${pkg.slug}/course.json`,
      level: "error",
      message: `A course with the URL slug "${pkg.slug}" already exists and wasn't created by the importer. Change one of the slugs first.`,
    });
  } else if (!existingCourse && courseRecord) {
    note({ kind: "course", key: pkg.slug, label: pkg.details.name, action: "deleted" });
    problems.push({ file: `${pkg.slug}/course.json`, level: "error", message: "This course was imported before and then deleted in the admin, so it won't be re-created." });
  } else {
    note({ kind: "course", key: pkg.slug, label: pkg.details.name, action: existingCourse ? "unchanged" : "create" });
  }

  const blocked = problems.some((problem) => problem.level === "error");
  if (blocked && apply) return { courseId, items, problems, applied: false };

  if (apply && !courseId) {
    const course = await db.course.create({
      data: { ...pkg.details, imageUrl: pkg.image, slug: pkg.slug, price: 0, isPublished: false, isFree: pkg.free },
      select: { id: true },
    });
    courseId = course.id;
    await remember("course", "course", course.id, hash(pkg.details));
  } else if (apply && courseId && pkg.image && !existingCourse?.imageUrl) {
    // A logo added to course.json later is filled in, but never replaces an image set in the admin.
    await db.course.update({ where: { id: courseId }, data: { imageUrl: pkg.image } });
  }
  // Whether the course is free always follows course.json.
  if (apply && courseId && existingCourse && existingCourse.isFree !== pkg.free) {
    await db.course.update({ where: { id: courseId }, data: { isFree: pkg.free } });
  }

  // Objectives: missing codes are added; existing ones are left alone.
  const objectiveIds = new Map<string, string>();
  if (courseId) {
    for (const objective of await db.certificationObjective.findMany({ where: { courseId }, select: { id: true, code: true } })) objectiveIds.set(objective.code, objective.id);
  }
  for (const [index, objective] of pkg.objectives.entries()) {
    if (objectiveIds.has(objective.code)) continue;
    note({ kind: "objective", key: objective.code, label: `${objective.code} ${objective.title}`, action: "create" });
    if (apply && courseId) {
      const created = await db.certificationObjective.create({
        data: { courseId, code: objective.code, title: objective.title, description: objective.description, position: index + 1 },
        select: { id: true },
      });
      objectiveIds.set(objective.code, created.id);
    }
  }
  const linkObjectives = (codes: string[]) => codes.map((code) => objectiveIds.get(code)).filter((id): id is string => !!id);

  // Modules, lessons and questions.
  const lessonIds = new Map<string, string>();
  const moduleIds = new Map<string, string>();
  for (const [moduleIndex, mod] of pkg.modules.entries()) {
    const record = records.get(keyOf("module", mod.key));
    const fileHash = moduleHash(mod);
    let moduleId: string | null = null;
    let moduleAction: ItemAction = "create";
    if (record) {
      const current = courseId ? await db.module.findFirst({ where: { id: record.recordId, courseId }, select: { id: true, title: true, description: true } }) : null;
      if (!current) moduleAction = "deleted";
      else {
        moduleId = current.id;
        const edited = moduleHash(current) !== record.contentHash;
        moduleAction = edited ? "keep-edited" : record.contentHash === fileHash ? "unchanged" : "update";
      }
    }
    note({ kind: "module", key: mod.key, label: mod.title, action: moduleAction });
    if (moduleId) moduleIds.set(mod.key, moduleId);
    if (moduleAction === "deleted") continue; // its lessons are skipped too
    if (apply && courseId) {
      if (moduleAction === "create") {
        const created = await db.module.create({
          data: { courseId, title: mod.title, description: mod.description, position: moduleIndex + 1 },
          select: { id: true },
        });
        moduleId = created.id;
        moduleIds.set(mod.key, created.id);
        await remember("module", mod.key, created.id, fileHash);
      } else if (moduleAction === "update" && moduleId) {
        await db.module.update({ where: { id: moduleId }, data: { title: mod.title, description: mod.description } });
        await remember("module", mod.key, moduleId, fileHash);
      }
    }

    for (const [lessonIndex, lesson] of mod.lessons.entries()) {
      const data = lessonData({ ...lesson, content: withImages(lesson.content, imageIds) });
      const fileHashLesson = lessonHash(data);
      const lessonRecord = records.get(keyOf("lesson", lesson.key));
      let action: ItemAction = "create";
      let lessonId: string | null = null;
      if (lessonRecord) {
        const current = currentLessons.get(lessonRecord.recordId);
        if (!current) action = "deleted";
        else {
          lessonId = current.id;
          if (lessonHash(current) !== lessonRecord.contentHash) action = "keep-edited";
          else if (lessonRecord.contentHash === fileHashLesson) action = "unchanged";
          else action = current.isPublished && !options.updatePublished ? "keep-published" : "update";
        }
      }
      note({ kind: "lesson", key: lesson.key, label: `${lesson.key} ${lesson.title}`, action });
      if (lessonId) lessonIds.set(lesson.key, lessonId);
      if (!apply || !moduleId) continue;
      if (action === "create") {
        const created = await db.lesson.create({
          data: { ...data, moduleId, position: lessonIndex + 1, isPublished: false },
          select: { id: true },
        });
        lessonIds.set(lesson.key, created.id);
        const objectiveLinks = linkObjectives(lesson.objectives);
        if (objectiveLinks.length) await db.lessonObjective.createMany({ data: objectiveLinks.map((objectiveId) => ({ lessonId: created.id, objectiveId })) });
        await remember("lesson", lesson.key, created.id, fileHashLesson);
      } else if (action === "update" && lessonId) {
        await db.lesson.update({ where: { id: lessonId }, data });
        await db.lessonObjective.deleteMany({ where: { lessonId } });
        const objectiveLinks = linkObjectives(lesson.objectives);
        if (objectiveLinks.length) await db.lessonObjective.createMany({ data: objectiveLinks.map((objectiveId) => ({ lessonId: lessonId!, objectiveId })) });
        await remember("lesson", lesson.key, lessonId, fileHashLesson);
      }
    }
  }

  // Questions run after all lessons so they can point at lessons in any module.
  // The exam bank (exams/questions.json) is handled like one more module bank.
  const bank = new Map<string, { all: string[]; created: string[] }>();
  /** Database question id → exam domain ("1.0"), for drawing mock exams. */
  const questionDomains = new Map<string, string>();
  const questionDifficulty = new Map<string, string>();
  const questionTopic = new Map<string, string>();
  const banks = [
    ...pkg.modules
      .filter((mod) => !items.some((item) => item.kind === "module" && item.key === mod.key && item.action === "deleted"))
      .map((mod) => ({ key: mod.key, questions: mod.questions })),
    { key: EXAM_BANK, questions: pkg.examQuestions },
  ];
  for (const mod of banks) {
    const moduleBank = { all: [] as string[], created: [] as string[] };
    bank.set(mod.key, moduleBank);
    for (const question of mod.questions) {
      const data = questionData(question);
      const fileHashQuestion = questionHash(data);
      const record = records.get(keyOf("question", question.id));
      let action: ItemAction = "create";
      let questionId: string | null = null;
      if (record) {
        const current = currentQuestions.get(record.recordId);
        if (!current) action = "deleted";
        else {
          questionId = current.id;
          const currentHash = questionHash({ ...current, options: current.options.map((o) => ({ text: o.text, correct: o.isCorrect, position: o.position, match: o.match, why: o.why })) });
          action = currentHash !== record.contentHash ? "keep-edited" : record.contentHash === fileHashQuestion ? "unchanged" : "update";
        }
      }
      note({ kind: "question", key: question.id, label: question.text.slice(0, 90), action });
      const domain = domainOf(question.objectives);
      if (questionId) {
        moduleBank.all.push(questionId);
        if (domain) questionDomains.set(questionId, domain);
        questionDifficulty.set(questionId, data.difficulty);
        questionTopic.set(questionId, data.topic);
      }
      if (!apply || !courseId) continue;
      const lessonId = question.lessonKey ? (lessonIds.get(question.lessonKey) ?? null) : null;
      const fields = { text: data.text, explanation: data.explanation, topic: data.topic, difficulty: data.difficulty, kind: data.kind, lessonId };
      if (action === "create") {
        const created = await db.question.create({
          data: { ...fields, courseId, options: { create: optionRows(data.options) } },
          select: { id: true },
        });
        const links = linkObjectives(question.objectives);
        if (links.length) await db.questionObjective.createMany({ data: links.map((objectiveId) => ({ questionId: created.id, objectiveId })) });
        await remember("question", question.id, created.id, fileHashQuestion);
        moduleBank.all.push(created.id);
        moduleBank.created.push(created.id);
        if (domain) questionDomains.set(created.id, domain);
        questionDifficulty.set(created.id, data.difficulty);
        questionTopic.set(created.id, data.topic);
      } else if (action === "update" && questionId) {
        await db.question.update({ where: { id: questionId }, data: fields });
        await db.answerOption.deleteMany({ where: { questionId } });
        await db.answerOption.createMany({ data: optionRows(data.options).map((o) => ({ ...o, questionId: questionId! })) });
        await db.questionObjective.deleteMany({ where: { questionId } });
        const links = linkObjectives(question.objectives);
        if (links.length) await db.questionObjective.createMany({ data: links.map((objectiveId) => ({ questionId: questionId!, objectiveId })) });
        await remember("question", question.id, questionId, fileHashQuestion);
      } else if (action === "unchanged" && questionId) {
        // Objectives aren't part of the content hash, so an unchanged question can still have new
        // ones in the file: keep its links in step without counting it as an update.
        const wanted = linkObjectives(question.objectives).sort();
        const have = (currentQuestions.get(record!.recordId)?.objectives ?? []).map((link) => link.objectiveId).sort();
        if (wanted.join() !== have.join()) {
          await db.questionObjective.deleteMany({ where: { questionId } });
          if (wanted.length) await db.questionObjective.createMany({ data: wanted.map((objectiveId) => ({ questionId: questionId!, objectiveId })) });
        }
      }
    }
  }

  // Module practice quizzes, built from each module's question bank.
  for (const [moduleIndex, mod] of pkg.modules.entries()) {
    const moduleBank = bank.get(mod.key);
    if (!moduleBank || mod.questions.length === 0) continue;
    const title = `Module ${moduleIndex + 1} quiz: ${mod.title}`;
    const record = records.get(keyOf("quiz", mod.key));
    if (!record) {
      note({ kind: "quiz", key: mod.key, label: title, action: "create" });
      const moduleId = moduleIds.get(mod.key);
      if (!apply || !courseId || !moduleId) continue;
      const pool = [...new Set(moduleBank.all)];
      const quiz = await db.assessment.create({
        data: {
          title,
          description: `Practice questions covering ${mod.title}. Each attempt draws a fresh mix from the module's question bank.`,
          type: "PRACTICE",
          passingScore: 80,
          questionCount: Math.min(10, pool.length),
          shuffleQuestions: true,
          shuffleAnswers: true,
          isPublished: false,
          courseId,
          moduleId,
          questions: { create: pool.map((questionId, position) => ({ questionId, position })) },
        },
        select: { id: true },
      });
      await remember("quiz", mod.key, quiz.id, "module-quiz");
      continue;
    }
    const quiz = await db.assessment.findUnique({ where: { id: record.recordId }, select: { id: true, questions: { select: { questionId: true, position: true } } } });
    if (!quiz) {
      note({ kind: "quiz", key: mod.key, label: title, action: "deleted" });
      continue;
    }
    // New bank questions join the quiz; questions you removed from it stay removed.
    const newQuestions = apply ? moduleBank.created : mod.questions.filter((q) => !records.has(keyOf("question", q.id))).map((q) => q.id);
    note({ kind: "quiz", key: mod.key, label: title, action: newQuestions.length ? "update" : "unchanged" });
    if (!apply || !newQuestions.length) continue;
    let position = Math.max(-1, ...quiz.questions.map((q) => q.position));
    const linked = new Set(quiz.questions.map((q) => q.questionId));
    for (const questionId of newQuestions) {
      if (linked.has(questionId)) continue;
      await db.assessmentQuestion.create({ data: { assessmentId: quiz.id, questionId, position: ++position } });
    }
  }

  // Mock exams draw from every bank in the course, limited to their domains.
  const everyQuestion = [...bank.values()];
  // A hard exam ("difficulty": "Advanced") only takes questions of that difficulty, and a drill ("topics") only those topics.
  const inDomains = (ids: string[], weights: Record<string, number>, difficulties: string[] | null = null, topics: string[] | null = null) =>
    [...new Set(ids)].filter(
      (id) =>
        (questionDomains.get(id) ?? "") in weights &&
        (!difficulties || difficulties.includes(questionDifficulty.get(id) ?? "")) &&
        (!topics || topics.includes(questionTopic.get(id) ?? ""))
    );
  for (const exam of pkg.exams) {
    const record = records.get(keyOf("exam", exam.key));
    if (!record) {
      note({ kind: "exam", key: exam.key, label: exam.title, action: "create" });
      if (!apply || !courseId) continue;
      const pool = inDomains(everyQuestion.flatMap((b) => b.all), exam.weights, exam.difficulties, exam.topics);
      const created = await db.assessment.create({
        data: {
          title: exam.title,
          description: exam.description,
          type: "MOCK",
          passingScore: exam.passingScore,
          questionCount: exam.questionCount,
          timeLimitMinutes: exam.timeLimitMinutes,
          domainWeights: JSON.stringify(exam.weights),
          examLabs: exam.labs.length ? JSON.stringify(exam.labs) : null,
          labCount: exam.labCount,
          mode: exam.mode,
          shuffleQuestions: true,
          shuffleAnswers: true,
          isPublished: false,
          courseId,
          questions: { create: pool.map((questionId, position) => ({ questionId, position })) },
        },
        select: { id: true },
      });
      await remember("exam", exam.key, created.id, "mock-exam");
      continue;
    }
    const current = await db.assessment.findUnique({
      where: { id: record.recordId },
      select: { id: true, title: true, description: true, questionCount: true, timeLimitMinutes: true, examLabs: true, labCount: true, mode: true, questions: { select: { questionId: true, position: true } } },
    });
    if (!current) {
      note({ kind: "exam", key: exam.key, label: exam.title, action: "deleted" });
      continue;
    }
    // New questions in its domains join the exam; questions you removed stay removed.
    const fresh = apply
      ? inDomains(everyQuestion.flatMap((b) => b.created), exam.weights, exam.difficulties, exam.topics)
      : [...pkg.modules.flatMap((mod) => mod.questions), ...pkg.examQuestions]
          .filter(
            (q) =>
              !records.has(keyOf("question", q.id)) &&
              (domainOf(q.objectives) ?? "") in exam.weights &&
              (!exam.difficulties || exam.difficulties.includes(q.difficulty)) &&
              (!exam.topics || exam.topics.includes(q.topic))
          )
          .map((q) => q.id);
    // Exam labs come only from the package (there is nothing to edit them in the admin), so they always follow it.
    const labsJson = exam.labs.length ? JSON.stringify(exam.labs) : null;
    // The mode (practice or exam simulator) also always follows the package.
    // An exam simulator's format (title, item count, time) is set by the package too, so it stays in step.
    const simulator = exam.mode === "real";
    const formatChanged =
      simulator &&
      (current.title !== exam.title || current.description !== exam.description || current.questionCount !== exam.questionCount || current.timeLimitMinutes !== exam.timeLimitMinutes);
    const labsChanged = (current.examLabs ?? null) !== labsJson || current.labCount !== exam.labCount || current.mode !== exam.mode || formatChanged;
    note({ kind: "exam", key: exam.key, label: exam.title, action: fresh.length || labsChanged ? "update" : "unchanged" });
    if (apply && labsChanged) {
      await db.assessment.update({
        where: { id: current.id },
        data: {
          examLabs: labsJson,
          labCount: exam.labCount,
          mode: exam.mode,
          // The first time an exam gets labs, it also takes the package's question count and time, which allow for them.
          ...(!current.examLabs && labsJson ? { questionCount: exam.questionCount, timeLimitMinutes: exam.timeLimitMinutes } : {}),
          ...(simulator ? { title: exam.title, description: exam.description, questionCount: exam.questionCount, timeLimitMinutes: exam.timeLimitMinutes } : {}),
        },
      });
    }
    if (!apply || !fresh.length) continue;
    let position = Math.max(-1, ...current.questions.map((q) => q.position));
    const linked = new Set(current.questions.map((q) => q.questionId));
    for (const questionId of fresh) {
      if (linked.has(questionId)) continue;
      await db.assessmentQuestion.create({ data: { assessmentId: current.id, questionId, position: ++position } });
    }
  }

  return { courseId, items, problems, applied: apply };
}

/** Preview: what an import would do, plus every problem found. Writes nothing. */
export function previewImport(pkg: CoursePackage, options: ImportOptions = {}) {
  return sync(prisma, pkg, false, options);
}

export function summarise(items: PlanItem[]) {
  const count = (kind: PlanItem["kind"], action: ItemAction) => items.filter((item) => item.kind === kind && item.action === action).length;
  return (["course", "objective", "module", "lesson", "question", "quiz", "exam"] as const).map((kind) => ({
    kind,
    create: count(kind, "create"),
    update: count(kind, "update"),
    kept: count(kind, "keep-edited") + count(kind, "keep-published") + count(kind, "deleted"),
    unchanged: count(kind, "unchanged"),
  }));
}

/** Import for real, in one transaction. Refuses if the package has errors. */
export async function runImport(pkg: CoursePackage, admin: AdminUser, options: ImportOptions = {}): Promise<ImportResult> {
  if (hasErrors(pkg)) return { courseId: null, items: [], problems: pkg.problems, applied: false };
  return prisma.$transaction(
    async (tx) => {
      const result = await sync(tx, pkg, true, options);
      if (!result.applied || !result.courseId) return result;
      const changed = summarise(result.items).filter((t) => t.create || t.update);
      if (!changed.length) return result;
      const line = changed.map((t) => `${t.kind === "quiz" ? "quizze" : t.kind}s: ${t.create} new${t.update ? `, ${t.update} updated` : ""}`).join("; ");
      await recordAudit(tx, admin, {
        action: "content.import",
        targetType: "course",
        targetId: result.courseId,
        summary: `Imported course package "${pkg.slug}" as drafts (${line}).`,
      });
      return result;
    },
    { timeout: 120_000, maxWait: 10_000 }
  );
}

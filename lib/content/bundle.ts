import "server-only";
import { prisma } from "@/lib/prisma";
import type { AdminUser } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { detectImageType } from "@/lib/media";

/**
 * Course files: one JSON file holding everything about a course as it is in
 * this database (details, objectives, modules, lessons, question bank,
 * quizzes, lesson images, publish state and importer records). Download one
 * from a course's admin page and import it on another server to move the
 * course there exactly as it is.
 *
 * Importing creates the records in the file, or updates existing ones (same
 * ids) to match it. It never deletes anything and never touches students or
 * their progress, so importing the same file twice changes nothing.
 */

export const BUNDLE_FORMAT = "certpath-course";
export const BUNDLE_VERSION = 1;
export const MAX_BUNDLE_BYTES = 50 * 1024 * 1024;

type CourseRow = { id: string; name: string; slug: string; fullName: string; provider: string; category: string; level: string; description: string; imageUrl: string | null; price: number; isPublished: boolean };
type ObjectiveRow = { id: string; code: string; title: string; description: string | null; position: number };
type ModuleRow = { id: string; title: string; description: string | null; position: number };
type LessonRow = {
  id: string; moduleId: string; title: string; content: string; description: string | null; position: number; isPublished: boolean;
  contentFormat: string | null; labId: string | null; labObjectives: string | null; labTasks: string | null;
};
/** kind, position and match are missing in files from before the extra question formats. */
type QuestionRow = { id: string; text: string; explanation: string; topic: string; difficulty: string; lessonId: string | null; kind?: string };
type OptionRow = { id: string; questionId: string; text: string; isCorrect: boolean; position?: number; match?: string | null; why?: string | null };
type AssessmentRow = {
  id: string; title: string; description: string | null; type: string; passingScore: number; questionCount: number;
  shuffleQuestions: boolean; shuffleAnswers: boolean; isPublished: boolean; moduleId: string | null; lessonId: string | null;
  /** Mock exam settings; missing in files from before mock exams. */
  timeLimitMinutes?: number | null; domainWeights?: string | null;
};
type AssessmentQuestionRow = { id: string; assessmentId: string; questionId: string; position: number };
type ImportRow = { key: string; kind: string; recordId: string; contentHash: string };
type MediaRow = { id: string; filename: string; mimeType: string; data: string };

export type CourseBundle = {
  format: typeof BUNDLE_FORMAT;
  version: number;
  exportedAt: string;
  course: CourseRow;
  objectives: ObjectiveRow[];
  modules: ModuleRow[];
  lessons: LessonRow[];
  lessonObjectives: { lessonId: string; objectiveId: string }[];
  questions: QuestionRow[];
  options: OptionRow[];
  questionObjectives: { questionId: string; objectiveId: string }[];
  assessments: AssessmentRow[];
  assessmentQuestions: AssessmentQuestionRow[];
  contentImports: ImportRow[];
  media: MediaRow[];
};

const MEDIA_LINK = /\/media\/([a-z0-9]{10,40})/gi;

export async function exportCourse(courseId: string): Promise<CourseBundle | null> {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) return null;

  const [objectives, modules, lessons, questions, assessments] = await Promise.all([
    prisma.certificationObjective.findMany({ where: { courseId }, orderBy: { position: "asc" } }),
    prisma.module.findMany({ where: { courseId }, orderBy: { position: "asc" } }),
    prisma.lesson.findMany({ where: { module: { courseId } }, orderBy: [{ moduleId: "asc" }, { position: "asc" }] }),
    prisma.question.findMany({ where: { courseId }, include: { options: true, objectives: true }, orderBy: { createdAt: "asc" } }),
    prisma.assessment.findMany({ where: { courseId }, include: { questions: true }, orderBy: { createdAt: "asc" } }),
  ]);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const lessonObjectives = await prisma.lessonObjective.findMany({ where: { lessonId: { in: lessonIds } } });

  const recordIds = [course.id, ...objectives.map((o) => o.id), ...modules.map((m) => m.id), ...lessonIds, ...questions.map((q) => q.id), ...assessments.map((a) => a.id)];
  const contentImports = await prisma.contentImport.findMany({ where: { recordId: { in: recordIds } } });

  // Lesson images (and the course picture) are stored in the database; include every one the course uses.
  const mediaIds = new Set<string>();
  for (const text of [course.imageUrl ?? "", ...lessons.map((lesson) => lesson.content)]) {
    for (const match of text.matchAll(MEDIA_LINK)) mediaIds.add(match[1]);
  }
  const media = await prisma.mediaAsset.findMany({ where: { id: { in: [...mediaIds] } } });

  return {
    format: BUNDLE_FORMAT,
    version: BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    course: {
      id: course.id, name: course.name, slug: course.slug, fullName: course.fullName, provider: course.provider, category: course.category,
      level: course.level, description: course.description, imageUrl: course.imageUrl, price: course.price, isPublished: course.isPublished,
    },
    objectives: objectives.map(({ id, code, title, description, position }) => ({ id, code, title, description, position })),
    modules: modules.map(({ id, title, description, position }) => ({ id, title, description, position })),
    lessons: lessons.map(({ id, moduleId, title, content, description, position, isPublished, contentFormat, labId, labObjectives, labTasks }) => ({
      id, moduleId, title, content, description, position, isPublished, contentFormat, labId, labObjectives, labTasks,
    })),
    lessonObjectives: lessonObjectives.map(({ lessonId, objectiveId }) => ({ lessonId, objectiveId })),
    questions: questions.map(({ id, text, explanation, topic, difficulty, lessonId, kind }) => ({ id, text, explanation, topic, difficulty, lessonId, kind })),
    options: questions.flatMap((question) =>
      question.options.map(({ id, questionId, text, isCorrect, position, match, why }) => ({ id, questionId, text, isCorrect, position, match, why }))
    ),
    questionObjectives: questions.flatMap((question) => question.objectives.map(({ questionId, objectiveId }) => ({ questionId, objectiveId }))),
    assessments: assessments.map(({ id, title, description, type, passingScore, questionCount, shuffleQuestions, shuffleAnswers, isPublished, moduleId, lessonId, timeLimitMinutes, domainWeights }) => ({
      id, title, description, type, passingScore, questionCount, shuffleQuestions, shuffleAnswers, isPublished, moduleId, lessonId, timeLimitMinutes, domainWeights,
    })),
    assessmentQuestions: assessments.flatMap((assessment) => assessment.questions.map(({ id, assessmentId, questionId, position }) => ({ id, assessmentId, questionId, position }))),
    contentImports: contentImports.map(({ key, kind, recordId, contentHash }) => ({ key, kind, recordId, contentHash })),
    media: media.map(({ id, filename, mimeType, data }) => ({ id, filename, mimeType, data: Buffer.from(data).toString("base64") })),
  };
}

/* ---------- reading a file ---------- */

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const str = (value: unknown, max = 2_000_000) => typeof value === "string" && value.length <= max;
const optStr = (value: unknown, max = 2_000_000) => value === null || value === undefined || str(value, max);
const int = (value: unknown) => Number.isInteger(value);
const bool = (value: unknown) => typeof value === "boolean";
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const id = (value: unknown) => typeof value === "string" && ID.test(value);
const optId = (value: unknown) => value === null || value === undefined || id(value);

function list<T>(data: Record<string, unknown>, field: string, check: (row: Record<string, unknown>) => boolean, problems: string[]): T[] {
  const rows = data[field];
  if (!Array.isArray(rows)) {
    problems.push(`"${field}" is missing.`);
    return [];
  }
  rows.forEach((row, index) => {
    if (!isObject(row) || !check(row)) problems.push(`${field} #${index + 1} is not valid.`);
  });
  return rows as T[];
}

/** Check a parsed course file. Returns the bundle, or the problems found. */
export function readBundle(data: unknown): { bundle: CourseBundle } | { problems: string[] } {
  if (!isObject(data) || data.format !== BUNDLE_FORMAT) return { problems: ["This isn't a PassPath course file."] };
  if (data.version !== BUNDLE_VERSION) return { problems: [`This course file is version ${String(data.version)}; this site reads version ${BUNDLE_VERSION}. Update the site first.`] };
  const problems: string[] = [];
  const c = data.course;
  if (
    !isObject(c) || !id(c.id) || !str(c.name, 200) || !(typeof c.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.slug)) || !str(c.fullName, 300) ||
    !str(c.provider, 200) || !str(c.category, 200) || !str(c.level, 100) || !str(c.description, 20000) || !optStr(c.imageUrl, 2000) ||
    typeof c.price !== "number" || !bool(c.isPublished)
  ) {
    problems.push("The course details are not valid.");
  }
  const bundle = {
    ...data,
    objectives: list<ObjectiveRow>(data, "objectives", (r) => id(r.id) && str(r.code, 40) && str(r.title, 1000) && optStr(r.description, 5000) && int(r.position), problems),
    modules: list<ModuleRow>(data, "modules", (r) => id(r.id) && str(r.title, 300) && optStr(r.description, 5000) && int(r.position), problems),
    lessons: list<LessonRow>(
      data,
      "lessons",
      (r) => id(r.id) && id(r.moduleId) && str(r.title, 300) && str(r.content) && optStr(r.description, 5000) && int(r.position) && bool(r.isPublished) &&
        optStr(r.contentFormat, 20) && optStr(r.labId, 100) && optStr(r.labObjectives, 20000) && optStr(r.labTasks, 1000),
      problems
    ),
    lessonObjectives: list<{ lessonId: string; objectiveId: string }>(data, "lessonObjectives", (r) => id(r.lessonId) && id(r.objectiveId), problems),
    questions: list<QuestionRow>(data, "questions", (r) => id(r.id) && str(r.text, 10000) && str(r.explanation, 20000) && str(r.topic, 300) && str(r.difficulty, 40) && optId(r.lessonId) && (r.kind === undefined || ["single", "multi", "order", "match"].includes(r.kind as string)), problems),
    options: list<OptionRow>(
      data,
      "options",
      (r) => id(r.id) && id(r.questionId) && str(r.text, 5000) && bool(r.isCorrect) && (r.position === undefined || int(r.position)) && (r.match === undefined || optStr(r.match, 5000)) && (r.why === undefined || optStr(r.why, 5000)),
      problems
    ),
    questionObjectives: list<{ questionId: string; objectiveId: string }>(data, "questionObjectives", (r) => id(r.questionId) && id(r.objectiveId), problems),
    assessments: list<AssessmentRow>(
      data,
      "assessments",
      (r) => id(r.id) && str(r.title, 300) && optStr(r.description, 5000) && str(r.type, 40) && int(r.passingScore) && int(r.questionCount) &&
        bool(r.shuffleQuestions) && bool(r.shuffleAnswers) && bool(r.isPublished) && optId(r.moduleId) && optId(r.lessonId) &&
        (r.timeLimitMinutes === undefined || r.timeLimitMinutes === null || int(r.timeLimitMinutes)) && optStr(r.domainWeights, 2000),
      problems
    ),
    assessmentQuestions: list<AssessmentQuestionRow>(data, "assessmentQuestions", (r) => id(r.id) && id(r.assessmentId) && id(r.questionId) && int(r.position), problems),
    contentImports: list<ImportRow>(data, "contentImports", (r) => str(r.key, 300) && str(r.kind, 40) && id(r.recordId) && str(r.contentHash, 200), problems),
    media: list<MediaRow>(data, "media", (r) => id(r.id) && str(r.filename, 300) && ["image/png", "image/jpeg", "image/gif", "image/webp"].includes(String(r.mimeType)) && str(r.data, 10_000_000), problems),
  } as CourseBundle;
  if (problems.length) return { problems: problems.slice(0, 20) };

  // Every link must point at something inside the file.
  const has = (rows: { id: string }[]) => new Set(rows.map((row) => row.id));
  const objectiveIds = has(bundle.objectives), moduleIds = has(bundle.modules), lessonIds = has(bundle.lessons);
  const questionIds = has(bundle.questions), assessmentIds = has(bundle.assessments);
  const missing = (what: string) => problems.push(`The file refers to a ${what} that isn't in it.`);
  if (bundle.lessons.some((row) => !moduleIds.has(row.moduleId))) missing("module");
  if (bundle.lessonObjectives.some((row) => !lessonIds.has(row.lessonId) || !objectiveIds.has(row.objectiveId))) missing("lesson or objective");
  if (bundle.questions.some((row) => row.lessonId && !lessonIds.has(row.lessonId))) missing("lesson");
  if (bundle.options.some((row) => !questionIds.has(row.questionId))) missing("question");
  if (bundle.questionObjectives.some((row) => !questionIds.has(row.questionId) || !objectiveIds.has(row.objectiveId))) missing("question or objective");
  if (bundle.assessments.some((row) => (row.moduleId && !moduleIds.has(row.moduleId)) || (row.lessonId && !lessonIds.has(row.lessonId)))) missing("module or lesson");
  if (bundle.assessmentQuestions.some((row) => !assessmentIds.has(row.assessmentId) || !questionIds.has(row.questionId))) missing("quiz or question");
  for (const image of bundle.media) {
    if (detectImageType(Buffer.from(image.data, "base64")) !== image.mimeType) problems.push(`The image "${image.filename}" in the file is damaged or not an image.`);
  }
  if (problems.length) return { problems: [...new Set(problems)] };

  // Keep only the known fields, so unexpected extra data in a file can never reach the database.
  const pick = <T,>(row: T, keys: (keyof T)[]) => Object.fromEntries(keys.map((key) => [key, (row as Record<keyof T, unknown>)[key] ?? null])) as T;
  return {
    bundle: {
      format: BUNDLE_FORMAT,
      version: BUNDLE_VERSION,
      exportedAt: typeof data.exportedAt === "string" ? data.exportedAt.slice(0, 40) : "unknown date",
      course: pick(c as CourseRow, ["id", "name", "slug", "fullName", "provider", "category", "level", "description", "imageUrl", "price", "isPublished"]),
      objectives: bundle.objectives.map((r) => pick(r, ["id", "code", "title", "description", "position"])),
      modules: bundle.modules.map((r) => pick(r, ["id", "title", "description", "position"])),
      lessons: bundle.lessons.map((r) =>
        pick(r, ["id", "moduleId", "title", "content", "description", "position", "isPublished", "contentFormat", "labId", "labObjectives", "labTasks"])
      ),
      lessonObjectives: bundle.lessonObjectives.map((r) => pick(r, ["lessonId", "objectiveId"])),
      questions: bundle.questions.map((r) => pick(r, ["id", "text", "explanation", "topic", "difficulty", "lessonId", "kind"])),
      options: bundle.options.map((r) => pick(r, ["id", "questionId", "text", "isCorrect", "position", "match", "why"])),
      questionObjectives: bundle.questionObjectives.map((r) => pick(r, ["questionId", "objectiveId"])),
      assessments: bundle.assessments.map((r) =>
        pick(r, ["id", "title", "description", "type", "passingScore", "questionCount", "shuffleQuestions", "shuffleAnswers", "isPublished", "moduleId", "lessonId", "timeLimitMinutes", "domainWeights"])
      ),
      assessmentQuestions: bundle.assessmentQuestions.map((r) => pick(r, ["id", "assessmentId", "questionId", "position"])),
      contentImports: bundle.contentImports.map((r) => pick(r, ["key", "kind", "recordId", "contentHash"])),
      media: bundle.media.map((r) => pick(r, ["id", "filename", "mimeType", "data"])),
    },
  };
}

/* ---------- importing ---------- */

export type BundleCounts = Record<"modules" | "lessons" | "questions" | "quizzes" | "images", { create: number; update: number }>;

/** What importing would do, and anything that stops it. */
export async function planBundle(bundle: CourseBundle) {
  const sameSlug = await prisma.course.findUnique({ where: { slug: bundle.course.slug }, select: { id: true, fullName: true } });
  const blockers: string[] = [];
  if (sameSlug && sameSlug.id !== bundle.course.id) {
    blockers.push(
      `This site already has a different course with the address "${bundle.course.slug}" (${sameSlug.fullName}). ` +
        "It was created separately (for example by importing from content/courses), so the file can't update it. Delete that course first, or import this file on a site that doesn't have it."
    );
  }
  // Records with the file's ids that belong to a different course would be moved; refuse instead.
  const otherModule = await prisma.module.findFirst({ where: { id: { in: bundle.modules.map((m) => m.id) }, NOT: { courseId: bundle.course.id } }, select: { id: true } });
  const otherQuestion = await prisma.question.findFirst({ where: { id: { in: bundle.questions.map((q) => q.id) }, NOT: { courseId: bundle.course.id } }, select: { id: true } });
  if (otherModule || otherQuestion) blockers.push("Some records in the file belong to another course on this site. Nothing can be imported.");

  const count = async (ids: string[], existing: (ids: string[]) => Promise<number>) => {
    const found = ids.length ? await existing(ids) : 0;
    return { create: ids.length - found, update: found };
  };
  const counts: BundleCounts = {
    modules: await count(bundle.modules.map((r) => r.id), (ids) => prisma.module.count({ where: { id: { in: ids } } })),
    lessons: await count(bundle.lessons.map((r) => r.id), (ids) => prisma.lesson.count({ where: { id: { in: ids } } })),
    questions: await count(bundle.questions.map((r) => r.id), (ids) => prisma.question.count({ where: { id: { in: ids } } })),
    quizzes: await count(bundle.assessments.map((r) => r.id), (ids) => prisma.assessment.count({ where: { id: { in: ids } } })),
    images: await count(bundle.media.map((r) => r.id), (ids) => prisma.mediaAsset.count({ where: { id: { in: ids } } })),
  };
  return { courseExists: !!sameSlug, blockers, counts };
}

export async function importBundle(bundle: CourseBundle, admin: AdminUser) {
  const plan = await planBundle(bundle);
  if (plan.blockers.length) return { ...plan, applied: false };
  const b = bundle;
  const courseId = b.course.id;

  await prisma.$transaction(
    async (tx) => {
      const course = { ...b.course } as Partial<CourseRow>;
      delete course.id;
      await tx.course.upsert({ where: { id: courseId }, create: b.course, update: course });

      for (const { id, ...row } of b.objectives) {
        await tx.certificationObjective.upsert({ where: { id }, create: { id, courseId, ...row }, update: row });
      }
      for (const { id, ...row } of b.modules) {
        await tx.module.upsert({ where: { id }, create: { id, courseId, ...row }, update: row });
      }
      for (const { id, ...row } of b.lessons) {
        await tx.lesson.upsert({ where: { id }, create: { id, ...row }, update: row });
      }
      for (const { id, kind, ...rest } of b.questions) {
        // Files from before the extra formats have no kind: those questions are single-answer.
        const row = { ...rest, kind: kind ?? "single" };
        await tx.question.upsert({ where: { id }, create: { id, courseId, ...row }, update: row });
      }
      for (const { id, position, ...rest } of b.options) {
        const row = { ...rest, position: position ?? 0 };
        await tx.answerOption.upsert({ where: { id }, create: { id, ...row }, update: row });
      }
      for (const { id, ...row } of b.assessments) {
        await tx.assessment.upsert({ where: { id }, create: { id, courseId, ...row }, update: row });
      }
      for (const row of b.assessmentQuestions) {
        // The pair (quiz, question) is unique, so match on it rather than the row id.
        await tx.assessmentQuestion.upsert({
          where: { assessmentId_questionId: { assessmentId: row.assessmentId, questionId: row.questionId } },
          create: row,
          update: { position: row.position },
        });
      }
      for (const row of b.lessonObjectives) {
        await tx.lessonObjective.upsert({ where: { lessonId_objectiveId: row }, create: row, update: {} });
      }
      for (const row of b.questionObjectives) {
        await tx.questionObjective.upsert({ where: { questionId_objectiveId: row }, create: row, update: {} });
      }
      for (const row of b.contentImports) {
        await tx.contentImport.upsert({ where: { key: row.key }, create: row, update: { kind: row.kind, recordId: row.recordId, contentHash: row.contentHash } });
      }
      for (const { id, filename, mimeType, data } of b.media) {
        const bytes = Buffer.from(data, "base64");
        const exists = await tx.mediaAsset.findUnique({ where: { id }, select: { id: true } });
        if (!exists) await tx.mediaAsset.create({ data: { id, filename, mimeType, size: bytes.byteLength, data: bytes } });
      }

      const changed = Object.entries(plan.counts)
        .map(([kind, c]) => `${kind}: ${c.create} new, ${c.update} updated`)
        .join("; ");
      await recordAudit(tx, admin, {
        action: "content.bundle-import",
        targetType: "course",
        targetId: courseId,
        summary: `Imported course file for "${b.course.fullName}" (exported ${b.exportedAt}). ${changed}.`,
      });
    },
    { timeout: 120_000, maxWait: 10_000 }
  );
  return { ...plan, applied: true, courseId };
}

import "server-only";
import { MODULE_ACCESS } from "@/lib/billing/access";
import { prisma } from "@/lib/prisma";
import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import { findLab } from "@/lib/netsim/labs";
import { checkLessonAnswer, lessonCorrection, lessonFormat, parseLabTasks, questionIds } from "@/lib/lessons/content";

/** A lesson students may use: published, in a published course. Check guardModule(lesson.module) before using it. */
export async function findStudentLesson(lessonId: string) {
  return prisma.lesson.findFirst({
    where: { id: lessonId, isPublished: true, module: { course: { isPublished: true } } },
    select: { id: true, content: true, contentFormat: true, labId: true, labTasks: true, module: { select: MODULE_ACCESS } },
  });
}

/** Any lesson, published or not (admin preview). */
export async function findAnyLesson(lessonId: string) {
  return prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, content: true, contentFormat: true, labId: true, labTasks: true },
  });
}

type LessonRow = NonNullable<Awaited<ReturnType<typeof findAnyLesson>>>;

export function checkAnswer(lesson: LessonRow, questionId: string, value: string) {
  if (lessonFormat(lesson.contentFormat) !== "rich") return null;
  return checkLessonAnswer(lesson.content, questionId, value);
}

export function correctionText(lesson: LessonRow, correctionId: string) {
  if (lessonFormat(lesson.contentFormat) !== "rich") return null;
  return lessonCorrection(lesson.content, correctionId);
}

export function parseIdList(value: string | null | undefined): string[] {
  try {
    const list = JSON.parse(value ?? "[]");
    return Array.isArray(list) ? list.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** Remember a correct answer for a student (wrong answers are never stored). */
export async function recordCorrectAnswer(studentId: string, lesson: LessonRow, questionId: string) {
  const existing = await prisma.lessonActivity.findUnique({
    where: { studentId_lessonId: { studentId, lessonId: lesson.id } },
    select: { answers: true },
  });
  const valid = new Set(questionIds(lesson.content));
  const answers = Array.from(new Set([...parseIdList(existing?.answers), questionId])).filter((id) => valid.has(id));
  await prisma.lessonActivity.upsert({
    where: { studentId_lessonId: { studentId, lessonId: lesson.id } },
    create: { studentId, lessonId: lesson.id, answers: JSON.stringify(answers) },
    update: { answers: JSON.stringify(answers) },
  });
}

/**
 * Save the lesson's copy of its lab. The server re-grades the snapshot itself, so
 * the stored results (and completion) never depend on what the browser claims.
 * Standalone lab progress (LabProgress) is not touched.
 */
export async function saveLessonLab(studentId: string, lesson: LessonRow, snapshot: LabSnapshot) {
  const spec = lesson.labId ? findLab(lesson.labId) : undefined;
  if (!spec) return { error: "This lesson has no lab." as const };

  let results: boolean[];
  try {
    results = Lab.fromSnapshot(spec, snapshot).progress();
  } catch {
    return { error: "Could not grade this lab." as const };
  }

  const required = parseLabTasks(lesson.labTasks, spec.tasks.length);
  const complete = required.every((index) => results[index]);
  const existing = await prisma.lessonActivity.findUnique({
    where: { studentId_lessonId: { studentId, lessonId: lesson.id } },
    select: { labCompletedAt: true, labId: true },
  });
  // Completion is kept once earned for this lab, even if the student keeps experimenting.
  const completedAt = existing?.labId === spec.id && existing.labCompletedAt ? existing.labCompletedAt : complete ? new Date() : null;

  const data = { labId: spec.id, labSnapshot: JSON.stringify(snapshot), labResults: JSON.stringify(results), labCompletedAt: completedAt };
  const saved = await prisma.lessonActivity.upsert({
    where: { studentId_lessonId: { studentId, lessonId: lesson.id } },
    create: { studentId, lessonId: lesson.id, ...data },
    update: data,
    select: { updatedAt: true },
  });
  return { results, required, completed: complete, completedAt, savedAt: saved.updatedAt };
}

export async function lessonActivity(studentId: string, lesson: LessonRow) {
  const row = await prisma.lessonActivity.findUnique({
    where: { studentId_lessonId: { studentId, lessonId: lesson.id } },
  });
  if (!row) return { correct: [], lab: null };
  const valid = new Set(questionIds(lesson.content));
  let snapshot: LabSnapshot | null = null;
  try {
    snapshot = row.labSnapshot && row.labId === lesson.labId ? JSON.parse(row.labSnapshot) : null;
  } catch {
    snapshot = null;
  }
  return {
    correct: parseIdList(row.answers).filter((id) => valid.has(id)),
    lab: snapshot ? { snapshot, savedAt: row.updatedAt.getTime(), completedAt: row.labCompletedAt?.getTime() ?? null } : null,
  };
}

import "server-only";
import { prisma } from "@/lib/prisma";
import type { Access } from "@/lib/billing/access";
import { getActiveCourse } from "@/lib/active-course";
import { gradableSelect, isUsable, safeJson, shuffle, stableOrder, toGradable, type GradableQuestion } from "@/lib/assessments/exam";

/**
 * The daily review: a short, ungraded quiz on lessons the student has already
 * completed. Questions answered wrongly go to the back of the queue, so the day
 * ends with every question answered correctly.
 */

export const DAILY_COUNT = 10;
/** Of the day's questions, at most this many are ones the student got wrong before. */
const MAX_REVISITS = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The student's local date as YYYY-MM-DD, accepted if it's within a day of UTC (every time zone fits). */
export function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T12:00:00Z`);
  return Number.isFinite(time) && Math.abs(time - Date.now()) <= 1.6 * DAY_MS;
}

export type PoolQuestion = GradableQuestion & { lessonTitle: string };

/** Without a plan the daily review is locked, unless the student's current course is free. */
export async function reviewLocked(studentId: string, access: Access) {
  if (!access.billingOn || access.level !== "none") return false;
  const { active } = await getActiveCourse(studentId);
  return !active?.isFree;
}

/** Questions from lessons of the student's current course that they have completed and can still open. */
export async function reviewPool(studentId: string, access: Access): Promise<PoolQuestion[]> {
  const { active } = await getActiveCourse(studentId);
  if (!active) return [];
  // Without a plan, only free courses are open.
  if (access.level === "none" && !active.isFree) return [];
  const rows = await prisma.question.findMany({
    where: {
      lesson: {
        isPublished: true,
        progress: { some: { studentId } },
        module: { courseId: active.id, course: { isPublished: true }, ...(access.level === "trial" && !active.isFree ? { freeInTrial: true } : {}) },
      },
    },
    select: { ...gradableSelect, lesson: { select: { title: true } } },
  });
  return rows.map((row) => ({ ...toGradable(row), lessonTitle: row.lesson?.title ?? "" })).filter((q) => q.kind === "single" && isUsable(q));
}

/** The questions of a review that already exists (it keeps its questions even if the student switches course). */
export async function reviewQuestions(questionIds: string): Promise<PoolQuestion[]> {
  const ids = safeJson<string[]>(questionIds, []);
  const rows = await prisma.question.findMany({
    where: { id: { in: ids }, lesson: { isPublished: true } },
    select: { ...gradableSelect, lesson: { select: { title: true } } },
  });
  return rows.map((row) => ({ ...toGradable(row), lessonTitle: row.lesson?.title ?? "" })).filter((q) => q.kind === "single" && isUsable(q));
}

/**
 * Picks the day's questions: a few the student missed last time, then ones they
 * haven't seen, then the ones seen longest ago.
 */
export async function pickQuestions(studentId: string, pool: PoolQuestion[], count = DAILY_COUNT) {
  const stats = new Map(
    (await prisma.reviewStat.findMany({ where: { studentId, questionId: { in: pool.map((q) => q.id) } } })).map((s) => [s.questionId, s])
  );
  const missed = shuffle(pool.filter((q) => stats.get(q.id)?.lastRight === false)).slice(0, MAX_REVISITS);
  const chosen = new Set(missed.map((q) => q.id));
  const unseen = shuffle(pool.filter((q) => !stats.has(q.id) && !chosen.has(q.id)));
  const seen = pool
    .filter((q) => stats.has(q.id) && !chosen.has(q.id))
    .sort((a, b) => stats.get(a.id)!.lastSeenAt.getTime() - stats.get(b.id)!.lastSeenAt.getTime());
  const picked = [...missed, ...unseen, ...seen].slice(0, Math.min(count, pool.length));
  return shuffle(picked).map((q) => q.id);
}

/** Days in a row with a finished review, counting today or (if today isn't done yet) yesterday. */
export async function streak(studentId: string, today: string) {
  const done = await prisma.dailyReview.findMany({
    where: { studentId, completedAt: { not: null } },
    select: { day: true },
    orderBy: { day: "desc" },
    take: 400,
  });
  const days = new Set(done.map((d) => d.day));
  const step = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
  let cursor = days.has(today) ? today : step(today);
  let count = 0;
  while (days.has(cursor)) {
    count++;
    cursor = step(cursor);
  }
  return count;
}

type Review = { id: string; questionIds: string; queue: string; firstTry: string; completedAt: Date | null };

/** What the browser needs to show the review. Never includes which answer is right. */
export function reviewView(review: Review, pool: PoolQuestion[]) {
  const byId = new Map(pool.map((q) => [q.id, q]));
  const ids = safeJson<string[]>(review.questionIds, []);
  const queue = safeJson<string[]>(review.queue, []).filter((id) => byId.has(id));
  const firstTry = safeJson<Record<string, boolean>>(review.firstTry, {});
  const next = queue[0] ? byId.get(queue[0])! : null;
  return {
    total: ids.length,
    remaining: queue.length,
    firstTryRight: Object.values(firstTry).filter(Boolean).length,
    missed: ids.filter((id) => firstTry[id] === false).map((id) => ({ id, text: byId.get(id)?.text ?? "", lessonTitle: byId.get(id)?.lessonTitle ?? "" })),
    completed: !!review.completedAt,
    question: next
      ? {
          id: next.id,
          text: next.text,
          lessonTitle: next.lessonTitle,
          retry: firstTry[next.id] === false,
          options: stableOrder(
            next.options.map(({ id, text }) => ({ id, text })),
            `${review.id}:${next.id}`,
            (o) => o.id
          ),
        }
      : null,
  };
}

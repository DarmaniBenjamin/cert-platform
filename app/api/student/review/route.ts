import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentAccess } from "@/lib/billing/access";
import { safeJson } from "@/lib/assessments/exam";
import { DAILY_COUNT, pickQuestions, reviewLocked, reviewPool, reviewQuestions, reviewView, streak, validDay } from "@/lib/review/daily";

/**
 * The daily review.
 *   GET  ?day=YYYY-MM-DD                         today's review, or what's available to start
 *   POST { action: "start", day }                 draws today's questions
 *   POST { action: "answer", day, questionId, optionId }
 */

async function context(day: unknown) {
  const { student, access } = await currentAccess();
  if (!student) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  if (!validDay(day)) return { error: NextResponse.json({ error: "Invalid date." }, { status: 400 }) };
  return { student, access, day };
}

export async function GET(request: Request) {
  const ctx = await context(new URL(request.url).searchParams.get("day"));
  if ("error" in ctx) return ctx.error;
  const { student, access, day } = ctx;
  if (await reviewLocked(student.id, access)) return NextResponse.json({ status: "locked" });

  const [review, days] = await Promise.all([
    prisma.dailyReview.findUnique({ where: { studentId_day: { studentId: student.id, day } } }),
    streak(student.id, day),
  ]);
  if (review) return NextResponse.json({ status: review.completedAt ? "done" : "active", streak: days, review: reviewView(review, await reviewQuestions(review.questionIds)) });
  const pool = await reviewPool(student.id, access);
  if (!pool.length) return NextResponse.json({ status: "empty", streak: days });
  const lessons = new Set(pool.map((q) => q.lessonTitle)).size;
  return NextResponse.json({ status: "ready", streak: days, count: Math.min(DAILY_COUNT, pool.length), lessons });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const ctx = await context(body.day);
  if ("error" in ctx) return ctx.error;
  const { student, access, day } = ctx;
  if (await reviewLocked(student.id, access)) return NextResponse.json({ error: "Start your plan to use the daily review." }, { status: 403 });

  if (body.action === "start") {
    let review = await prisma.dailyReview.findUnique({ where: { studentId_day: { studentId: student.id, day } } });
    if (!review) {
      const ids = await pickQuestions(student.id, await reviewPool(student.id, access));
      if (!ids.length) return NextResponse.json({ error: "Finish a lesson first: the daily review asks about lessons you've completed." }, { status: 409 });
      try {
        review = await prisma.dailyReview.create({ data: { studentId: student.id, day, questionIds: JSON.stringify(ids), queue: JSON.stringify(ids) } });
      } catch {
        // Started in another tab at the same moment.
        review = await prisma.dailyReview.findUnique({ where: { studentId_day: { studentId: student.id, day } } });
      }
    }
    if (!review) return NextResponse.json({ error: "Unable to start the review." }, { status: 500 });
    return NextResponse.json({ status: review.completedAt ? "done" : "active", streak: await streak(student.id, day), review: reviewView(review, await reviewQuestions(review.questionIds)) });
  }

  if (body.action !== "answer" || typeof body.questionId !== "string" || typeof body.optionId !== "string") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const review = await prisma.dailyReview.findUnique({ where: { studentId_day: { studentId: student.id, day } } });
  if (!review) return NextResponse.json({ error: "Start today's review first." }, { status: 404 });
  const pool = await reviewQuestions(review.questionIds);
  const question = pool.find((q) => q.id === body.questionId);
  // A question can leave the pool (lesson unpublished, question deleted): drop it from the queue.
  const queue = safeJson<string[]>(review.queue, []).filter((id) => pool.some((q) => q.id === id));
  if (!question || queue[0] !== question.id) {
    return NextResponse.json({ error: "That question isn't the next one. Reload the page.", stale: true }, { status: 409 });
  }
  const option = question.options.find((o) => o.id === body.optionId);
  if (!option) return NextResponse.json({ error: "That answer doesn't belong to this question." }, { status: 400 });

  const correct = option.isCorrect;
  const firstTry = safeJson<Record<string, boolean>>(review.firstTry, {});
  const isFirst = !(question.id in firstTry);
  if (isFirst) firstTry[question.id] = correct;
  // Right: off the list. Wrong: to the back of the queue, asked again at the end.
  queue.shift();
  if (!correct) queue.push(question.id);
  const done = queue.length === 0;

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.dailyReview.updateMany({
      where: { id: review.id, queue: review.queue },
      data: { queue: JSON.stringify(queue), firstTry: JSON.stringify(firstTry), completedAt: done ? new Date() : null },
    });
    if (!saved.count) return null;
    if (isFirst) {
      // Only the first answer of the day says whether the student remembered it.
      await tx.reviewStat.upsert({
        where: { studentId_questionId: { studentId: student.id, questionId: question.id } },
        create: { studentId: student.id, questionId: question.id, seen: 1, wrong: correct ? 0 : 1, lastRight: correct, lastSeenAt: new Date() },
        update: { seen: { increment: 1 }, wrong: { increment: correct ? 0 : 1 }, lastRight: correct, lastSeenAt: new Date() },
      });
    }
    return tx.dailyReview.findUnique({ where: { id: review.id } });
  });
  if (!updated) return NextResponse.json({ error: "This review changed in another tab. Reload the page.", stale: true }, { status: 409 });

  return NextResponse.json({
    correct,
    correctOptionId: question.options.find((o) => o.isCorrect)!.id,
    explanation: question.explanation,
    // Why each option is right or wrong, now that the answer is in.
    reasons: Object.fromEntries(question.options.filter((o) => o.why).map((o) => [o.id, o.why])),
    requeued: !correct,
    status: done ? "done" : "active",
    streak: await streak(student.id, day),
    review: reviewView(updated, pool),
  });
}

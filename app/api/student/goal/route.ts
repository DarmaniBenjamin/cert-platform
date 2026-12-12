import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { getActiveCourse } from "@/lib/active-course";
import { validDay } from "@/lib/review/daily";
import { goalById, GOALS, type Goal } from "@/lib/goals";

/**
 * The student's own daily goal.
 *   GET  ?day=YYYY-MM-DD&tz=<minutes east of UTC>   today's progress, the last two weeks and the streak
 *   POST { goal: "light" | "steady" | "focused" }    picks a goal
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_DAYS = 14;

const previousDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

function count(map: Map<string, number>, day: string) {
  map.set(day, (map.get(day) ?? 0) + 1);
}

export async function GET(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const day = params.get("day");
  const tz = Number(params.get("tz") ?? 0);
  if (!validDay(day) || !Number.isInteger(tz) || Math.abs(tz) > 14 * 60) return NextResponse.json({ error: "Invalid date." }, { status: 400 });

  const since = new Date(Date.now() - 400 * DAY_MS);
  const [row, reviews, lessons, labs, { active }] = await Promise.all([
    prisma.student.findUnique({ where: { id: student.id }, select: { dailyGoal: true } }),
    prisma.dailyReview.findMany({ where: { studentId: student.id, completedAt: { not: null }, createdAt: { gte: since } }, select: { day: true } }),
    prisma.lessonProgress.findMany({ where: { studentId: student.id, completedAt: { gte: since } }, select: { completedAt: true } }),
    prisma.labProgress.findMany({ where: { studentId: student.id, completedAt: { gte: since } }, select: { completedAt: true } }),
    getActiveCourse(student.id),
  ]);

  // Completion times are UTC; count them on the student's own calendar.
  const localDay = (time: Date) => new Date(time.getTime() + tz * 60_000).toISOString().slice(0, 10);
  const reviewDays = new Set(reviews.map((review) => review.day));
  const lessonsOn = new Map<string, number>();
  const labsOn = new Map<string, number>();
  lessons.forEach((item) => count(lessonsOn, localDay(item.completedAt)));
  labs.forEach((item) => count(labsOn, localDay(item.completedAt)));
  // The review needs a finished lesson; until the first one, the review part counts as done.
  const firstLessonDay = [...lessonsOn.keys()].sort()[0] ?? null;
  const reviewPossible = (on: string) => !!firstLessonDay && firstLessonDay <= on;

  const goal = goalById(row?.dailyGoal) ?? null;
  const met = (on: string, g: Goal) =>
    (!g.review || !reviewPossible(on) || reviewDays.has(on)) && (lessonsOn.get(on) ?? 0) >= g.lessons && (labsOn.get(on) ?? 0) >= g.labs && (reviewDays.has(on) || (lessonsOn.get(on) ?? 0) + (labsOn.get(on) ?? 0) > 0);

  let streak = 0;
  if (goal) {
    let cursor = met(day, goal) ? day : previousDay(day);
    while (met(cursor, goal) && streak < 400) {
      streak++;
      cursor = previousDay(cursor);
    }
  }
  const recent: { day: string; met: boolean }[] = [];
  for (let i = 0, cursor = day; i < RECENT_DAYS; i++, cursor = previousDay(cursor)) recent.unshift({ day: cursor, met: !!goal && met(cursor, goal) });

  return NextResponse.json({
    goal: goal?.id ?? null,
    today: {
      review: { needed: !!goal?.review && reviewPossible(day), done: reviewDays.has(day) },
      lessons: { needed: goal?.lessons ?? 0, done: lessonsOn.get(day) ?? 0 },
      labs: { needed: goal?.labs ?? 0, done: labsOn.get(day) ?? 0 },
    },
    met: !!goal && met(day, goal),
    streak,
    recent,
    learnHref: active ? `/courses/${active.slug}/learn` : "/dashboard/courses",
  });
}

export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const goal = GOALS.find((item) => item.id === body?.goal);
  if (!goal) return NextResponse.json({ error: "Pick one of the goals." }, { status: 400 });
  await prisma.student.update({ where: { id: student.id }, data: { dailyGoal: goal.id } });
  return NextResponse.json({ ok: true });
}

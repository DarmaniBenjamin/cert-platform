export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";

export default async function DashboardPage() {
  const student = await getStudent();
  if (!student) return null;

  const [enrollments, completedLessons, completedLabs, attempts, examCount] =
    await Promise.all([
      prisma.enrollment.findMany({
        where: { studentId: student.id },
        include: {
          course: {
            include: {
              modules: {
                include: {
                  lessons: {
                    where: { isPublished: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.lessonProgress.count({
        where: { studentId: student.id },
      }),
      prisma.labProgress.count({
        where: { studentId: student.id },
      }),
      prisma.assessmentAttempt.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          assessment: {
            select: { title: true },
          },
        },
      }),
      prisma.assessmentAttempt.count({
        where: { studentId: student.id },
      }),
    ]);

  const totalLessons = enrollments.reduce(
    (sum, enrollment) =>
      sum +
      enrollment.course.modules.reduce(
        (moduleTotal, module) => moduleTotal + module.lessons.length,
        0
      ),
    0
  );

  const percent = totalLessons
    ? Math.min(100, Math.round((completedLessons / totalLessons) * 100))
    : 0;

  const stats = [
    ["Enrolled courses", enrollments.length],
    ["Lessons completed", completedLessons],
    ["Labs completed", completedLabs],
    ["Exams taken", examCount],
  ] as const;

  return (
    <div className="mx-auto max-w-6xl">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-500">
        Your learning space
      </p>

      <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">
        Welcome, {student.name}
      </h1>

      <p className="mt-3 text-muted">
        Pick up where you left off and keep building your skills.
      </p>

      <section className="mt-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-border bg-surface p-5"
          >
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-3 text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Learning progress</h2>
            <p className="mt-1 text-sm text-muted">
              {completedLessons} of {totalLessons} published lessons completed
            </p>
          </div>
          <span className="text-2xl font-semibold text-emerald-500">
            {percent}%
          </span>
        </div>

        <div className="mt-5 h-2 overflow-hidden rounded-full bg-surface-secondary">
          <div
            className="h-full rounded-full bg-emerald-500"
            style={{ width: `${percent}%` }}
          />
        </div>
      </section>

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Continue learning</h2>
          <Link
            href="/dashboard/courses"
            className="text-sm text-emerald-500"
          >
            All courses →
          </Link>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {enrollments.map(({ course }) => {
            const count = course.modules.reduce(
              (total, module) => total + module.lessons.length,
              0
            );

            return (
              <article
                key={course.id}
                className="rounded-2xl border border-border bg-surface p-5"
              >
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-500">
                  {course.provider}
                </p>
                <h3 className="mt-2 text-lg font-semibold">
                  {course.name} — {course.fullName}
                </h3>
                <p className="mt-2 text-sm text-muted">
                  {count} published lessons
                </p>
                <Link
                  href={`/courses/${course.slug}/learn`}
                  className="mt-5 inline-block rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Open course
                </Link>
              </article>
            );
          })}

          {!enrollments.length && (
            <p className="text-sm text-muted">
              No published courses are available yet.
            </p>
          )}
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Recent exam attempts</h2>

        {attempts.length ? (
          <ul className="mt-4 space-y-3">
            {attempts.map((attempt) => (
              <li
                key={attempt.id}
                className="flex justify-between gap-4 text-sm"
              >
                <span>{attempt.assessment.title}</span>
                <span
                  className={
                    attempt.passed ? "text-emerald-500" : "text-muted"
                  }
                >
                  {attempt.score}% {attempt.passed ? "Passed" : "Not passed"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Your exam results will appear here after you take an assessment.
          </p>
        )}
      </section>
    </div>
  );
}

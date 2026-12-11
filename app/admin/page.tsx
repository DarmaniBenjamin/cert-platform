import Link from "next/link";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin-auth";

export const instant = false;

function Stat({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="bg-background px-1 py-5 sm:px-5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl tabular-nums">{value.toLocaleString()}</dd>
      <dd className="mt-1 text-xs text-muted">{detail}</dd>
    </div>
  );
}

/**
 * How the free course is doing as a way in: students who started it, finished it (certificate),
 * and went on to a trial or a paid plan. Free access given by an admin doesn't count as a plan.
 */
async function freeCourseFunnel() {
  const free = await prisma.course.findFirst({ where: { isFree: true }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } });
  if (!free) return null;
  const started = { lessonProgress: { some: { lesson: { module: { courseId: free.id } } } } };
  const [starters, finished, trials, paying] = await Promise.all([
    prisma.student.count({ where: started }),
    prisma.certificate.count({ where: { courseId: free.id } }),
    prisma.student.count({ where: { ...started, subscription: { is: { status: "trialing" } } } }),
    prisma.student.count({ where: { ...started, subscription: { is: { status: { in: ["active", "past_due"] }, provider: { not: "admin" } } } } }),
  ]);
  return { name: free.name, starters, finished, trials, paying };
}

const percentOf = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}% of starters` : "no starters yet");

export default async function AdminDashboardPage() {
  await requireAdminPage();
  // Database reads happen per request (Prisma reads the clock), not at build time.
  await io();
  const [
    studentCount,
    courseCount,
    publishedCount,
    enrollmentCount,
    lessonCount,
    labCount,
    attemptCount,
    recentCourses,
    recentStudents,
    recentAttempts,
    funnel,
  ] = await Promise.all([
    prisma.student.count(),
    prisma.course.count(),
    prisma.course.count({ where: { isPublished: true } }),
    prisma.enrollment.count(),
    prisma.lessonProgress.count(),
    prisma.labProgress.count(),
    prisma.assessmentAttempt.count(),
    prisma.course.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            modules: true,
            questions: true,
            enrollments: true,
            assessments: true,
          },
        },
      },
    }),
    prisma.student.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            enrollments: true,
            lessonProgress: true,
            labProgress: true,
          },
        },
      },
    }),
    prisma.assessmentAttempt.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: {
        student: { select: { name: true, email: true } },
        assessment: { select: { title: true } },
      },
    }),
    freeCourseFunnel(),
  ]);

  const draftCount = courseCount - publishedCount;

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-[88.8889rem] min-[2400px]:max-w-[120rem] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        <section className="flex flex-col justify-between gap-6 border-b border-border pb-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="kicker">Admin</p>
            <h1 className="mt-4 text-4xl sm:text-5xl">Overview</h1>
            <p className="mt-3 text-[0.9375rem] leading-7 text-muted">
              {studentCount.toLocaleString()} students, {publishedCount.toLocaleString()} published course{publishedCount === 1 ? "" : "s"} and{" "}
              {enrollmentCount.toLocaleString()} enrolments so far.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link
              href="/admin/courses/new"
              className="rounded-md bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-[3px_3px_0_0_rgba(4,120,87,0.3)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0_0_rgba(4,120,87,0.3)]"
            >
              + New course
            </Link>
            <Link href="/admin/students" className="text-link text-sm">
              Students
            </Link>
            <Link href="/admin/messages" className="text-link text-sm">
              Messages
            </Link>
          </div>
        </section>

        <dl className="mt-8 grid grid-cols-2 gap-px border-y border-border bg-border md:grid-cols-3 xl:grid-cols-6">
          <Stat label="Students" value={studentCount} detail="accounts" />
          <Stat label="Courses" value={courseCount} detail={`${publishedCount} live · ${draftCount} draft${draftCount === 1 ? "" : "s"}`} />
          <Stat label="Enrolments" value={enrollmentCount} detail="student × course" />
          <Stat label="Lessons done" value={lessonCount} detail="all students" />
          <Stat label="Labs done" value={labCount} detail="all students" />
          <Stat label="Exam attempts" value={attemptCount} detail="quizzes and exams" />
        </dl>

        {funnel && (
          <section className="mt-8">
            <h2 className="text-xl">Free course: {funnel.name}</h2>
            <p className="mt-1 text-xs text-muted">Students who completed at least one lesson, and what they did next.</p>
            <dl className="mt-4 grid grid-cols-2 gap-px border-y border-border bg-border md:grid-cols-4">
              <Stat label="Started" value={funnel.starters} detail="at least one lesson done" />
              <Stat label="Finished" value={funnel.finished} detail={percentOf(funnel.finished, funnel.starters)} />
              <Stat label="On a free trial" value={funnel.trials} detail={percentOf(funnel.trials, funnel.starters)} />
              <Stat label="Paying" value={funnel.paying} detail={percentOf(funnel.paying, funnel.starters)} />
            </dl>
          </section>
        )}

        <div className="mt-10 grid gap-6 xl:grid-cols-[1.35fr_0.85fr]">
          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-5 sm:px-6">
              <div>
                <h2 className="text-xl">Recently added courses</h2>
                <p className="mt-1 text-xs text-muted">Your latest certification programs</p>
              </div>
              <Link href="/admin/courses" className="text-xs font-semibold text-emerald-600 transition hover:text-emerald-500 dark:text-emerald-400">
                Manage courses →
              </Link>
            </div>

            {recentCourses.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="font-semibold">No courses created yet</p>
                <p className="mt-2 text-sm text-muted">Create a course to start building your catalog.</p>
                <Link href="/admin/courses/new" className="mt-5 inline-flex rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
                  Create first course
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentCourses.map((course) => (
                  <div key={course.id} className="flex flex-col justify-between gap-4 px-5 py-5 transition hover:bg-background/50 sm:flex-row sm:items-center sm:px-6">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-semibold">{course.name}</p>
                        <span className={`rounded-full px-2.5 py-1 text-[0.625rem] font-semibold ${
                          course.isPublished
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }`}>
                          {course.isPublished ? "Published" : "Draft"}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-muted">{course.fullName}</p>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        <span>{course._count.modules} modules</span>
                        <span>{course._count.questions} questions</span>
                        <span>{course._count.assessments} assessments</span>
                        <span>{course._count.enrollments} enrollments</span>
                      </div>
                    </div>
                    <Link href={`/admin/courses/${course.id}`} className="shrink-0 text-sm font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400">
                      Manage →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-5 py-5 sm:px-6">
              <div>
                <h2 className="text-xl">New students</h2>
                <p className="mt-1 text-xs text-muted">Recently registered accounts</p>
              </div>
              <Link href="/admin/students" className="text-xs font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400">
                View all →
              </Link>
            </div>

            {recentStudents.length === 0 ? (
              <p className="px-6 py-12 text-center text-sm text-muted">No student accounts yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {recentStudents.map((student) => (
                  <div key={student.id} className="flex items-center gap-3 px-5 py-4 sm:px-6">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border font-display text-base font-semibold text-emerald-700 dark:text-emerald-400">
                      {student.name.trim().charAt(0).toUpperCase() || "S"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{student.name}</p>
                      <p className="truncate text-xs text-muted">{student.email}</p>
                      <p className="mt-1 text-[0.625rem] text-muted">
                        {student._count.enrollments} courses · {student._count.lessonProgress} lessons · {student._count.labProgress} labs
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="mt-6 overflow-hidden rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-5 py-5 sm:px-6">
            <div>
              <h2 className="text-xl">Recent assessment activity</h2>
              <p className="mt-1 text-xs text-muted">Latest recorded student attempts</p>
            </div>
          </div>

          {recentAttempts.length === 0 ? (
            <p className="px-6 py-10 text-sm text-muted">No assessment attempts have been recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34.4444rem] text-left">
                <thead className="bg-background/50 text-xs text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium sm:px-6">Student</th>
                    <th className="px-5 py-3 font-medium">Assessment</th>
                    <th className="px-5 py-3 font-medium">Score</th>
                    <th className="px-5 py-3 font-medium">Result</th>
                    <th className="px-5 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentAttempts.map((attempt) => (
                    <tr key={attempt.id} className="text-sm transition hover:bg-background/50">
                      <td className="px-5 py-4 sm:px-6">
                        <p className="font-medium">{attempt.student.name}</p>
                        <p className="mt-1 text-xs text-muted">{attempt.student.email}</p>
                      </td>
                      <td className="px-5 py-4">{attempt.assessment.title}</td>
                      <td className="px-5 py-4 tabular-nums">{attempt.score}%</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          attempt.passed
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                        }`}>
                          {attempt.passed ? "Passed" : "Not passed"}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-xs text-muted">{attempt.createdAt.toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <nav aria-label="Shortcuts" className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-6 text-sm">
          <span className="text-muted">Jump to:</span>
          <Link href="/admin/courses" className="text-link">Courses</Link>
          <Link href="/admin/labs" className="text-link">Labs</Link>
          <Link href="/admin/import" className="text-link">Import a course</Link>
          <Link href="/admin/billing" className="text-link">Billing</Link>
          <Link href="/admin/settings" className="text-link">Settings</Link>
        </nav>
      </div>
    </main>
  );
}

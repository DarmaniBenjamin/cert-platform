import Link from "next/link";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin-auth";

export const instant = false;

function StatCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: number;
  detail: string;
  icon: string;
}) {
  return (
    <div className="group rounded-2xl border border-border bg-surface p-5 transition duration-300 hover:-translate-y-1 hover:border-emerald-400/40 hover:shadow-xl hover:shadow-emerald-950/5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{label}</p>
          <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums">{value.toLocaleString()}</p>
          <p className="mt-2 text-xs text-muted">{detail}</p>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-lg text-emerald-500 transition group-hover:scale-110">
          {icon}
        </span>
      </div>
    </div>
  );
}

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
  ]);

  const draftCount = courseCount - publishedCount;

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-[1600px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        <section className="relative isolate overflow-hidden rounded-[2rem] border border-emerald-400/20 bg-gradient-to-br from-[#09251b] via-[#0d3024] to-[#102b32] px-6 py-9 text-white shadow-2xl shadow-emerald-950/10 sm:px-9 sm:py-11">
          <div className="pointer-events-none absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-40 right-1/3 -z-10 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />

          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-white/5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Administration workspace
              </div>
              <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
                Platform overview<span className="text-emerald-300">.</span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-7 text-emerald-50/70 sm:text-base">
                Manage your certification programs, monitor student activity and keep the Packetwise learning experience moving.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/admin/courses/new"
                className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-bold text-[#062016] transition hover:-translate-y-0.5 hover:bg-emerald-300"
              >
                + Create course
              </Link>
              <Link
                href="/admin/students"
                className="rounded-full border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                View students ↗
              </Link>
            </div>
          </div>

          <div className="mt-9 flex flex-wrap gap-x-7 gap-y-3 border-t border-white/10 pt-5 text-xs text-emerald-50/60">
            <span>{studentCount.toLocaleString()} registered students</span>
            <span>{publishedCount.toLocaleString()} published programs</span>
            <span>{enrollmentCount.toLocaleString()} course enrollments</span>
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-500">Platform activity</p>
              <h2 className="mt-2 text-xl font-semibold tracking-tight">At a glance</h2>
            </div>
            <span className="text-xs text-muted">Live database totals</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Students" value={studentCount} detail="Registered accounts" icon="♙" />
            <StatCard label="Courses" value={courseCount} detail={`${publishedCount} published · ${draftCount} drafts`} icon="▤" />
            <StatCard label="Enrollments" value={enrollmentCount} detail="Student course registrations" icon="◎" />
            <StatCard label="Lesson completions" value={lessonCount} detail="Recorded lesson progress" icon="✓" />
            <StatCard label="Lab completions" value={labCount} detail="Recorded practical lab progress" icon="⌘" />
            <StatCard label="Assessment attempts" value={attemptCount} detail="Recorded exam and quiz attempts" icon="▦" />
          </div>
        </section>

        <div className="mt-10 grid gap-6 xl:grid-cols-[1.35fr_0.85fr]">
          <section className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-5 sm:px-6">
              <div>
                <h2 className="font-semibold">Recently added courses</h2>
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
                <Link href="/admin/courses/new" className="mt-5 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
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
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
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

          <section className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-5 py-5 sm:px-6">
              <div>
                <h2 className="font-semibold">New students</h2>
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
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {student.name.trim().charAt(0).toUpperCase() || "S"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{student.name}</p>
                      <p className="truncate text-xs text-muted">{student.email}</p>
                      <p className="mt-1 text-[10px] text-muted">
                        {student._count.enrollments} courses · {student._count.lessonProgress} lessons · {student._count.labProgress} labs
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="mt-6 overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-5 py-5 sm:px-6">
            <div>
              <h2 className="font-semibold">Recent assessment activity</h2>
              <p className="mt-1 text-xs text-muted">Latest recorded student attempts</p>
            </div>
          </div>

          {recentAttempts.length === 0 ? (
            <p className="px-6 py-10 text-sm text-muted">No assessment attempts have been recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left">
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

        <section className="mt-8">
          <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">Quick access</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Link href="/admin/courses" className="rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-1 hover:border-emerald-400/40">
              <span className="text-xl text-emerald-500">▤</span>
              <p className="mt-3 font-semibold">Course management</p>
              <p className="mt-1 text-xs text-muted">Edit programs and learning content</p>
            </Link>
            <Link href="/admin/labs" className="rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-1 hover:border-emerald-400/40">
              <span className="text-xl text-emerald-500">⌘</span>
              <p className="mt-3 font-semibold">Interactive labs</p>
              <p className="mt-1 text-xs text-muted">Manage practical learning labs</p>
            </Link>
            <Link href="/admin/students" className="rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-1 hover:border-emerald-400/40">
              <span className="text-xl text-emerald-500">♙</span>
              <p className="mt-3 font-semibold">Student accounts</p>
              <p className="mt-1 text-xs text-muted">Review registrations and activity</p>
            </Link>
            <Link href="/admin/courses/new" className="rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-1 hover:border-emerald-400/40">
              <span className="text-xl text-emerald-500">＋</span>
              <p className="mt-3 font-semibold">Create a course</p>
              <p className="mt-1 text-xs text-muted">Add another certification program</p>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

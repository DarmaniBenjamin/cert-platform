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
                include: { lessons: { where: { isPublished: true } } },
              },
              learningProgress: {
                where: { studentId: student.id },
                select: { lastLessonId: true },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.lessonProgress.findMany({
        where: { studentId: student.id },
        select: { lessonId: true },
      }),
      prisma.labProgress.count({ where: { studentId: student.id } }),
      prisma.assessmentAttempt.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: "desc" },
        take: 4,
        include: { assessment: { select: { title: true } } },
      }),
      prisma.assessmentAttempt.count({ where: { studentId: student.id } }),
    ]);

  const completedLessonIds = new Set(completedLessons.map((item) => item.lessonId));
  const completedLessonCount = completedLessonIds.size;

  const totalLessons = enrollments.reduce(
    (sum, item) => sum + item.course.modules.reduce(
      (n, module) => n + module.lessons.length, 0
    ), 0
  );

  const enrolledLessonIds = new Set(
    enrollments.flatMap(({ course }) =>
      course.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id))
    )
  );

  const completedEnrolledLessons = [...completedLessonIds].filter(
    (id) => enrolledLessonIds.has(id)
  ).length;

  const percent = totalLessons
    ? Math.min(100, Math.round(completedEnrolledLessons / totalLessons * 100))
    : 0;
  const firstName = student.name.trim().split(/\s+/)[0] || student.name;
  // A student who hasn't started anything yet gets a first-visit welcome.
  const isNew = completedLessonCount === 0 && completedLabs === 0 && examCount === 0;

  const stats = [
    { label: "Enrolled courses", value: enrollments.length, icon: "▤", color: "text-sky-500 bg-sky-500/10" },
    { label: "Lessons completed", value: completedLessonCount, icon: "✓", color: "text-emerald-500 bg-emerald-500/10" },
    { label: "Labs completed", value: completedLabs, icon: "⌘", color: "text-violet-500 bg-violet-500/10" },
    { label: "Exams taken", value: examCount, icon: "◈", color: "text-amber-500 bg-amber-500/10" },
  ];

  return (
    <div className="space-y-8">
      <section className="relative isolate overflow-hidden rounded-[28px] border border-emerald-500/15 bg-[#071b16] px-6 py-9 text-white shadow-2xl shadow-emerald-950/10 sm:px-9">
        <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-80 w-80 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 right-1/3 -z-10 h-72 w-72 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[.25em] text-emerald-300">Your learning hub</p>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              {isNew ? `Welcome to Packetwise, ${firstName}!` : `Welcome back, ${firstName}.`}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-7 text-emerald-50/70">
              {isNew
                ? "Your account is ready. Start with the first lesson: each one walks you through the topic, then lets you practise it in a hands-on lab."
                : "Your next skill is one lesson away. Pick up where you left off and keep moving toward your certification."}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={enrollments[0] ? `/courses/${enrollments[0].course.slug}/learn` : "/dashboard/courses"} className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-[#062018] shadow-lg shadow-emerald-400/20 transition hover:-translate-y-0.5 hover:bg-emerald-300">{isNew ? "Start learning →" : "Continue learning →"}</Link>
              <Link href="/dashboard/labs" className="rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">Explore labs</Link>
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[.06] p-4 backdrop-blur-sm lg:min-w-[230px]">
            <div className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-full" style={{ background: "conic-gradient(#34d399 " + percent * 3.6 + "deg, rgba(255,255,255,.12) 0deg)" }}>
              <div className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-[#0a241c] text-lg font-bold">{percent}%</div>
            </div>
            <div><p className="text-sm font-semibold">Overall progress</p><p className="mt-1 text-xs leading-5 text-emerald-50/60">{completedEnrolledLessons} of {totalLessons} lessons completed</p></div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <article key={stat.label} className="rounded-2xl border border-border bg-surface p-5 transition duration-200 hover:-translate-y-1 hover:border-emerald-500/30 hover:shadow-xl">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">{stat.label}</span>
              <span className={"flex h-10 w-10 items-center justify-center rounded-xl text-base " + stat.color}>{stat.icon}</span>
            </div>
            <p className="mt-5 text-3xl font-bold tracking-tight">{stat.value}</p>
            <p className="mt-1 text-xs text-muted">Your learning activity</p>
          </article>
        ))}
      </section>

      <section className="grid gap-7 xl:grid-cols-[1.5fr_1fr]">
        <div>
          <div className="flex items-end justify-between gap-4">
            <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-emerald-500">Your pathway</p><h2 className="mt-2 text-xl font-semibold">Continue learning</h2></div>
            <Link href="/dashboard/courses" className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">All courses →</Link>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {enrollments.map(({ course }) => {
              const lessons = course.modules.flatMap((module) => module.lessons);
              const count = lessons.length;
              const completedCount = lessons.filter((lesson) => completedLessonIds.has(lesson.id)).length;
              const coursePercent = count ? Math.round((completedCount / count) * 100) : 0;
              const savedLessonId = course.learningProgress[0]?.lastLessonId;
              return (
                <article key={course.id} className="overflow-hidden rounded-2xl border border-border bg-surface transition hover:-translate-y-1 hover:shadow-xl">
                  <div className="h-1.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-500" />
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">{course.provider}</span>
                      <span className="text-xs text-muted">{count} lessons</span>
                    </div>
                    <h3 className="mt-4 text-lg font-semibold">{course.name}</h3>
                    <p className="mt-1 text-xs leading-5 text-muted">{course.fullName}</p>
                    <div className="mt-5 flex items-center justify-between text-xs">
                      <span className="text-muted">Course progress</span>
                      <span className="font-semibold">{coursePercent}%</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-secondary">
                      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${coursePercent}%` }} />
                    </div>
                    <p className="mt-2 text-[11px] text-muted">{completedCount} of {count} lessons completed</p>
                    <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                      <span className="text-xs text-muted">{course.level} · {course.category}</span>
                      <Link href={"/courses/" + course.slug + "/learn"} className="rounded-lg bg-surface-secondary px-3 py-2 text-xs font-bold transition hover:bg-emerald-500 hover:text-white">{savedLessonId ? "Resume lesson ↗" : "Start course ↗"}</Link>
                    </div>
                  </div>
                </article>
              );
            })}
            {!enrollments.length && <div className="rounded-2xl border border-dashed border-border bg-surface p-8 md:col-span-2"><p className="font-semibold">Your learning journey starts here</p><p className="mt-2 text-sm text-muted">You are not enrolled in a course yet. Your courses will appear here after enrolment.</p></div>}
          </div>
        </div>

        <aside className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-emerald-500">Stay on track</p>
          <h2 className="mt-2 text-lg font-semibold">Recent assessments</h2>
          {attempts.length ? (
            <div className="mt-5 space-y-3">
              {attempts.map((attempt) => (
                <div key={attempt.id} className="flex items-center gap-3 rounded-xl bg-background p-3">
                  <span className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-lg " + (attempt.passed ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500")}>{attempt.passed ? "✓" : "↗"}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{attempt.assessment.title}</p><p className="mt-1 text-[10px] text-muted">{attempt.createdAt.toLocaleDateString()}</p></div>
                  <span className={"text-sm font-bold " + (attempt.passed ? "text-emerald-500" : "text-muted")}>{attempt.score}%</span>
                </div>
              ))}
            </div>
          ) : <div className="mt-5 rounded-xl bg-background p-5"><p className="text-sm font-medium">No attempts yet</p><p className="mt-1 text-xs leading-5 text-muted">Your results will appear here after you complete an assessment.</p></div>}
          <Link href="/dashboard/exams" className="mt-5 flex items-center justify-center rounded-xl border border-border px-4 py-3 text-xs font-bold transition hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-300">Go to assessments →</Link>
        </aside>
      </section>
    </div>
  );
}

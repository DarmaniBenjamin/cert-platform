export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { VerifyBanner } from "@/components/student/account-forms";
import { CourseIcon } from "@/components/ui/course-icon";
import { DailyReview } from "@/components/student/daily-review";
import { CourseSwitcher } from "@/components/student/course-switcher";
import { getActiveCourse } from "@/lib/active-course";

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
    { label: "Courses", value: enrollments.length },
    { label: "Lessons done", value: completedLessonCount },
    { label: "Labs done", value: completedLabs },
    { label: "Exams taken", value: examCount },
  ];
  const { active, courses } = await getActiveCourse(student.id);
  const nextHref = active ? `/courses/${active.slug}/learn` : "/dashboard/courses";

  return (
    <div className="space-y-12">
      <section className="grid gap-8 border-b border-border pb-10 lg:grid-cols-[1fr_20rem] lg:items-end">
        <div className="max-w-2xl">
          <p className="rise rise-1 kicker">{isNew ? "Your first day" : "Your study desk"}</p>
          <h1 className="rise rise-2 mt-4 text-4xl leading-tight sm:text-5xl">
            {isNew ? `Welcome to PassPath, ${firstName}.` : `Welcome back, ${firstName}.`}
          </h1>
          <p className="mt-4 max-w-xl text-[0.9375rem] leading-7 text-muted">
            {isNew
              ? "Your account is ready. Start with the first lesson: it walks you through the topic, then you practise it in a lab."
              : "Pick up where you left off. One lesson and its lab is a good day's work."}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href={nextHref}
              data-tour="continue"
              className="rounded-md bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-[3px_3px_0_0_rgba(4,120,87,0.3)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0_0_rgba(4,120,87,0.3)]"
            >
              {isNew ? "Start the first lesson" : "Continue learning"}
            </Link>
            <Link href="/dashboard/labs" className="text-link text-sm">
              Practise in the labs
            </Link>
            <CourseSwitcher courses={courses.map(({ id, name }) => ({ id, name }))} activeId={active?.id ?? null} />
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">Overall progress</span>
            <span className="font-display text-4xl">{percent}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-sm bg-surface-secondary">
            <div className="grow-bar h-full bg-emerald-500" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">
            {completedEnrolledLessons} of {totalLessons} lessons completed
          </p>
          {!student.emailVerified && (
            <div className="mt-8">
              <VerifyBanner email={student.email} />
            </div>
          )}
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-px border-y border-border bg-border sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-background py-5 pr-4 [&:not(:nth-child(odd))]:pl-5 sm:[&:not(:first-child)]:pl-6">
            <dt className="text-xs text-muted">{stat.label}</dt>
            <dd className="mt-1 font-display text-3xl">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <DailyReview />

      <section className="grid gap-12 xl:grid-cols-[1.5fr_1fr]">
        <div>
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl">Your courses</h2>
            <Link href="/dashboard/courses" className="text-link text-sm">All courses</Link>
          </div>
          <div className="mt-5 border-t border-foreground/80">
            {enrollments.map(({ course }) => {
              const lessons = course.modules.flatMap((module) => module.lessons);
              const count = lessons.length;
              const completedCount = lessons.filter((lesson) => completedLessonIds.has(lesson.id)).length;
              const coursePercent = count ? Math.round((completedCount / count) * 100) : 0;
              const savedLessonId = course.learningProgress[0]?.lastLessonId;
              return (
                <article key={course.id} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-4 border-b border-border py-6 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-x-6">
                  <CourseIcon name={course.name} category={course.category} provider={course.provider} imageUrl={course.imageUrl} size={60} />
                  <div className="min-w-0">
                    <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-muted">
                      {course.provider} <span className="mx-1 text-border">/</span> {course.level}
                    </p>
                    <h3 className="mt-2 font-display text-2xl leading-tight">{course.name}</h3>
                    <p className="mt-1 text-sm text-muted">{course.fullName}</p>
                    <div className="mt-4 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-surface-secondary">
                        <div className="grow-bar h-full bg-emerald-500" style={{ width: `${coursePercent}%` }} />
                      </div>
                      <span className="shrink-0 font-mono text-xs text-muted">
                        {completedCount}/{count} · {coursePercent}%
                      </span>
                    </div>
                  </div>
                  <Link
                    href={"/courses/" + course.slug + "/learn"}
                    className="col-start-2 justify-self-start rounded-md border border-foreground/70 px-4 py-2.5 text-sm font-medium transition hover:border-emerald-500 hover:bg-emerald-500 hover:text-white sm:col-start-auto sm:justify-self-end"
                  >
                    {savedLessonId ? "Resume lesson →" : "Start course →"}
                  </Link>
                </article>
              );
            })}
            {!enrollments.length && (
              <div className="border-b border-border py-8">
                <p className="font-medium">No courses yet</p>
                <p className="mt-2 text-sm text-muted">You&apos;re not enrolled in a course yet. Courses show up here as soon as they&apos;re published.</p>
              </div>
            )}
          </div>
        </div>

        <aside>
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl">Recent exams</h2>
            <span className="flex gap-4">
              <Link href="/dashboard/readiness" className="text-link text-sm">Readiness</Link>
              <Link href="/dashboard/exams" className="text-link text-sm">All exams</Link>
            </span>
          </div>
          {attempts.length ? (
            <ul className="mt-5 border-t border-foreground/80">
              {attempts.map((attempt) => (
                <li key={attempt.id} className="flex items-center gap-4 border-b border-border py-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{attempt.assessment.title}</p>
                    <p className="mt-1 text-xs text-muted">
                      {attempt.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · {attempt.passed ? "passed" : "not passed yet"}
                    </p>
                  </div>
                  <span className={`font-display text-2xl ${attempt.passed ? "text-emerald-600 dark:text-emerald-400" : "text-muted"}`}>{attempt.score}%</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5 border-t border-foreground/80 pt-5 text-sm leading-6 text-muted">
              No exams yet. When you&apos;ve finished a few modules, try a timed practice exam: the score tells you what to go back to.
            </p>
          )}
        </aside>
      </section>
    </div>
  );
}

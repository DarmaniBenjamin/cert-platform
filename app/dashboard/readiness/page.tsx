export const instant = false;

import Link from "next/link";
import { getStudent } from "@/lib/student-auth";
import { getActiveCourse } from "@/lib/active-course";
import { courseReadiness, type Verdict } from "@/lib/readiness";
import { CourseSwitcher } from "@/components/student/course-switcher";

const VERDICTS: Record<Verdict, { title: string; text: string; tone: string }> = {
  ready: {
    title: "You're ready to book the exam",
    text: "Strong in every area and passing full practice exams. Keep the daily review going until exam day.",
    tone: "text-emerald-600 dark:text-emerald-400",
  },
  close: {
    title: "Almost there",
    text: "Close the gaps below, then pass the full practice exam twice before you book.",
    tone: "text-emerald-600 dark:text-emerald-400",
  },
  building: {
    title: "Building up",
    text: "Keep working through the lessons, and take topic exams as you finish each area.",
    tone: "text-amber-600 dark:text-amber-400",
  },
  start: {
    title: "Just getting started",
    text: "Work through the lessons in order. Your readiness rises as you finish them and practise with exams.",
    tone: "text-muted",
  },
};

const barColor = (score: number) => (score >= 75 ? "bg-emerald-500" : score >= 50 ? "bg-amber-500" : "bg-red-500");

/** Exam readiness for the student's current course: one score per exam area, and what to do next. */
export default async function ReadinessPage() {
  const student = await getStudent();
  if (!student) return null;
  const { active, courses } = await getActiveCourse(student.id);
  const result = active ? await courseReadiness(student.id, active.id) : null;

  return (
    <div className="space-y-12">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="rise rise-1 kicker">{active ? `${active.name} readiness` : "Readiness"}</p>
          <CourseSwitcher courses={courses.map(({ id, name }) => ({ id, name }))} activeId={active?.id ?? null} />
        </div>
        <h1 className="rise rise-2 mt-3 text-4xl">Am I ready for the exam?</h1>
        <p className="mt-3 max-w-2xl text-[0.9375rem] leading-7 text-muted">
          One score for each area of the exam, from the lessons you&apos;ve finished and your recent practice exams, weighted like the real exam.
        </p>
      </header>

      {!result ? (
        <p className="rounded-md border border-dashed border-border p-8 text-sm text-muted">
          Readiness is worked out for certification courses with a full practice exam.{" "}
          <Link href="/dashboard/courses" className="text-link">
            See your courses
          </Link>
          .
        </p>
      ) : (
        <>
          <section className="grid gap-8 lg:grid-cols-[18rem_1fr] lg:items-center">
            <div className="flex items-center gap-6 lg:block">
              <p className="font-display text-7xl leading-none tabular-nums">
                {result.overall}
                <span className="text-3xl text-muted">%</span>
              </p>
              <div className="lg:mt-4">
                <p className={`text-lg font-semibold ${VERDICTS[result.verdict].tone}`}>{VERDICTS[result.verdict].title}</p>
                <p className="mt-1 text-sm leading-6 text-muted">{VERDICTS[result.verdict].text}</p>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">
              <p className="kicker">Focus next</p>
              <p className="mt-3 text-lg font-semibold">
                {result.weakest.code} {result.weakest.title} <span className="font-mono text-sm font-normal text-muted">· {result.weakest.score}%</span>
              </p>
              {result.weakest.next.length > 0 ? (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {result.weakest.next.map((lesson) => (
                    <li key={lesson.href}>
                      <Link href={lesson.href} className="text-link">
                        {lesson.number} {lesson.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">Every lesson in this area is done: practise it with the topic exam.</p>
              )}
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                {result.weakest.topicExam && (
                  <Link href={`/courses/${result.course.slug}/assessments/${result.weakest.topicExam.id}`} className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Take {result.weakest.topicExam.title.replace(/:.*/, "")} →
                  </Link>
                )}
                <Link href={`/courses/${result.course.slug}/assessments/${result.fullExam.id}`} className="text-link">
                  {result.fullExam.title}
                </Link>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-2xl">By exam area</h2>
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {result.domains.map((domain) => (
                <li key={domain.code} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,16rem)_1fr_3.5rem] sm:items-center">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {domain.code} {domain.title}
                      </p>
                      <p className="font-mono text-[0.6875rem] text-muted">{domain.weight}% of the exam</p>
                    </div>
                    <p className="font-mono text-sm tabular-nums sm:hidden">{domain.score}%</p>
                  </div>
                  <div>
                    <div className="h-2 overflow-hidden rounded-sm bg-surface-secondary">
                      <div className={`grow-bar h-full ${barColor(domain.score)}`} style={{ width: `${domain.score}%` }} />
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      Lessons {domain.lessons.done}/{domain.lessons.total}
                      {" · "}
                      {domain.exam ? `Practice exams ${Math.round((domain.exam.correct / domain.exam.total) * 100)}% of ${domain.exam.total} answers` : "No practice exam results yet"}
                      {domain.topicExam && (
                        <>
                          {" · "}
                          <Link href={`/courses/${result.course.slug}/assessments/${domain.topicExam.id}`} className="text-link">
                            Practise
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  <p className="hidden font-mono text-sm tabular-nums sm:block sm:text-right">{domain.score}%</p>
                </li>
              ))}
            </ul>
          </section>

          <details className="rounded-md border border-border px-5 py-4 text-sm leading-7 text-muted">
            <summary className="cursor-pointer font-medium text-foreground">How this is worked out</summary>
            <p className="mt-2">
              Each area&apos;s score is 35% the lessons you&apos;ve finished in it and 65% your accuracy in it on your last 5 practice exams, lab tasks included.
              Until an area has at least 10 answered exam questions, only its lessons count, at half weight, so it can reach 50% at most: finishing lessons
              alone doesn&apos;t prove you&apos;re ready. The overall score weights each area by its share of the real exam.
            </p>
            <p className="mt-2">
              &ldquo;Ready to book&rdquo; needs 85% overall, at least 75% in every area, and two passes of the full practice exam in your recent attempts (
              {result.fullExam.recentPasses} of {result.fullExam.recentAttempts} so far).
            </p>
          </details>
        </>
      )}
    </div>
  );
}

export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { getAccess } from "@/lib/billing/access";
import { ExamHub } from "@/components/student/exam-hub";
import { getActiveCourse } from "@/lib/active-course";
import { CourseSwitcher } from "@/components/student/course-switcher";

const HISTORY = 8;

export default async function StudentExamsPage({ searchParams }: { searchParams: Promise<{ history?: string }> }) {
  const student = await getStudent();
  if (!student) return null;
  const showAll = (await searchParams).history === "all";
  // Only the course the student is studying now.
  const [{ active, courses }, access] = await Promise.all([getActiveCourse(student.id), getAccess(student.id)]);
  const scope = { studentId: student.id, assessment: { courseId: active?.id ?? "" } };
  const [attempts, attemptCount] = await Promise.all([
    prisma.assessmentAttempt.findMany({
      where: scope,
      orderBy: { createdAt: "desc" },
      take: showAll ? 200 : HISTORY,
      include: { assessment: { select: { title: true, type: true, course: { select: { name: true } } } } },
    }),
    prisma.assessmentAttempt.count({ where: scope }),
  ]);

  return (
    <div className="space-y-14">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="rise rise-1 kicker">{active ? `${active.name} exams` : "Exams"}</p>
          <CourseSwitcher courses={courses.map(({ id, name }) => ({ id, name }))} activeId={active?.id ?? null} />
        </div>
        <h1 className="rise rise-2 mt-3 text-4xl">Test yourself</h1>
        <p className="mt-3 max-w-2xl text-[0.9375rem] leading-7 text-muted">
          Mock exams are timed and weighted like the real exam; module quizzes are short and untimed. The daily review on your overview covers what you&apos;ve already finished.
        </p>
        <Link href="/dashboard/readiness" className="mt-4 inline-block text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          Am I ready for the exam? See your readiness →
        </Link>
      </header>

      {active ? <ExamHub course={active} studentId={student.id} access={access} /> : <p className="text-sm text-muted">You&apos;re not enrolled in a course yet.</p>}

      <section>
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl">Your attempts</h2>
          {attemptCount > HISTORY && (
            <Link href={showAll ? "/dashboard/exams" : "/dashboard/exams?history=all#history"} className="text-link text-sm">
              {showAll ? "Show recent only" : `Show all ${attemptCount}`}
            </Link>
          )}
        </div>
        <div id="history" className="mt-4 border-t border-foreground/80">
          {attempts.length ? (
            <table className="w-full text-sm">
              <tbody className="divide-y divide-border">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 pr-4">
                      <span className="block font-medium">{a.assessment.title}</span>
                      <span className="text-xs text-muted">{a.assessment.type === "MOCK" ? "Mock exam" : "Quiz"}</span>
                    </td>
                    <td className="hidden py-3 pr-4 font-mono text-xs text-muted sm:table-cell">
                      {a.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs text-muted">
                      {a.correct}/{a.total}
                    </td>
                    <td className={`w-16 py-3 text-right font-display text-xl ${a.passed ? "text-emerald-600 dark:text-emerald-400" : "text-muted"}`}>{a.score}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="pt-5 text-sm text-muted">Your finished exams and quizzes appear here.</p>
          )}
        </div>
      </section>
    </div>
  );
}

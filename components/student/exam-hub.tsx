import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { canOpenModule, type Access } from "@/lib/billing/access";

/**
 * Exams and quizzes for one course, compact: mock exams first, then one line
 * per module quiz, each with the student's best score.
 */
export async function ExamHub({ course, studentId, access }: { course: { id: string; slug: string; name: string }; studentId: string | null; access: Access }) {
  const [assessments, bestRows] = await Promise.all([
    prisma.assessment.findMany({
      where: { courseId: course.id, isPublished: true, questions: { some: {} } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        passingScore: true,
        questionCount: true,
        timeLimitMinutes: true,
        module: { select: { freeInTrial: true, position: true } },
        course: { select: { isFree: true } },
        _count: { select: { questions: true } },
      },
    }),
    studentId
      ? prisma.assessmentAttempt.groupBy({ by: ["assessmentId"], where: { studentId, assessment: { courseId: course.id } }, _max: { score: true }, _count: true })
      : Promise.resolve([]),
  ]);
  const bestOf = new Map(bestRows.map((row) => [row.assessmentId, { score: row._max.score ?? 0, tries: row._count }]));
  const href = (id: string) => `/courses/${course.slug}/assessments/${id}`;
  const open = (a: (typeof assessments)[number]) => canOpenModule(access, { freeInTrial: a.module?.freeInTrial ?? false, course: a.course });

  const exams = assessments.filter((a) => a.type === "MOCK");
  const [main, ...others] = [...exams].sort((a, b) => b.questionCount - a.questionCount);
  const wide = others.filter((a) => !a.title.toLowerCase().startsWith("topic exam"));
  const topics = others.filter((a) => a.title.toLowerCase().startsWith("topic exam"));
  const quizzes = assessments.filter((a) => a.type !== "MOCK").sort((a, b) => (a.module?.position ?? 0) - (b.module?.position ?? 0));
  const count = (a: (typeof assessments)[number]) => Math.min(a.questionCount, a._count.questions);

  const best = (id: string, pass: number) => {
    const b = bestOf.get(id);
    if (!b) return <span className="font-mono text-[0.6875rem] text-muted">not taken</span>;
    return (
      <span className={`font-mono text-[0.6875rem] ${b.score >= pass ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
        best {b.score}% · {b.tries} {b.tries === 1 ? "try" : "tries"}
      </span>
    );
  };
  const lock = (
    <span className="inline-flex items-center gap-1 text-xs text-muted">
      <span aria-hidden>🔒</span> Full plan
    </span>
  );

  if (!assessments.length) {
    return <p className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted">No exams or quizzes are published for {course.name} yet.</p>;
  }

  return (
    <div className="space-y-10">
      {main && (
        <section>
          <h3 className="kicker">Mock exams</h3>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Link
              href={href(main.id)}
              className="group relative overflow-hidden rounded-md border border-emerald-500/40 bg-emerald-500/[0.06] p-6 transition hover:border-emerald-500"
            >
              <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                {count(main)} questions · {main.timeLimitMinutes ? `${main.timeLimitMinutes} min` : "untimed"} · pass {main.passingScore}%
              </p>
              <p className="mt-3 font-display text-2xl leading-tight">{main.title}</p>
              {main.description && <p className="mt-2 max-w-xl text-sm leading-6 text-muted">{main.description}</p>}
              <div className="mt-5 flex items-center justify-between gap-4">
                {best(main.id, main.passingScore)}
                {open(main) ? <span className="text-sm font-semibold text-emerald-700 transition group-hover:translate-x-0.5 dark:text-emerald-400">Start →</span> : lock}
              </div>
            </Link>
            <div className="grid gap-3">
              {wide.map((a) => (
                <Link key={a.id} href={href(a.id)} className="group flex flex-col justify-between rounded-md border border-border bg-surface p-5 transition hover:border-emerald-500/50">
                  <div>
                    <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-muted">
                      {count(a)} questions · {a.timeLimitMinutes ? `${a.timeLimitMinutes} min` : "untimed"}
                    </p>
                    <p className="mt-2 font-semibold">{a.title}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    {best(a.id, a.passingScore)}
                    {open(a) ? <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Start →</span> : lock}
                  </div>
                </Link>
              ))}
            </div>
          </div>
          {topics.length > 0 && (
            <>
              <p className="mt-6 text-sm text-muted">One topic at a time · {count(topics[0])} questions each</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {topics.map((a) => (
                  <Link key={a.id} href={href(a.id)} className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface px-4 py-3 text-sm transition hover:border-emerald-500/50">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{a.title.replace(/^Topic exam \d+:\s*/i, "")}</span>
                      {best(a.id, a.passingScore)}
                    </span>
                    {open(a) ? <span className="text-emerald-700 dark:text-emerald-400">→</span> : <span aria-hidden>🔒</span>}
                  </Link>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {quizzes.length > 0 && (
        <section>
          <h3 className="kicker">Module quizzes</h3>
          <p className="mt-2 text-sm text-muted">Short, untimed, a fresh mix of questions each time.</p>
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {quizzes.map((a) => (
              <li key={a.id}>
                <Link href={href(a.id)} className="group flex items-center gap-4 py-3 text-sm transition hover:bg-surface/60">
                  <span className="min-w-0 flex-1 truncate">{a.title.replace(/^Module (\d+) quiz:\s*/i, "$1 · ")}</span>
                  <span className="hidden shrink-0 font-mono text-[0.6875rem] text-muted sm:inline">{count(a)} q</span>
                  <span className="w-36 shrink-0 text-right">
                    {best(a.id, a.passingScore)}
                  </span>
                  {open(a) ? <span className="w-5 shrink-0 text-right text-emerald-700 transition group-hover:translate-x-0.5 dark:text-emerald-400">→</span> : <span className="w-5 shrink-0 text-right" aria-hidden>🔒</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

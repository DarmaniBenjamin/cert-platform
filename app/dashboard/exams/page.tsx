export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";

export default async function StudentExamsPage() {
  const student = await getStudent();
  if (!student) return null;
  const assessments = await prisma.assessment.findMany({
    where: { isPublished: true, course: { isPublished: true, enrollments: { some: { studentId: student.id } } } },
    include: { course: { select: { name: true, slug: true } }, _count: { select: { questions: true } } },
    orderBy: [{ course: { name: "asc" } }, { title: "asc" }],
  });
  const attempts = await prisma.assessmentAttempt.findMany({
    where: { studentId: student.id }, orderBy: { createdAt: "desc" },
    include: { assessment: { select: { title: true } } },
  });

  return <div className="mx-auto max-w-6xl"><h1 className="text-3xl font-semibold">Exams and assessments</h1><p className="mt-2 text-muted">Practice your knowledge and review your results.</p>
    <div className="mt-8 grid gap-4 md:grid-cols-2">{assessments.map((a) => <article key={a.id} className="rounded-2xl border border-border bg-surface p-5">
      <p className="text-xs uppercase tracking-widest text-emerald-500">{a.course.name} · {a.type}</p><h2 className="mt-2 text-lg font-semibold">{a.title}</h2>
      <p className="mt-2 text-sm text-muted">{a._count.questions} available questions · Pass mark {a.passingScore}%</p>
      <Link href={`/courses/${a.course.slug}/assessments/${a.id}`} className="mt-5 inline-block rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Start assessment</Link>
    </article>)}{!assessments.length && <p className="text-muted">No published assessments are available yet.</p>}</div>
    <section className="mt-10"><h2 className="text-xl font-semibold">Attempt history</h2><div className="mt-4 rounded-2xl border border-border bg-surface p-5">
      {attempts.length ? attempts.map((a) => <div key={a.id} className="flex justify-between gap-4 border-b border-border py-3 last:border-0"><span>{a.assessment.title}</span><span className={a.passed ? "text-emerald-500" : "text-muted"}>{a.score}% · {a.passed ? "Passed" : "Not passed"}</span></div>) : <p className="text-sm text-muted">Your completed assessments will appear here.</p>}
    </div></section>
  </div>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { canOpenModule, currentAccess } from "@/lib/billing/access";
import { StudentFrame } from "@/components/student/student-frame";

export const instant = false;

export default async function StudentAssessmentsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // Reads the database per request.
  await io();

  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      isPublished: true,
      assessments: {
        where: { isPublished: true },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          title: true,
          description: true,
          type: true,
          passingScore: true,
          questionCount: true,
          _count: { select: { questions: true } },
          module: { select: { freeInTrial: true } },
        },
      },
    },
  });

  if (!course || !course.isPublished) notFound();
  const { access } = await currentAccess();

  return (
    <StudentFrame>
      <section className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href={`/courses/${slug}/learn`} className="text-sm text-muted hover:text-primary">
            ← Back to learning
          </Link>
          <Link href={`/courses/${slug}`} className="text-sm text-muted hover:text-primary">
            Course overview
          </Link>
        </div>
        <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-emerald-600">
          {course.name}
        </p>
        <h1 className="mt-3 text-3xl font-semibold">Assessments & practice</h1>
        <p className="mt-3 text-sm text-muted">
          Test your understanding and review your answers after each attempt.
        </p>

        {course.assessments.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-border p-10 text-center">
            <h2 className="font-semibold">No assessments available yet</h2>
            <p className="mt-2 text-sm text-muted">Published assessments will appear here.</p>
          </div>
        ) : (
          <div className="mt-10 space-y-4">
            {course.assessments.map((assessment) => (
              <article key={assessment.id} className="rounded-2xl border border-border bg-surface p-6">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-600">
                  <span>{assessment.type === "MOCK" ? "Mock exam" : assessment.type === "PRACTICE" ? "Practice quiz" : "Lesson assessment"}</span>
                  <span className="text-muted">·</span>
                  <span>{assessment.passingScore}% required to pass</span>
                </div>
                <h2 className="mt-3 text-lg font-semibold">{assessment.title}</h2>
                {assessment.description && <p className="mt-2 text-sm leading-7 text-muted">{assessment.description}</p>}
                <p className="mt-3 text-xs text-muted">
                  {Math.min(assessment.questionCount, assessment._count.questions)} questions per attempt · {assessment._count.questions} questions in pool
                </p>
                {canOpenModule(access, assessment.module?.freeInTrial ?? false) ? (
                  <Link
                    href={`/courses/${slug}/assessments/${assessment.id}`}
                    className="mt-5 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90"
                  >
                    Start assessment →
                  </Link>
                ) : (
                  <Link
                    href={`/courses/${slug}/assessments/${assessment.id}`}
                    className="mt-5 inline-flex items-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-medium text-muted hover:border-emerald-500/40"
                  >
                    <span aria-hidden>🔒</span> Full plan
                  </Link>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </StudentFrame>
  );
}

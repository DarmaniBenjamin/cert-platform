import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { currentAccess } from "@/lib/billing/access";
import { StudentFrame } from "@/components/student/student-frame";
import { ExamHub } from "@/components/student/exam-hub";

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
    select: { id: true, slug: true, name: true, isPublished: true },
  });
  if (!course || !course.isPublished) notFound();
  const { student, access } = await currentAccess();

  return (
    <StudentFrame>
      <section className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href={`/courses/${slug}/learn`} className="text-sm text-muted hover:text-primary">
            ← Back to learning
          </Link>
          <Link href="/dashboard/exams" className="text-sm text-muted hover:text-primary">
            My exam history
          </Link>
        </div>
        <p className="kicker mt-8">{course.name}</p>
        <h1 className="mt-3 text-3xl font-semibold">Exams &amp; quizzes</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
          Timed mock exams that feel like the real thing, plus a short quiz for every module. Every attempt draws a fresh set of questions.
        </p>
        <div className="mt-10">
          <ExamHub course={course} studentId={student?.id ?? null} access={access} />
        </div>
      </section>
    </StudentFrame>
  );
}

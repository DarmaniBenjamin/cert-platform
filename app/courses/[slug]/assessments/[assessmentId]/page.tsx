import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { AssessmentRunner } from "@/components/learning/assessment-runner";
import { ExamRunner } from "@/components/learning/exam-runner";
import { LockedPanel } from "@/components/billing/locked-panel";
import { canOpenModule, currentAccess, lockFor } from "@/lib/billing/access";
import { StudentFrame } from "@/components/student/student-frame";

export const instant = false;

export default async function StudentAssessmentPage({
  params,
}: {
  params: Promise<{ slug: string; assessmentId: string }>;
}) {
  const { slug, assessmentId } = await params;
  // Reads the database per request.
  await io();

  const assessment = await prisma.assessment.findFirst({
    where: {
      id: assessmentId,
      isPublished: true,
      course: { slug, isPublished: true },
    },
    select: { id: true, title: true, type: true, module: { select: { freeInTrial: true } }, course: { select: { isFree: true } } },
  });

  if (!assessment) notFound();

  const { student, access } = await currentAccess();
  if (!canOpenModule(access, { freeInTrial: assessment.module?.freeInTrial ?? false, course: assessment.course })) {
    return (
      <StudentFrame>
        <div className="mx-auto max-w-2xl">
          <Link href={`/courses/${slug}/assessments`} className="text-sm text-muted hover:text-primary">
            ← All assessments
          </Link>
          <div className="mt-8">
            <LockedPanel lock={lockFor(access, !!student)} title={assessment.title} />
          </div>
        </div>
      </StudentFrame>
    );
  }

  return (
    <StudentFrame>
      {assessment.type === "MOCK" ? (
        <ExamRunner slug={slug} assessmentId={assessmentId} />
      ) : (
        <AssessmentRunner slug={slug} assessmentId={assessmentId} />
      )}
    </StudentFrame>
  );
}

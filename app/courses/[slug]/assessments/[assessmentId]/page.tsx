import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { AssessmentRunner } from "@/components/learning/assessment-runner";
import { LockedPanel } from "@/components/billing/locked-panel";
import { canOpenModule, currentAccess, lockFor } from "@/lib/billing/access";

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
    select: { id: true, title: true, module: { select: { freeInTrial: true } } },
  });

  if (!assessment) notFound();

  const { student, access } = await currentAccess();
  if (!canOpenModule(access, assessment.module?.freeInTrial ?? false)) {
    return (
      <main className="min-h-screen bg-background px-4 py-16 text-foreground sm:px-6">
        <div className="mx-auto max-w-2xl">
          <Link href={`/courses/${slug}/assessments`} className="text-sm text-muted hover:text-primary">
            ← All assessments
          </Link>
          <div className="mt-8">
            <LockedPanel lock={lockFor(access, !!student)} title={assessment.title} />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <AssessmentRunner slug={slug} assessmentId={assessmentId} />
    </main>
  );
}

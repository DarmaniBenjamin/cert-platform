import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { AssessmentRunner } from "@/components/learning/assessment-runner";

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
    select: { id: true },
  });

  if (!assessment) notFound();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <AssessmentRunner slug={slug} assessmentId={assessmentId} />
    </main>
  );
}

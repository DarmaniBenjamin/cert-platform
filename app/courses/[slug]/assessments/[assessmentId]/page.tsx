import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { AssessmentRunner } from "@/components/learning/assessment-runner";
import { SiteHeader } from "@/components/ui/site-header";

export const instant = false;

export default async function StudentAssessmentPage({
  params,
}: {
  params: Promise<{ slug: string; assessmentId: string }>;
}) {
  const { slug, assessmentId } = await params;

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
      <SiteHeader />
      <AssessmentRunner slug={slug} assessmentId={assessmentId} />
    </main>
  );
}

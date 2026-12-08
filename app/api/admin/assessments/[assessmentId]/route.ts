import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard } from "@/lib/admin-auth";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ assessmentId: string }> }
) {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const { assessmentId } = await params;
    const result = await prisma.assessment.deleteMany({
      where: { id: assessmentId },
    });
    if (!result.count) {
      return NextResponse.json({ error: "Assessment not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Assessment deletion error:", error);
    return NextResponse.json({ error: "Unable to delete assessment." }, { status: 500 });
  }
}

/** Publish or unpublish a quiz or exam. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ assessmentId: string }> }
) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { assessmentId } = await params;
  const body = await request.json().catch(() => null);
  if (typeof body?.isPublished !== "boolean") {
    return NextResponse.json({ error: "A valid publication status is required." }, { status: 400 });
  }
  const assessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    select: { id: true, _count: { select: { questions: true } } },
  });
  if (!assessment) return NextResponse.json({ error: "Assessment not found." }, { status: 404 });
  if (body.isPublished && assessment._count.questions === 0) {
    return NextResponse.json({ error: "Add questions before publishing it." }, { status: 400 });
  }
  const updated = await prisma.assessment.update({
    where: { id: assessmentId },
    data: { isPublished: body.isPublished },
    select: { id: true, isPublished: true },
  });
  return NextResponse.json({ assessment: updated });
}

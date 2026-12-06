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

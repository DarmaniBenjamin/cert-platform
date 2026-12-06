import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard } from "@/lib/admin-auth";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ questionId: string }> }
) {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const { questionId } = await params;
    const result = await prisma.question.deleteMany({
      where: { id: questionId },
    });
    if (!result.count) {
      return NextResponse.json({ error: "Question not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Question deletion error:", error);
    return NextResponse.json({ error: "Unable to delete question." }, { status: 500 });
  }
}

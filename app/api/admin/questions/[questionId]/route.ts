import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ questionId: string }> }
) {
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

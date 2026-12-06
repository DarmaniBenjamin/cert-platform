import { NextResponse } from "next/server";
import { checkAnswer, findAnyLesson } from "@/lib/lessons/server";
import { adminGuard } from "@/lib/admin-auth";

type RouteParams = { params: Promise<{ lessonId: string }> };

/** Admin preview: same check as students get, for draft lessons too. Nothing is recorded. */
export async function POST(request: Request, { params }: RouteParams) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { lessonId } = await params;
  const lesson = await findAnyLesson(lessonId);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const body = await request.json().catch(() => null);
  const correct = checkAnswer(lesson, String(body?.questionId ?? ""), String(body?.value ?? "").slice(0, 500));
  if (correct === null) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  return NextResponse.json({ correct });
}

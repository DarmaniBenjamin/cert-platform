import { NextResponse } from "next/server";
import { guardModule } from "@/lib/billing/access";
import { correctionText, findStudentLesson } from "@/lib/lessons/server";

type RouteParams = { params: Promise<{ lessonId: string }> };

/** A correction block's text, sent only when the student asks to see it. */
export async function GET(request: Request, { params }: RouteParams) {
  const { lessonId } = await params;
  const lesson = await findStudentLesson(lessonId);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const locked = await guardModule(lesson.module.freeInTrial);
  if (locked) return locked;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const text = correctionText(lesson, id);
  if (text === null) return NextResponse.json({ error: "Correction not found." }, { status: 404 });
  return NextResponse.json({ text }, { headers: { "Cache-Control": "no-store" } });
}

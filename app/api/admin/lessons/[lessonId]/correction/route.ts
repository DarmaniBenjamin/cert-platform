import { NextResponse } from "next/server";
import { correctionText, findAnyLesson } from "@/lib/lessons/server";
import { adminGuard } from "@/lib/admin-auth";

type RouteParams = { params: Promise<{ lessonId: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { lessonId } = await params;
  const lesson = await findAnyLesson(lessonId);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const text = correctionText(lesson, new URL(request.url).searchParams.get("id") ?? "");
  if (text === null) return NextResponse.json({ error: "Correction not found." }, { status: 404 });
  return NextResponse.json({ text }, { headers: { "Cache-Control": "no-store" } });
}

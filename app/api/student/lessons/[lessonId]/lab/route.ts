import { NextResponse } from "next/server";
import { guardModule } from "@/lib/billing/access";
import { getStudent } from "@/lib/student-auth";
import { findStudentLesson, saveLessonLab } from "@/lib/lessons/server";

type RouteParams = { params: Promise<{ lessonId: string }> };

/** Save (and server-grade) the lesson's own copy of its lab. Does not touch LabProgress. */
export async function PUT(request: Request, { params }: RouteParams) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { lessonId } = await params;
  const lesson = await findStudentLesson(lessonId);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const locked = await guardModule(lesson.module.freeInTrial);
  if (locked) return locked;

  const raw = await request.text();
  if (raw.length > 2_000_000) return NextResponse.json({ error: "Submission too large." }, { status: 413 });
  let snapshot;
  try {
    snapshot = JSON.parse(raw).snapshot;
    if (!snapshot || typeof snapshot !== "object") throw new Error("missing snapshot");
  } catch {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }

  const result = await saveLessonLab(student.id, lesson, snapshot);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result);
}

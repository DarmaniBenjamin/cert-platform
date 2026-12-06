import { NextResponse } from "next/server";
import { guardModule } from "@/lib/billing/access";
import { getStudent } from "@/lib/student-auth";
import { findStudentLesson, lessonActivity } from "@/lib/lessons/server";

type RouteParams = { params: Promise<{ lessonId: string }> };

/** The signed-in student's saved answers and lesson-lab configuration. */
export async function GET(_request: Request, { params }: RouteParams) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { lessonId } = await params;
  const lesson = await findStudentLesson(lessonId);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const locked = await guardModule(lesson.module.freeInTrial);
  if (locked) return locked;
  return NextResponse.json(await lessonActivity(student.id, lesson), { headers: { "Cache-Control": "no-store" } });
}

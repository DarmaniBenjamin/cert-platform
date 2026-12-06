import { NextResponse } from "next/server";
import { guardModule } from "@/lib/billing/access";
import { getStudent } from "@/lib/student-auth";
import { checkAnswer, findStudentLesson, recordCorrectAnswer } from "@/lib/lessons/server";

type RouteParams = { params: Promise<{ lessonId: string }> };

/** Checks a knowledge-check answer on the server; answers are never sent to the browser. */
export async function POST(request: Request, { params }: RouteParams) {
  const { lessonId } = await params;
  const lesson = await findStudentLesson(lessonId);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const locked = await guardModule(lesson.module.freeInTrial);
  if (locked) return locked;

  const body = await request.json().catch(() => null);
  const questionId = typeof body?.questionId === "string" ? body.questionId : "";
  const value = typeof body?.value === "string" ? body.value.slice(0, 500) : "";
  const correct = checkAnswer(lesson, questionId, value);
  if (correct === null) return NextResponse.json({ error: "Question not found." }, { status: 404 });

  const student = await getStudent();
  if (student && correct) await recordCorrectAnswer(student.id, lesson, questionId);
  return NextResponse.json({ correct });
}

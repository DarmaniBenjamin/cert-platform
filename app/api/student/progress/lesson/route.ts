import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { guardModule, MODULE_ACCESS } from "@/lib/billing/access";

export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const body = await request.json();
  if (typeof body.lessonId !== "string") {
    return NextResponse.json({ error: "Invalid lesson." }, { status: 400 });
  }

  const lesson = await prisma.lesson.findFirst({
    where: { id: body.lessonId, isPublished: true, module: { course: { isPublished: true } } },
    select: { id: true, module: { select: MODULE_ACCESS } },
  });
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const locked = await guardModule(lesson.module);
  if (locked) return locked;

  await prisma.lessonProgress.upsert({
    where: { studentId_lessonId: { studentId: student.id, lessonId: lesson.id } },
    create: { studentId: student.id, lessonId: lesson.id },
    update: { completedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}

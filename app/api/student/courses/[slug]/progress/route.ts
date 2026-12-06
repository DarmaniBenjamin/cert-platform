import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { ensureEnrollments } from "@/lib/enrollment";
import { guardModule } from "@/lib/billing/access";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const student = await getStudent();
    if (!student) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { slug } = await params;
    const body = await request.json();
    const lessonId = typeof body.lessonId === "string" ? body.lessonId : "";
    const completed = body.completed === true;

    if (!lessonId) {
      return NextResponse.json({ error: "A lesson is required." }, { status: 400 });
    }

    await ensureEnrollments(student.id);
    const course = await prisma.course.findFirst({
      where: {
        slug,
        isPublished: true,
        enrollments: { some: { studentId: student.id } },
      },
      select: { id: true },
    });

    if (!course) {
      return NextResponse.json({ error: "Course not found or not enrolled." }, { status: 404 });
    }

    const lesson = await prisma.lesson.findFirst({
      where: {
        id: lessonId,
        isPublished: true,
        module: { courseId: course.id },
      },
      select: { id: true, module: { select: { freeInTrial: true } } },
    });

    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }
    const locked = await guardModule(lesson.module.freeInTrial);
    if (locked) return locked;

    await prisma.studentCourseProgress.upsert({
      where: {
        studentId_courseId: {
          studentId: student.id,
          courseId: course.id,
        },
      },
      create: {
        studentId: student.id,
        courseId: course.id,
        lastLessonId: lesson.id,
      },
      update: { lastLessonId: lesson.id },
    });

    if (completed) {
      await prisma.lessonProgress.upsert({
        where: {
          studentId_lessonId: {
            studentId: student.id,
            lessonId: lesson.id,
          },
        },
        create: {
          studentId: student.id,
          lessonId: lesson.id,
        },
        update: {},
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Unable to save student course progress:", error);
    return NextResponse.json({ error: "Unable to save progress." }, { status: 500 });
  }
}

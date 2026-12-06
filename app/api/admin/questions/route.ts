import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard } from "@/lib/admin-auth";

export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const body = await request.json();

    const {
      text,
      explanation,
      topic,
      difficulty,
      courseId,
      lessonId,
      options,
    } = body;

    if (
      typeof text !== "string" ||
      !text.trim() ||
      typeof explanation !== "string" ||
      !explanation.trim() ||
      typeof topic !== "string" ||
      !topic.trim() ||
      typeof courseId !== "string" ||
      !courseId
    ) {
      return NextResponse.json(
        { error: "Please complete all required question fields." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(options) ||
      options.length !== 4 ||
      options.some(
        (option) =>
          typeof option.text !== "string" || !option.text.trim()
      ) ||
      options.filter((option) => option.isCorrect === true).length !== 1
    ) {
      return NextResponse.json(
        {
          error:
            "Enter all four answer choices and select exactly one correct answer.",
        },
        { status: 400 }
      );
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });

    if (!course) {
      return NextResponse.json(
        { error: "The selected course could not be found." },
        { status: 404 }
      );
    }

    if (lessonId) {
      const lesson = await prisma.lesson.findFirst({
        where: {
          id: lessonId,
          module: {
            courseId,
          },
        },
        select: { id: true },
      });

      if (!lesson) {
        return NextResponse.json(
          { error: "The selected lesson does not belong to this course." },
          { status: 400 }
        );
      }
    }

    const question = await prisma.question.create({
      data: {
        text: text.trim(),
        explanation: explanation.trim(),
        topic: topic.trim(),
        difficulty:
          typeof difficulty === "string" ? difficulty : "Beginner",
        courseId,
        lessonId: lessonId || null,
        options: {
          create: options.map(
            (option: { text: string; isCorrect: boolean }) => ({
              text: option.text.trim(),
              isCorrect: option.isCorrect,
            })
          ),
        },
      },
      include: {
        options: true,
        course: {
          select: { name: true },
        },
        lesson: {
          select: { title: true },
        },
      },
    });

    return NextResponse.json(
      {
        message: "Question created successfully.",
        question,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Question creation error:", error);

    return NextResponse.json(
      { error: "Unable to create the question. Please try again." },
      { status: 500 }
    );
  }
}

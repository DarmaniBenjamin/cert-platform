import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard } from "@/lib/admin-auth";
import { isUsable } from "@/lib/assessments/exam";

export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const body = await request.json();

    const {
      title,
      description,
      type,
      passingScore,
      questionCount,
      shuffleQuestions,
      shuffleAnswers,
      isPublished,
      courseId,
      moduleId,
      lessonId,
      questionIds,
    } = body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof courseId !== "string" ||
      !courseId
    ) {
      return NextResponse.json(
        { error: "Assessment title and course are required." },
        { status: 400 }
      );
    }

    const allowedTypes = ["LESSON", "PRACTICE", "MOCK"];

    if (!allowedTypes.includes(type)) {
      return NextResponse.json(
        { error: "Select a valid assessment type." },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(passingScore) ||
      passingScore < 1 ||
      passingScore > 100
    ) {
      return NextResponse.json(
        { error: "Passing score must be between 1 and 100." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(questionIds) ||
      questionIds.length === 0 ||
      questionIds.some((id) => typeof id !== "string") ||
      new Set(questionIds).size !== questionIds.length
    ) {
      return NextResponse.json(
        { error: "Select at least one question." },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(questionCount) ||
      questionCount < 1 ||
      questionCount > questionIds.length
    ) {
      return NextResponse.json(
        {
          error:
            "The question count must be between 1 and the number of selected questions.",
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

    let validModuleId: string | null = null;
    let validLessonId: string | null = null;

    if (type === "LESSON") {
      if (
        typeof moduleId !== "string" ||
        !moduleId ||
        typeof lessonId !== "string" ||
        !lessonId
      ) {
        return NextResponse.json(
          { error: "Choose both a module and a lesson for this assessment." },
          { status: 400 }
        );
      }

      const selectedModuleRecord = await prisma.module.findFirst({
        where: { id: moduleId, courseId },
        select: { id: true },
      });

      if (!selectedModuleRecord) {
        return NextResponse.json(
          { error: "The selected module does not belong to this course." },
          { status: 400 }
        );
      }

      const lesson = await prisma.lesson.findFirst({
        where: {
          id: lessonId,
          moduleId: selectedModuleRecord.id,
        },
        select: { id: true, moduleId: true },
      });

      if (!lesson) {
        return NextResponse.json(
          { error: "The selected lesson does not belong to the selected module." },
          { status: 400 }
        );
      }

      validLessonId = lesson.id;
      validModuleId = selectedModuleRecord.id;
    }

    if (type === "PRACTICE") {
      if (typeof moduleId !== "string" || !moduleId) {
        return NextResponse.json(
          { error: "Choose a module for this practice quiz." },
          { status: 400 }
        );
      }

      const courseModule = await prisma.module.findFirst({
        where: { id: moduleId, courseId },
        select: { id: true },
      });

      if (!courseModule) {
        return NextResponse.json(
          { error: "The selected module does not belong to this course." },
          { status: 400 }
        );
      }

      validModuleId = courseModule.id;
    }

    const matchingQuestions = await prisma.question.findMany({
      where: {
        id: { in: questionIds },
        courseId,
      },
      select: { id: true, lessonId: true },
    });

    if (matchingQuestions.length !== questionIds.length) {
      return NextResponse.json(
        {
          error:
            "One or more selected questions do not belong to this course.",
        },
        { status: 400 }
      );
    }

    if (isPublished === true) {
      const questionQuality = await prisma.question.findMany({
        where: { id: { in: questionIds }, courseId },
        select: {
          id: true,
          text: true,
          kind: true,
          options: {
            select: { isCorrect: true, position: true, match: true },
          },
        },
      });

      // Each format has its own rules (lib/assessments/exam.ts: isUsable).
      const invalidQuestion = questionQuality.find((question) => !isUsable(question));

      if (invalidQuestion) {
        return NextResponse.json(
          {
            error:
              "Cannot publish: every question must have at least two answer options and exactly one correct answer.",
          },
          { status: 400 }
        );
      }
    }

    if (type === "LESSON") {
      const invalidQuestion = matchingQuestions.some(
        (question) =>
          question.lessonId !== null &&
          question.lessonId !== validLessonId
      );

      if (invalidQuestion) {
        return NextResponse.json(
          {
            error:
              "A lesson assessment can only contain questions assigned to that lesson or general course questions.",
          },
          { status: 400 }
        );
      }
    }

    if (type === "PRACTICE") {
      const moduleLessons = await prisma.lesson.findMany({
        where: { moduleId: validModuleId! },
        select: { id: true },
      });

      const moduleLessonIds = new Set(
        moduleLessons.map((lesson) => lesson.id)
      );

      const invalidQuestion = matchingQuestions.some(
        (question) =>
          question.lessonId !== null &&
          !moduleLessonIds.has(question.lessonId)
      );

      if (invalidQuestion) {
        return NextResponse.json(
          {
            error:
              "A module practice quiz can only contain questions assigned to lessons in that module or general course questions.",
          },
          { status: 400 }
        );
      }
    }

    const assessment = await prisma.assessment.create({
      data: {
        title: title.trim(),
        description:
          typeof description === "string" ? description.trim() || null : null,
        type,
        passingScore,
        questionCount,
        shuffleQuestions: shuffleQuestions === true,
        shuffleAnswers: shuffleAnswers === true,
        isPublished: isPublished === true,
        courseId,
        moduleId: validModuleId,
        lessonId: validLessonId,
        questions: {
          create: questionIds.map((questionId: string, index: number) => ({
            questionId,
            position: index,
          })),
        },
      },
      include: {
        course: { select: { name: true } },
        module: { select: { title: true } },
        lesson: { select: { title: true } },
        _count: { select: { questions: true } },
      },
    });

    return NextResponse.json(
      {
        message: "Assessment created successfully.",
        assessment,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Assessment creation error:", error);

    return NextResponse.json(
      { error: "Unable to create the assessment. Please try again." },
      { status: 500 }
    );
  }
}

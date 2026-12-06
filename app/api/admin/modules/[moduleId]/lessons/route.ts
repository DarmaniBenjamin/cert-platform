import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ moduleId: string }> }
) {
  try {
    const { moduleId } = await params;
    const body = await request.json();

    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const content = String(body.content ?? "").trim();

    if (!title || !content) {
      return NextResponse.json(
        { error: "Lesson title and content are required." },
        { status: 400 }
      );
    }

    const courseModule = await prisma.module.findUnique({
      where: { id: moduleId },
    });

    if (!courseModule) {
      return NextResponse.json(
        { error: "Module not found." },
        { status: 404 }
      );
    }

    const lastLesson = await prisma.lesson.findFirst({
      where: { moduleId },
      orderBy: { position: "desc" },
    });

    const lesson = await prisma.lesson.create({
      data: {
        title,
        description: description || null,
        content,
        moduleId,
        position: lastLesson ? lastLesson.position + 1 : 1,
        isPublished: false,
      },
    });

    return NextResponse.json(
      {
        message: "Lesson created successfully.",
        lesson,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Lesson creation error:", error);

    return NextResponse.json(
      { error: "Unable to create lesson." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ moduleId: string }> }
) {
  try {
    const { moduleId } = await params;
    const body = await request.json();

    if (
      typeof body.lessonId !== "string" ||
      typeof body.isPublished !== "boolean"
    ) {
      return NextResponse.json(
        { error: "A lesson ID and publication status are required." },
        { status: 400 }
      );
    }

    const existingLesson = await prisma.lesson.findFirst({
      where: {
        id: body.lessonId,
        moduleId,
      },
    });

    if (!existingLesson) {
      return NextResponse.json(
        { error: "Lesson not found in this courseModule." },
        { status: 404 }
      );
    }

    const lesson = await prisma.lesson.update({
      where: { id: existingLesson.id },
      data: { isPublished: body.isPublished },
    });

    return NextResponse.json({
      message: lesson.isPublished
        ? "Lesson published successfully."
        : "Lesson unpublished successfully.",
      lesson,
    });
  } catch (error) {
    console.error("Lesson publication error:", error);

    return NextResponse.json(
      { error: "Unable to update lesson publication status." },
      { status: 500 }
    );
  }
}


export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ moduleId: string }> }
) {
  try {
    const { moduleId } = await params;
    const lessonId = new URL(request.url).searchParams.get("lessonId");
    if (!lessonId) {
      return NextResponse.json({ error: "Lesson ID is required." }, { status: 400 });
    }
    const result = await prisma.lesson.deleteMany({
      where: { id: lessonId, moduleId },
    });
    if (!result.count) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Lesson deletion error:", error);
    return NextResponse.json({ error: "Unable to delete lesson." }, { status: 500 });
  }
}

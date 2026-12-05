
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

    const module = await prisma.module.findUnique({
      where: { id: moduleId },
    });

    if (!module) {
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

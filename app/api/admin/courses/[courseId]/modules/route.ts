
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ courseId: string }> }
) {
  try {
    const { courseId } = await params;
    const moduleId = new URL(request.url).searchParams.get("moduleId");
    if (!moduleId) {
      return NextResponse.json({ error: "Module ID is required." }, { status: 400 });
    }
    const result = await prisma.module.deleteMany({
      where: { id: moduleId, courseId },
    });
    if (!result.count) {
      return NextResponse.json({ error: "Module not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Module deletion error:", error);
    return NextResponse.json({ error: "Unable to delete module." }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ courseId: string }> }
) {
  try {
    const { courseId } = await params;
    const body = await request.json();

    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();

    if (!title) {
      return NextResponse.json(
        { error: "Module title is required." },
        { status: 400 }
      );
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      return NextResponse.json(
        { error: "Course not found." },
        { status: 404 }
      );
    }

    const lastModule = await prisma.module.findFirst({
      where: { courseId },
      orderBy: { position: "desc" },
    });

    const courseModule = await prisma.module.create({
      data: {
        title,
        description: description || null,
        courseId,
        position: lastModule ? lastModule.position + 1 : 1,
      },
    });

    return NextResponse.json(
      {
        message: "Module created successfully.",
        courseModule,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Module creation error:", error);

    return NextResponse.json(
      { error: "Unable to create courseModule." },
      { status: 500 }
    );
  }
}

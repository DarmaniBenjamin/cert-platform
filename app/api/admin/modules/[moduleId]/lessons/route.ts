import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { findLab } from "@/lib/netsim/labs";
import { adminGuard } from "@/lib/admin-auth";
import { moveItem } from "@/lib/admin/reorder";

/** Validate the optional interactive-lesson fields. Everything is nullable. */
function lessonExtras(body: Record<string, unknown>) {
  const contentFormat = body.contentFormat === "rich" ? "rich" : null;
  const labId = typeof body.labId === "string" && body.labId ? body.labId : null;
  const spec = labId ? findLab(labId) : undefined;
  if (labId && !spec) return { error: "Unknown lab." } as const;
  const objectives = typeof body.labObjectives === "string" ? body.labObjectives.trim().slice(0, 2000) : "";
  let labTasks: string | null = null;
  if (spec && Array.isArray(body.labTasks)) {
    const picked = [...new Set(body.labTasks.map(Number))]
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.tasks.length)
      .sort((a, b) => a - b);
    // Every task selected is the same as "all tasks", stored as null.
    labTasks = picked.length && picked.length < spec.tasks.length ? JSON.stringify(picked) : null;
  }
  return {
    data: {
      contentFormat,
      labId: spec ? spec.id : null,
      labObjectives: spec && objectives ? objectives : null,
      labTasks,
    },
  } as const;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ moduleId: string }> }
) {
  const denied = await adminGuard();
  if (denied) return denied;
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

    const extras = lessonExtras(body);
    if ("error" in extras) {
      return NextResponse.json({ error: extras.error }, { status: 400 });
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
        ...extras.data,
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
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const { moduleId } = await params;
    const body = await request.json();

    // Reorder: { lessonId, move: "up" | "down" }
    if (typeof body.lessonId === "string" && (body.move === "up" || body.move === "down")) {
      const order = await moveItem("lesson", moduleId, body.lessonId, body.move);
      if (!order) return NextResponse.json({ error: "Lesson not found in this module." }, { status: 404 });
      return NextResponse.json({ order });
    }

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
  const denied = await adminGuard();
  if (denied) return denied;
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

/** Edit an existing lesson (content, format and attached lab). Publication is unchanged. */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ moduleId: string }> }
) {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const { moduleId } = await params;
    const body = await request.json();

    const lessonId = typeof body.lessonId === "string" ? body.lessonId : "";
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const content = String(body.content ?? "").trim();

    if (!lessonId || !title || !content) {
      return NextResponse.json(
        { error: "Lesson title and content are required." },
        { status: 400 }
      );
    }

    const extras = lessonExtras(body);
    if ("error" in extras) {
      return NextResponse.json({ error: extras.error }, { status: 400 });
    }

    const existingLesson = await prisma.lesson.findFirst({
      where: { id: lessonId, moduleId },
      select: { id: true },
    });

    if (!existingLesson) {
      return NextResponse.json(
        { error: "Lesson not found in this module." },
        { status: 404 }
      );
    }

    const lesson = await prisma.lesson.update({
      where: { id: existingLesson.id },
      data: {
        title,
        description: description || null,
        content,
        ...extras.data,
      },
    });

    return NextResponse.json({ message: "Lesson updated.", lesson });
  } catch (error) {
    console.error("Lesson update error:", error);

    return NextResponse.json(
      { error: "Unable to update lesson." },
      { status: 500 }
    );
  }
}

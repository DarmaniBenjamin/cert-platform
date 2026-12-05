import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Context = {
  params: Promise<{ courseId: string }>;
};

export async function GET(_: Request, { params }: Context) {
  const { courseId } = await params;

  const objectives = await prisma.certificationObjective.findMany({
    where: { courseId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json({ objectives });
}

export async function POST(request: Request, { params }: Context) {
  const { courseId } = await params;
  const body = await request.json();

  const code = String(body.code ?? "").trim();
  const title = String(body.title ?? "").trim();
  const description = String(body.description ?? "").trim();

  if (!code || !title) {
    return NextResponse.json(
      { error: "Objective code and title are required." },
      { status: 400 }
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true },
  });

  if (!course) {
    return NextResponse.json({ error: "Course not found." }, { status: 404 });
  }

  const last = await prisma.certificationObjective.findFirst({
    where: { courseId },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  try {
    const objective = await prisma.certificationObjective.create({
      data: {
        courseId,
        code,
        title,
        description: description || null,
        position: (last?.position ?? -1) + 1,
      },
    });

    return NextResponse.json({ objective }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "That objective code already exists for this course." },
      { status: 409 }
    );
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const { courseId } = await params;
  const body = await request.json();

  // Reordering: receive the complete ordered list of objective IDs.
  if (Array.isArray(body.orderedIds)) {
    const ids = body.orderedIds as string[];
    const existing = await prisma.certificationObjective.findMany({
      where: { courseId },
      select: { id: true },
    });

    if (
      ids.length !== existing.length ||
      new Set(ids).size !== ids.length ||
      !existing.every((item) => ids.includes(item.id))
    ) {
      return NextResponse.json(
        { error: "The objective order is invalid." },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      ids.map((id, position) =>
        prisma.certificationObjective.update({
          where: { id },
          data: { position },
        })
      )
    );

    return NextResponse.json({ success: true });
  }

  const objectiveId = String(body.objectiveId ?? "");
  const code = String(body.code ?? "").trim();
  const title = String(body.title ?? "").trim();
  const description = String(body.description ?? "").trim();

  if (!objectiveId || !code || !title) {
    return NextResponse.json(
      { error: "Objective, code and title are required." },
      { status: 400 }
    );
  }

  const existing = await prisma.certificationObjective.findFirst({
    where: { id: objectiveId, courseId },
    select: { id: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Objective not found." }, { status: 404 });
  }

  try {
    const objective = await prisma.certificationObjective.update({
      where: { id: objectiveId },
      data: { code, title, description: description || null },
    });

    return NextResponse.json({ objective });
  } catch {
    return NextResponse.json(
      { error: "That objective code is already in use." },
      { status: 409 }
    );
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const { courseId } = await params;
  const { searchParams } = new URL(request.url);
  const objectiveId = searchParams.get("objectiveId");

  if (!objectiveId) {
    return NextResponse.json(
      { error: "Objective ID is required." },
      { status: 400 }
    );
  }

  const result = await prisma.certificationObjective.deleteMany({
    where: { id: objectiveId, courseId },
  });

  if (!result.count) {
    return NextResponse.json({ error: "Objective not found." }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}

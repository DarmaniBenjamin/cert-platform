import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ courseId: string }> }
) {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const { courseId } = await params;
    const result = await prisma.course.deleteMany({ where: { id: courseId } });
    if (!result.count) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Course deletion error:", error);
    return NextResponse.json({ error: "Unable to delete course." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ courseId: string }> }
) {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const { courseId } = await params;
    const body = await request.json();

    // Editing course details (everything except price, which belongs to purchasing).
    if (body.details && typeof body.details === "object") {
      return updateCourseDetails(courseId, body.details);
    }

    // One click: the course, every lesson and every quiz or exam that has questions.
    if (body.publishAll === true) {
      return publishEverything(courseId);
    }

    if (typeof body.isPublished !== "boolean") {
      return NextResponse.json(
        { error: "A valid publication status is required." },
        { status: 400 }
      );
    }

    const existingCourse = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });

    if (!existingCourse) {
      return NextResponse.json(
        { error: "Course not found." },
        { status: 404 }
      );
    }

    const course = await prisma.course.update({
      where: { id: courseId },
      data: { isPublished: body.isPublished },
      select: {
        id: true,
        name: true,
        slug: true,
        isPublished: true,
      },
    });

    return NextResponse.json({
      message: course.isPublished
        ? "Course published successfully."
        : "Course unpublished successfully.",
      course,
    });
  } catch (error) {
    console.error("Course publication error:", error);

    return NextResponse.json(
      { error: "Unable to update course publication status." },
      { status: 500 }
    );
  }
}

const TEXT_FIELDS = { name: 120, fullName: 200, provider: 120, category: 120, level: 120, description: 4000 } as const;

async function updateCourseDetails(courseId: string, details: Record<string, unknown>) {
  const data: Record<string, string | null> = {};
  for (const [field, max] of Object.entries(TEXT_FIELDS)) {
    const value = String(details[field] ?? "").trim();
    if (!value) return NextResponse.json({ error: `${field === "fullName" ? "Full name" : field[0].toUpperCase() + field.slice(1)} is required.` }, { status: 400 });
    data[field] = value.slice(0, max);
  }

  const slug = String(details.slug ?? "").trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return NextResponse.json({ error: "The URL slug can only use lowercase letters, numbers and hyphens." }, { status: 400 });
  }
  const clash = await prisma.course.findFirst({ where: { slug, NOT: { id: courseId } }, select: { id: true } });
  if (clash) return NextResponse.json({ error: "A course with that URL slug already exists." }, { status: 409 });

  const imageUrl = String(details.imageUrl ?? "").trim();
  if (imageUrl && !/^(https:\/\/|\/)[^\s"'<>]+$/.test(imageUrl)) {
    return NextResponse.json({ error: "The image must be an https:// address or a /media/… path." }, { status: 400 });
  }

  const existing = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: "Course not found." }, { status: 404 });

  const course = await prisma.course.update({
    where: { id: courseId },
    data: { ...data, slug, imageUrl: imageUrl || null },
    select: { id: true, name: true, slug: true, fullName: true, provider: true, category: true, level: true, description: true, imageUrl: true, isPublished: true },
  });
  return NextResponse.json({ message: "Course details saved.", course });
}

async function publishEverything(courseId: string) {
  const admin = (await getAdmin())!;
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, fullName: true } });
  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });

  const counts = await prisma.$transaction(async (tx) => {
    await tx.course.update({ where: { id: courseId }, data: { isPublished: true } });
    const lessons = await tx.lesson.updateMany({ where: { isPublished: false, module: { courseId } }, data: { isPublished: true } });
    // Quizzes and exams with no questions would only show an error to students, so they stay drafts.
    const ready = await tx.assessment.findMany({
      where: { courseId, isPublished: false, questions: { some: {} } },
      select: { id: true },
    });
    const assessments = await tx.assessment.updateMany({ where: { id: { in: ready.map((a) => a.id) } }, data: { isPublished: true } });
    const skipped = await tx.assessment.count({ where: { courseId, isPublished: false } });
    await recordAudit(tx, admin, {
      action: "course.publish-all",
      targetType: "course",
      targetId: courseId,
      summary: `Published "${course.fullName}" with ${lessons.count} lessons and ${assessments.count} quizzes/exams.`,
    });
    return { lessons: lessons.count, assessments: assessments.count, skipped };
  });

  return NextResponse.json({ course: { id: courseId, isPublished: true }, published: counts });
}

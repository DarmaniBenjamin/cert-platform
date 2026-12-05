import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ courseId: string }> }
) {
  try {
    const { courseId } = await params;
    const body = await request.json();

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


import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard } from "@/lib/admin-auth";

export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    const body = await request.json();

    const name = String(body.name ?? "").trim();
    const slug = String(body.slug ?? "").trim().toLowerCase();
    const fullName = String(body.fullName ?? "").trim();
    const provider = String(body.provider ?? "").trim();
    const category = String(body.category ?? "").trim();
    const level = String(body.level ?? "").trim();
    const description = String(body.description ?? "").trim();

    const price = Number(body.price ?? 0);

    if (
      !name ||
      !slug ||
      !fullName ||
      !provider ||
      !category ||
      !level ||
      !description
    ) {
      return NextResponse.json(
        { error: "Please complete all required fields." },
        { status: 400 }
      );
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return NextResponse.json(
        { error: "The course URL must use lowercase letters, numbers and hyphens." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json(
        { error: "Please enter a valid course price." },
        { status: 400 }
      );
    }

    const course = await prisma.course.create({
      data: {
        name,
        slug,
        fullName,
        provider,
        category,
        level,
        description,
        price,
        isPublished: false,
      },
    });

    return NextResponse.json(
      {
        message: "Course created successfully.",
        course,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A course with that URL slug already exists." },
        { status: 409 }
      );
    }

    console.error("Course creation error:", error);

    return NextResponse.json(
      { error: "Something went wrong while creating the course." },
      { status: 500 }
    );
  }
}

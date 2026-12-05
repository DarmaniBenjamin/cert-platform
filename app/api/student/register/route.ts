import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createStudentSession, hashPassword } from "@/lib/student-auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (name.length < 2 || name.length > 80) {
      return NextResponse.json({ error: "Enter your name." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (password.length < 10 || password.length > 128) {
      return NextResponse.json({ error: "Password must be 10–128 characters." }, { status: 400 });
    }

    const existing = await prisma.student.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
    }

    const student = await prisma.student.create({
      data: { name, email, passwordHash: await hashPassword(password) },
      select: { id: true },
    });

    const courses = await prisma.course.findMany({
      where: { isPublished: true },
      select: { id: true },
    });

    if (courses.length) {
      await prisma.enrollment.createMany({
        data: courses.map((course) => ({ studentId: student.id, courseId: course.id })),
      });
    }

    await createStudentSession(student.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Student registration failed", error);
    return NextResponse.json({ error: "Unable to create your account." }, { status: 500 });
  }
}

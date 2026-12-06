import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createStudentSession, verifyPassword } from "@/lib/student-auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    const student = await prisma.student.findUnique({ where: { email } });
    if (!student || !(await verifyPassword(password, student.passwordHash))) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    // Checked after the password so the message never reveals an account to someone who doesn't own it.
    if (student.deactivatedAt) {
      return NextResponse.json({ error: "This account has been deactivated. Contact support to restore access." }, { status: 403 });
    }

    await createStudentSession(student.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Student login failed", error);
    return NextResponse.json({ error: "Unable to log in." }, { status: 500 });
  }
}

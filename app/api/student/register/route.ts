import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { STUDENT_PASSWORD_RULE, createStudentSession, hashPassword, studentPasswordOk } from "@/lib/student-auth";
import { clientAddress, isHttps } from "@/lib/request-security";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";
import { sendVerificationEmail } from "@/lib/student-tokens";
import { captchaError } from "@/lib/recaptcha";
import { sendSignupAlert } from "@/lib/signup-alert";

export async function POST(request: Request) {
  // At most 10 new accounts per hour from one address.
  const rules: Rule[] = [{ key: `register-ip:${clientAddress(request.headers)}`, limit: 10, windowMs: 60 * 60 * 1000 }];
  if (isLimited(rules)) {
    return NextResponse.json({ error: "Too many accounts were created from your network. Try again later." }, { status: 429 });
  }

  try {
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = body?.password;

    if (name.length < 2 || name.length > 80) {
      return NextResponse.json({ error: "Enter your name (2 to 80 characters)." }, { status: 400 });
    }
    if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (!studentPasswordOk(password)) {
      return NextResponse.json({ error: `Password: ${STUDENT_PASSWORD_RULE}` }, { status: 400 });
    }

    const robot = await captchaError("register", body?.captcha, clientAddress(request.headers));
    if (robot) return NextResponse.json({ error: robot }, { status: 400 });

    const existing = await prisma.student.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with that email already exists. Log in, or reset your password." }, { status: 409 });
    }

    countAttempt(rules);
    const student = await prisma.student.create({
      data: { name, email, passwordHash: await hashPassword(password) },
      select: { id: true, name: true, email: true },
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

    await createStudentSession(student.id, isHttps(request));
    await sendVerificationEmail(request, student, { welcome: true });
    // Tell the admin, after the student's page has its answer (so sign-up never waits on it).
    after(() => sendSignupAlert(student));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Student registration failed", error);
    return NextResponse.json({ error: "Unable to create your account." }, { status: 500 });
  }
}

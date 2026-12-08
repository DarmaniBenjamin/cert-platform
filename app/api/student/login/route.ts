import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createStudentSession, verifyPassword } from "@/lib/student-auth";
import { clientAddress, isHttps } from "@/lib/request-security";
import { captchaError } from "@/lib/recaptcha";
import { clearAttempts, countAttempt, isLimited, minutesLeft, type Rule } from "@/lib/rate-limit";

const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";
  const address = clientAddress(request.headers);
  // 5 wrong passwords for one email from one address, or 30 from one address, pause sign-in there for 15 minutes.
  const rules: Rule[] = [
    { key: `student-pair:${email}|${address}`, limit: 5, windowMs: WINDOW_MS },
    { key: `student-ip:${address}`, limit: 30, windowMs: WINDOW_MS },
  ];

  if (isLimited(rules)) {
    return NextResponse.json(
      { error: `Too many failed attempts. Try again in ${minutesLeft(rules)} minute${minutesLeft(rules) === 1 ? "" : "s"}, or reset your password.` },
      { status: 429 }
    );
  }
  if (!email || !password) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  const robot = await captchaError("login", body?.captcha, address);
  if (robot) return NextResponse.json({ error: robot }, { status: 400 });

  try {
    const student = await prisma.student.findUnique({ where: { email } });
    // Hash anyway when the email is unknown so the response time doesn't reveal which emails have accounts.
    const ok = await verifyPassword(password, student?.passwordHash ?? "00:00");
    if (!student || !ok) {
      countAttempt(rules);
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    // Checked after the password so the message never reveals an account to someone who doesn't own it.
    if (student.deactivatedAt) {
      return NextResponse.json({ error: "This account has been deactivated. Contact support to restore access." }, { status: 403 });
    }

    clearAttempts([rules[0].key]);
    await createStudentSession(student.id, isHttps(request));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Student login failed", error);
    return NextResponse.json({ error: "Unable to log in." }, { status: 500 });
  }
}

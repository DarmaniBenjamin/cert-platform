import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clientAddress } from "@/lib/request-security";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";
import { sendPasswordResetEmail } from "@/lib/student-tokens";
import { captchaError } from "@/lib/recaptcha";

const SENT = "If an account uses that email, we've sent a link to reset the password. Check your inbox and spam folder.";

/** Ask for a password reset link. The answer is the same whether or not the email has an account. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter the email address you signed up with." }, { status: 400 });
  }

  const robot = await captchaError("forgot", body?.captcha, clientAddress(request.headers));
  if (robot) return NextResponse.json({ error: robot }, { status: 400 });

  const hour = 60 * 60 * 1000;
  const rules: Rule[] = [
    { key: `reset-ip:${clientAddress(request.headers)}`, limit: 10, windowMs: hour },
    { key: `reset-email:${email}`, limit: 3, windowMs: hour },
  ];
  // Over the limit: answer as usual but send nothing, so the inbox can't be flooded.
  if (isLimited(rules)) return NextResponse.json({ message: SENT });
  countAttempt(rules);

  try {
    const student = await prisma.student.findUnique({ where: { email }, select: { id: true, name: true, email: true, deactivatedAt: true } });
    if (student && !student.deactivatedAt) await sendPasswordResetEmail(request, student);
  } catch (error) {
    console.error("Password reset request failed:", error);
  }
  return NextResponse.json({ message: SENT });
}

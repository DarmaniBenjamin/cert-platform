import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent, verifyPassword } from "@/lib/student-auth";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";
import { CODE_TRIES, cancelEmailChange, changeTriesKey, confirmEmailChange, sendEmailChangeCode, sendEmailChangedNotice } from "@/lib/student-tokens";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Change the signed-in student's email address.
 *   { action: "request", email, password }  checks the password and sends a code to the new address
 *   { action: "confirm", code }              switches to the new address
 *   { action: "cancel" }                     forgets the pending address
 */
export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const action = body?.action;

  if (action === "cancel") {
    await cancelEmailChange(student.id);
    return NextResponse.json({ message: "Email change cancelled. Your address stays the same." });
  }

  if (action === "request") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!EMAIL.test(email) || email.length > 200) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    if (email === student.email) return NextResponse.json({ error: "That's already your email address." }, { status: 400 });

    // Requests are limited so the form can't be used to guess passwords or to spam an address.
    const rules: Rule[] = [{ key: `email-change-request:${student.id}`, limit: 5, windowMs: 60 * 60 * 1000 }];
    if (isLimited(rules)) return NextResponse.json({ error: "Too many tries. Wait an hour and try again." }, { status: 429 });
    countAttempt(rules);

    const row = await prisma.student.findUnique({ where: { id: student.id }, select: { passwordHash: true } });
    if (!row || !(await verifyPassword(password, row.passwordHash))) return NextResponse.json({ error: "Your current password isn't right." }, { status: 400 });
    if (await prisma.student.findUnique({ where: { email }, select: { id: true } })) {
      return NextResponse.json({ error: "Another account already uses that email address." }, { status: 409 });
    }
    const sent = await sendEmailChangeCode(student, email);
    if (!sent) return NextResponse.json({ error: "We couldn't send the code. Try again in a few minutes." }, { status: 502 });
    return NextResponse.json({ message: `We sent a 6-digit code to ${email}. Enter it below to finish.`, pendingEmail: email });
  }

  if (action === "confirm") {
    const code = typeof body.code === "string" ? body.code.replace(/\D/g, "") : "";
    if (code.length !== 6) return NextResponse.json({ error: "Enter the 6-digit code from the email." }, { status: 400 });
    const rules: Rule[] = [{ key: changeTriesKey(student.id), limit: CODE_TRIES, windowMs: 60 * 60 * 1000 }];
    if (isLimited(rules)) return NextResponse.json({ error: "Too many wrong codes. Start the change again to get a new code." }, { status: 429 });

    const result = await confirmEmailChange(student.id, code);
    if (result.ok) {
      await sendEmailChangedNotice(student.name, result.oldEmail, result.newEmail);
      return NextResponse.json({ message: `Done. Your email is now ${result.newEmail}. Use it to sign in from now on.` });
    }
    if (result.reason === "none") return NextResponse.json({ error: "There's no email change waiting. Start again." }, { status: 400 });
    if (result.reason === "taken") {
      await cancelEmailChange(student.id);
      return NextResponse.json({ error: "Another account started using that address, so it can't be used. Try a different one." }, { status: 409 });
    }
    countAttempt(rules);
    if (isLimited(rules)) {
      await cancelEmailChange(student.id);
      return NextResponse.json({ error: "Too many wrong codes, so the change was cancelled. Start again to get a new code." }, { status: 429 });
    }
    return NextResponse.json({ error: "That code isn't right or has expired." }, { status: 400 });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}

import { NextResponse } from "next/server";
import { getStudent } from "@/lib/student-auth";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";
import { CODE_TRIES, cancelCode, codeTriesKey, confirmWithCode } from "@/lib/student-tokens";

/** Confirm the signed-in student's email with the 6-digit code from the email: { code }. */
export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (student.emailVerified) return NextResponse.json({ message: "Your email is already confirmed." });

  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.replace(/\D/g, "") : "";
  if (code.length !== 6) return NextResponse.json({ error: "Enter the 6-digit code from the email." }, { status: 400 });

  const rules: Rule[] = [{ key: codeTriesKey(student.id), limit: CODE_TRIES, windowMs: 60 * 60 * 1000 }];
  if (isLimited(rules)) return NextResponse.json({ error: "Too many wrong codes. Send a new code and try again." }, { status: 429 });

  try {
    if (await confirmWithCode(student.id, code)) return NextResponse.json({ message: "Thanks! Your email address is confirmed." });
  } catch (error) {
    console.error("Email code check failed:", error);
    return NextResponse.json({ error: "Unable to confirm your email right now." }, { status: 500 });
  }

  countAttempt(rules);
  if (isLimited(rules)) {
    await cancelCode(student.id);
    return NextResponse.json({ error: "Too many wrong codes, so that code no longer works. Send a new code and try again." }, { status: 429 });
  }
  return NextResponse.json({ error: "That code isn't right or has expired. Check the newest email, or send a new code." }, { status: 400 });
}

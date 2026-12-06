import { NextResponse } from "next/server";
import { getStudent } from "@/lib/student-auth";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";
import { sendVerificationEmail } from "@/lib/student-tokens";

/** Send the signed-in student a new verification link (3 per hour). */
export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (student.emailVerified) return NextResponse.json({ message: "Your email is already confirmed." });

  const rules: Rule[] = [{ key: `verify-send:${student.id}`, limit: 3, windowMs: 60 * 60 * 1000 }];
  if (isLimited(rules)) return NextResponse.json({ error: "We've already sent several links. Check your inbox and spam folder, or try again in an hour." }, { status: 429 });
  countAttempt(rules);

  const sent = await sendVerificationEmail(request, student);
  if (!sent) return NextResponse.json({ error: "The email couldn't be sent right now. Please try again later." }, { status: 503 });
  return NextResponse.json({ message: `We've sent a new link to ${student.email}.` });
}

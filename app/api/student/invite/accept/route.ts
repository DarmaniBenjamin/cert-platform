import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { STUDENT_PASSWORD_RULE, createStudentSession, hashPassword, studentPasswordOk } from "@/lib/student-auth";
import { consumeToken } from "@/lib/student-tokens";
import { isHttps } from "@/lib/request-security";

/**
 * Accept an invite: { token, password }. Sets the password, confirms the email address
 * (the link was opened from that inbox) and signs the new student in.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  const password = body?.password;
  if (!studentPasswordOk(password)) return NextResponse.json({ error: `Password: ${STUDENT_PASSWORD_RULE}` }, { status: 400 });

  try {
    const student = await consumeToken(token, "invite");
    if (!student) {
      return NextResponse.json({ error: "This invite link has expired or was already used. Ask for a new invite, or use “Forgot password” on the log-in page." }, { status: 400 });
    }
    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.student.update({ where: { id: student.id }, data: { passwordHash, emailVerifiedAt: new Date() } }),
      prisma.studentToken.deleteMany({ where: { studentId: student.id, purpose: { in: ["invite", "reset", "verify", "verify-code"] }, usedAt: null } }),
    ]);
    await createStudentSession(student.id, isHttps(request));
    return NextResponse.json({ message: "Your password is set and your email is confirmed. Welcome to PassPath!" });
  } catch (error) {
    console.error("Accepting an invite failed:", error);
    return NextResponse.json({ error: "Unable to set your password. Try again." }, { status: 500 });
  }
}

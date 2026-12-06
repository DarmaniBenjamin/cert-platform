import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { STUDENT_PASSWORD_RULE, hashPassword, studentPasswordOk } from "@/lib/student-auth";
import { consumeToken } from "@/lib/student-tokens";

/** Set a new password from an emailed reset link. Every existing session is signed out. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  const password = body?.password;
  if (!studentPasswordOk(password)) return NextResponse.json({ error: `Password: ${STUDENT_PASSWORD_RULE}` }, { status: 400 });

  try {
    const student = await consumeToken(token, "reset");
    if (!student) {
      return NextResponse.json({ error: "This reset link has expired or was already used. Ask for a new one." }, { status: 400 });
    }
    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      // Following the emailed link also proves the student owns the address.
      prisma.student.update({ where: { id: student.id }, data: { passwordHash, emailVerifiedAt: new Date() } }),
      prisma.studentSession.deleteMany({ where: { studentId: student.id } }),
      prisma.studentToken.deleteMany({ where: { studentId: student.id, purpose: "reset", usedAt: null } }),
    ]);
    return NextResponse.json({ message: "Your password was changed. Log in with your new password." });
  } catch (error) {
    console.error("Password reset failed:", error);
    return NextResponse.json({ error: "Unable to reset your password." }, { status: 500 });
  }
}

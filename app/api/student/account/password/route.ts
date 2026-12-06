import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  STUDENT_PASSWORD_RULE,
  endOtherStudentSessions,
  getStudent,
  hashPassword,
  studentPasswordOk,
  verifyPassword,
} from "@/lib/student-auth";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";

/** Change the signed-in student's password: { current, next }. Other devices are signed out. */
export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const rules: Rule[] = [{ key: `change-password:${student.id}`, limit: 5, windowMs: 15 * 60 * 1000 }];
  if (isLimited(rules)) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });

  const body = await request.json().catch(() => null);
  const current = typeof body?.current === "string" ? body.current.slice(0, 200) : "";
  const next = body?.next;
  if (!studentPasswordOk(next)) return NextResponse.json({ error: `New password: ${STUDENT_PASSWORD_RULE}` }, { status: 400 });

  const row = await prisma.student.findUnique({ where: { id: student.id }, select: { passwordHash: true } });
  if (!row || !(await verifyPassword(current, row.passwordHash))) {
    countAttempt(rules);
    return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
  }

  await prisma.student.update({ where: { id: student.id }, data: { passwordHash: await hashPassword(next) } });
  const ended = await endOtherStudentSessions(student.id);
  return NextResponse.json({
    message: ended ? `Password changed. ${ended} other device${ended === 1 ? " was" : "s were"} signed out.` : "Password changed.",
  });
}

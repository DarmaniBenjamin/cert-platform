import { NextResponse } from "next/server";
import { endOtherStudentSessions, getStudent } from "@/lib/student-auth";

/** Sign out every other device; this one stays signed in. */
export async function DELETE() {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ended = await endOtherStudentSessions(student.id);
  return NextResponse.json({
    message: ended ? `Signed out ${ended} other device${ended === 1 ? "" : "s"}.` : "No other devices were signed in.",
  });
}

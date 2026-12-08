import { NextResponse } from "next/server";
import { getStudent } from "@/lib/student-auth";
import { setActiveCourse } from "@/lib/active-course";

/** POST { courseId }: the course labs, exams and the daily review follow. */
export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.courseId !== "string") return NextResponse.json({ error: "Invalid course." }, { status: 400 });
  if (!(await setActiveCourse(student.id, body.courseId))) return NextResponse.json({ error: "You're not enrolled in that course." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

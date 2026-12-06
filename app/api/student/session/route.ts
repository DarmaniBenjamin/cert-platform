import { NextResponse } from "next/server";
import { getStudent } from "@/lib/student-auth";

/** Whether this browser is signed in, for the public pages' header (which are prerendered). */
export async function GET() {
  const student = await getStudent();
  return NextResponse.json(student ? { signedIn: true, name: student.name } : { signedIn: false });
}

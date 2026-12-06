import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";

/** Update the signed-in student's display name: { name } */
export async function PATCH(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Enter your name (2 to 80 characters)." }, { status: 400 });
  await prisma.student.update({ where: { id: student.id }, data: { name } });
  return NextResponse.json({ message: "Your name was updated." });
}

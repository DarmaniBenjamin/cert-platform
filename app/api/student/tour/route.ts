import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";

/** The welcome tour was finished or skipped: don't start it again by itself. */
export async function POST() {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  await prisma.student.updateMany({ where: { id: student.id, tourSeenAt: null }, data: { tourSeenAt: new Date() } });
  return NextResponse.json({ ok: true });
}

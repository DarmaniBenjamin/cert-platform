import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { findLab } from "@/lib/netsim/labs";
import { guardLab } from "@/lib/billing/access";

export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const body = await request.json();
  if (typeof body.labId !== "string" || !findLab(body.labId)) {
    return NextResponse.json({ error: "Invalid lab." }, { status: 400 });
  }
  const locked = await guardLab(body.labId);
  if (locked) return locked;

  await prisma.labProgress.upsert({
    where: { studentId_labId: { studentId: student.id, labId: body.labId } },
    create: { studentId: student.id, labId: body.labId },
    update: { completedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}

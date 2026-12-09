import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { findLab } from "@/lib/netsim/labs";
import { isLabFlag } from "@/lib/netsim/flag";
import { guardLab } from "@/lib/billing/access";

/**
 * Record a finished lab: { labId, flag }. The flag is checked again here, so a lab can only be
 * marked complete by someone who really finished it (before, the lab id alone was enough).
 */
export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const spec = typeof body?.labId === "string" ? findLab(body.labId) : undefined;
  if (!spec) return NextResponse.json({ error: "Invalid lab." }, { status: 400 });
  const locked = await guardLab(spec.id);
  if (locked) return locked;
  if (typeof body.flag !== "string" || !(await isLabFlag(spec, body.flag.slice(0, 200)))) {
    return NextResponse.json({ error: "That flag isn't right." }, { status: 400 });
  }

  await prisma.labProgress.upsert({
    where: { studentId_labId: { studentId: student.id, labId: spec.id } },
    create: { studentId: student.id, labId: spec.id },
    update: { completedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}

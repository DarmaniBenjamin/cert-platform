import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { endAccessNow, giveFreeAccess, runDueCharges } from "@/lib/billing/engine";

/**
 * Admin actions on students' plans:
 * { action: "free", email, until?: "YYYY-MM-DD", note? }  full access without paying
 * { action: "end", studentId }                             end free access or a plan now
 * { action: "run" }                                        charge everything that is due
 */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;
  const body = await request.json().catch(() => null);
  const action = body?.action;

  if (action === "run") {
    const counts = await runDueCharges();
    return NextResponse.json({ message: `Done: ${counts.charged} charged, ${counts.failed} failed, ${counts.ended} ended.` });
  }

  if (action === "free") {
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const student = email ? await prisma.student.findUnique({ where: { email }, select: { id: true, email: true } }) : null;
    if (!student) return NextResponse.json({ error: "No student has that email address." }, { status: 404 });
    let until: Date | null = null;
    if (body?.until) {
      until = new Date(`${String(body.until)}T23:59:59Z`);
      if (Number.isNaN(until.getTime()) || until <= new Date()) {
        return NextResponse.json({ error: "Pick an end date in the future, or leave it empty for no end." }, { status: 400 });
      }
    }
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 200) : "";
    try {
      await giveFreeAccess(student.id, until, note);
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Something went wrong." }, { status: 502 });
    }
    await recordAudit(prisma, admin, {
      action: "billing.free",
      targetType: "student",
      targetId: student.id,
      summary: `Free access for ${student.email}${until ? ` until ${until.toISOString().slice(0, 10)}` : " with no end"}${note ? ` (${note})` : ""}.`,
    });
    return NextResponse.json({ message: `${student.email} now has full access.` });
  }

  if (action === "end") {
    const studentId = typeof body?.studentId === "string" ? body.studentId : "";
    const sub = await prisma.subscription.findUnique({ where: { studentId }, include: { student: { select: { email: true } } } });
    if (!sub) return NextResponse.json({ error: "That student has no plan." }, { status: 404 });
    try {
      await endAccessNow(studentId);
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Something went wrong." }, { status: 502 });
    }
    await recordAudit(prisma, admin, {
      action: "billing.end",
      targetType: "student",
      targetId: studentId,
      summary: `Ended access for ${sub.student.email} (was ${sub.status}).`,
    });
    return NextResponse.json({ message: `Access ended for ${sub.student.email}. Nothing more will be charged.` });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}

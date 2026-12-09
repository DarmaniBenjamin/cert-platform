import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { giveFreeAccess } from "@/lib/billing/engine";
import { NO_PASSWORD_YET } from "@/lib/student-auth";
import { sendInviteEmail } from "@/lib/student-tokens";

/**
 * Invite a tester: { name, email, freeAccess?: boolean, until?: "YYYY-MM-DD" }.
 * Creates the student account without a password and emails a link to choose one.
 * Inviting the same email again (before they've set a password) sends a fresh link.
 */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Enter their name (2 to 80 characters)." }, { status: 400 });
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });

  let until: Date | null = null;
  if (body?.freeAccess && body?.until) {
    until = new Date(`${String(body.until)}T23:59:59Z`);
    if (Number.isNaN(until.getTime()) || until <= new Date()) {
      return NextResponse.json({ error: "Pick a free-access end date in the future, or leave it empty for no end." }, { status: 400 });
    }
  }

  const existing = await prisma.student.findUnique({ where: { email }, select: { id: true, name: true, email: true, passwordHash: true, deactivatedAt: true } });
  if (existing && existing.passwordHash !== NO_PASSWORD_YET) {
    return NextResponse.json({ error: "That person already has an account. They can sign in, or use “Forgot password”." }, { status: 409 });
  }
  if (existing?.deactivatedAt) return NextResponse.json({ error: "That account is deactivated. Reactivate it first." }, { status: 409 });

  const student = existing
    ? await prisma.student.update({ where: { id: existing.id }, data: { name }, select: { id: true, name: true, email: true } })
    : await prisma.student.create({ data: { name, email, passwordHash: NO_PASSWORD_YET }, select: { id: true, name: true, email: true } });

  if (body?.freeAccess) {
    try {
      await giveFreeAccess(student.id, until, "Tester invite");
    } catch (error) {
      console.error("Invite: free access failed:", error);
      return NextResponse.json({ error: "The account was created, but free access couldn't be given. Give it from Billing, then invite again to send the email." }, { status: 502 });
    }
  }

  const problem = await sendInviteEmail(request, student, admin.name);
  await recordAudit(prisma, admin, {
    action: existing ? "student.reinvite" : "student.invite",
    targetType: "student",
    targetId: student.id,
    summary: `${existing ? "Sent a new invite to" : "Invited"} ${student.email}${body?.freeAccess ? ` with free access${until ? ` until ${until.toISOString().slice(0, 10)}` : ""}` : ""}${problem ? " (the email wasn't sent)" : ""}.`,
  });
  if (problem) return NextResponse.json({ error: `${existing ? "" : "The account was created, but "}${problem}` }, { status: 502 });
  return NextResponse.json({ message: `Invite sent to ${student.email}. The link works for 7 days.` });
}

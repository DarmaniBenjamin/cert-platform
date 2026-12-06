import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { ADMIN_COOKIE, PASSWORD_RULE, adminGuard, getAdmin, hashPassword, passwordOk } from "@/lib/admin-auth";
import { hashToken, verifyPassword } from "@/lib/student-auth";

/** Change the signed-in admin's password; other sessions for this admin are signed out. */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;

  const body = await request.json().catch(() => null);
  const current = typeof body?.current === "string" ? body.current : "";
  const next = typeof body?.next === "string" ? body.next : "";
  if (!passwordOk(next)) return NextResponse.json({ error: PASSWORD_RULE }, { status: 400 });

  const row = await prisma.admin.findUnique({ where: { id: admin.id }, select: { passwordHash: true } });
  if (!row || !(await verifyPassword(current, row.passwordHash))) {
    return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
  }

  await prisma.admin.update({ where: { id: admin.id }, data: { passwordHash: await hashPassword(next) } });
  const token = (await cookies()).get(ADMIN_COOKIE)?.value ?? "";
  await prisma.adminSession.deleteMany({ where: { adminId: admin.id, NOT: { tokenHash: hashToken(token) } } });
  return NextResponse.json({ ok: true });
}

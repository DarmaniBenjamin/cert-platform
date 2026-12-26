import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { saveSignupAlertTo } from "@/lib/settings";

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** Save where new sign-up alerts go: { to }. Send to: "" to turn them off. */
export async function PUT(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;

  const body = await request.json().catch(() => null);
  const to = typeof body?.to === "string" ? body.to.trim().slice(0, 200) : "";
  if (to && !EMAIL.test(to)) return NextResponse.json({ error: "Enter the email address the alerts should go to." }, { status: 400 });

  await saveSignupAlertTo(to);
  await recordAudit(prisma, admin, {
    action: "settings.signup-alerts",
    targetType: "settings",
    targetId: "signup-alerts",
    summary: to ? `Sign-up alerts now go to ${to}.` : "Sign-up alerts turned off.",
  });
  return NextResponse.json({ message: to ? `Saved. Each new sign-up will be emailed to ${to}.` : "Saved. Sign-up alerts are off." });
}

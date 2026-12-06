import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { sendTestMail } from "@/lib/mail";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";

/** Send a test email with the saved settings: { to } */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  const rules: Rule[] = [{ key: "admin-test-email", limit: 10, windowMs: 10 * 60 * 1000 }];
  if (isLimited(rules)) return NextResponse.json({ error: "Too many test emails. Wait a few minutes." }, { status: 429 });
  countAttempt(rules);

  const body = await request.json().catch(() => null);
  const to = typeof body?.to === "string" ? body.to.trim().slice(0, 200) : "";
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(to)) return NextResponse.json({ error: "Enter the address to send the test to." }, { status: 400 });

  const result = await sendTestMail(to);
  if (!result.ok) return NextResponse.json({ error: `The email server said: ${result.error}` }, { status: 502 });
  return NextResponse.json({ message: `Test email sent to ${to}. Check the inbox (and spam folder).` });
}

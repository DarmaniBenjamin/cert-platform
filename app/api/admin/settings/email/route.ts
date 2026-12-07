import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { saveEmailSettings } from "@/lib/settings";

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const HOST = /^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/;

/**
 * Save the email settings from Admin → Settings:
 * { siteUrl, host, port, user, password?, fromName, fromAddress }.
 * Leave password out (or empty) to keep the saved one; send clearPassword: true to remove it.
 * Send host "" to turn email off.
 */
export async function PUT(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;

  const body = await request.json().catch(() => null);
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const siteUrl = text(body?.siteUrl, 300).replace(/\/+$/, "");
  const host = text(body?.host, 253);
  const port = Number(body?.port);
  const user = text(body?.user, 300);
  const fromName = text(body?.fromName, 100).replace(/["\r\n<>]/g, "");
  const fromAddress = text(body?.fromAddress, 200);
  let password = typeof body?.password === "string" && body.password !== "" ? body.password.slice(0, 500) : undefined;
  // Google shows app passwords in groups of four ("abcd efgh ijkl mnop"); the spaces aren't part of it.
  if (host === "smtp.gmail.com" && password) password = password.replace(/\s+/g, "");

  if (siteUrl) {
    let url: URL | null = null;
    try {
      url = new URL(siteUrl);
    } catch {}
    if (!url || !["http:", "https:"].includes(url.protocol) || url.pathname !== "/" || url.search || url.hash) {
      return NextResponse.json({ error: "Site address: enter the address students use, like https://packetwise.example.com (no path after it)." }, { status: 400 });
    }
  }
  if (host) {
    if (!HOST.test(host)) return NextResponse.json({ error: "Email server: enter a host name like smtp.gmail.com." }, { status: 400 });
    if (!Number.isInteger(port) || port < 1 || port > 65535) return NextResponse.json({ error: "Port: enter a number such as 587 or 465." }, { status: 400 });
    if (!EMAIL.test(fromAddress)) return NextResponse.json({ error: "Sender address: enter the email address emails are sent from." }, { status: 400 });
    if (host === "smtp.gmail.com" && !EMAIL.test(user)) return NextResponse.json({ error: "Gmail address: enter the full address, like packetwise@gmail.com." }, { status: 400 });
  }

  await saveEmailSettings({
    siteUrl,
    host,
    port: Number.isInteger(port) && port > 0 ? port : 587,
    user,
    fromName,
    fromAddress,
    password: body?.clearPassword === true ? "" : password,
  });
  await recordAudit(prisma, admin, {
    action: "settings.email",
    targetType: "settings",
    targetId: "email",
    summary: host
      ? `Email settings saved: ${host}:${port}, sender ${fromAddress}${password ? ", new password" : ""}${siteUrl ? `, site ${siteUrl}` : ""}.`
      : `Email sending turned off${siteUrl ? `; site ${siteUrl}` : ""}.`,
  });
  return NextResponse.json({ message: host ? "Email settings saved. Send a test email to check them." : "Saved. Email sending is off." });
}

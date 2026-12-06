import "server-only";
import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, hashToken, verifyPassword } from "@/lib/student-auth";

/**
 * Admin authentication. Admins are a separate table from students with their
 * own session cookie, so a student session can never open the admin area.
 *
 * Every admin page calls requireAdminPage() and every /api/admin handler calls
 * adminGuard(); proxy.ts adds a quick first check in front of both.
 */

export const ADMIN_COOKIE = "certpath_admin_session";
const SESSION_HOURS = 12;

export { hashPassword };

export type AdminUser = { id: string; name: string; email: string };

/**
 * `secure` should be true only when the site is really served over HTTPS.
 * Browsers drop Secure cookies on plain http:// (for example `npm start` opened
 * on a LAN address), which made sign-in "succeed" and then bounce back.
 */
export async function createAdminSession(adminId: string, secure: boolean) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600000);
  await prisma.adminSession.create({ data: { adminId, tokenHash: hashToken(token), expiresAt } });
  // Old sessions are cleaned up whenever someone signs in.
  await prisma.adminSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });

  const jar = await cookies();
  jar.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

export async function getAdmin(): Promise<AdminUser | null> {
  // Session checks read the clock and the database, so they always run per request.
  await io();
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { admin: { select: { id: true, name: true, email: true } } },
  });
  if (!session || session.expiresAt <= new Date()) return null;
  return session.admin;
}

export async function destroyAdminSession() {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (token) await prisma.adminSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(ADMIN_COOKIE);
}

/** For admin pages: the signed-in admin, or a redirect to the admin sign-in page. */
export async function requireAdminPage(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin-login");
  return admin;
}

/**
 * For /api/admin route handlers: returns a response to send back when the
 * request is not from a signed-in admin (or comes from another site), else null.
 *
 *   const denied = await adminGuard(); if (denied) return denied;
 */
export async function adminGuard(): Promise<Response | null> {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
  const head = await headers();
  if (!sameOrigin(head)) return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  return null;
}

/** Writes must come from this site (cookies are SameSite=strict too; this is a second layer). */
function sameOrigin(head: Headers) {
  const origin = head.get("origin");
  if (!origin) return true; // same-origin GETs and non-browser tools send no Origin
  const host = head.get("x-forwarded-host") ?? head.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/* ---------- sign-in throttling ----------
 * Best effort, per server process. 5 failed attempts for the same email from
 * the same address, or 20 from one address for any email, lock sign-in there
 * for 15 minutes.
 */
const failures = new Map<string, { count: number; until: number }>();
const WINDOW_MS = 15 * 60 * 1000;

export function signInKeys(email: string, address: string) {
  return [
    { key: `pair:${email}|${address}`, limit: 5 },
    { key: `ip:${address}`, limit: 20 },
  ];
}

type Key = ReturnType<typeof signInKeys>[number];

export function signInBlocked(keys: Key[]) {
  const now = Date.now();
  return keys.some(({ key, limit }) => {
    const entry = failures.get(key);
    return !!entry && entry.count >= limit && entry.until > now;
  });
}

export function recordSignInFailure(keys: Key[]) {
  const now = Date.now();
  for (const { key } of keys) {
    const entry = failures.get(key);
    const fresh = !entry || entry.until <= now;
    failures.set(key, { count: fresh ? 1 : entry.count + 1, until: now + WINDOW_MS });
  }
}

export function clearSignInFailures(keys: Key[]) {
  for (const { key } of keys) if (key.startsWith("pair:")) failures.delete(key);
}

export async function checkAdminPassword(email: string, password: string) {
  const admin = await prisma.admin.findUnique({ where: { email: email.trim().toLowerCase() } });
  // Hash anyway when the email is unknown so timing doesn't reveal which emails exist.
  const ok = await verifyPassword(password, admin?.passwordHash ?? "00:00");
  return admin && ok ? admin : null;
}

export const PASSWORD_RULE = "Use at least 12 characters.";
export const passwordOk = (password: string) => typeof password === "string" && password.length >= 12 && password.length <= 200;

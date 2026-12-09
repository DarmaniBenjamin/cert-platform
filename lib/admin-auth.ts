import "server-only";
import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, hashToken, verifyPassword } from "@/lib/student-auth";
import { isSameOrigin } from "@/lib/request-security";
import { clearAttempts, countAttempt, isLimited, type Rule } from "@/lib/rate-limit";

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

/**
 * For admin pages: the signed-in admin. Anyone else gets the normal "page not found" page,
 * so the admin area doesn't reveal that it exists or where to sign in (admins use /admin-login).
 */
export async function requireAdminPage(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) notFound();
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
  // "Not found" rather than "sign in required", so the admin API doesn't reveal that it exists.
  if (!admin) return NextResponse.json({ error: "Not found. If you're an admin, sign in again at /admin-login." }, { status: 404 });
  const head = await headers();
  if (!isSameOrigin(head)) return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  return null;
}

/* ---------- sign-in throttling ----------
 * 5 failed attempts for the same email from the same address, or 20 from one
 * address for any email, lock sign-in there for 15 minutes.
 */
const WINDOW_MS = 15 * 60 * 1000;

export function signInKeys(email: string, address: string): Rule[] {
  return [
    { key: `admin-pair:${email}|${address}`, limit: 5, windowMs: WINDOW_MS },
    { key: `admin-ip:${address}`, limit: 20, windowMs: WINDOW_MS },
  ];
}

export const signInBlocked = (keys: Rule[]) => isLimited(keys);
export const recordSignInFailure = (keys: Rule[]) => countAttempt(keys);
export const clearSignInFailures = (keys: Rule[]) => clearAttempts(keys.filter((rule) => rule.key.startsWith("admin-pair:")).map((rule) => rule.key));

export async function checkAdminPassword(email: string, password: string) {
  const admin = await prisma.admin.findUnique({ where: { email: email.trim().toLowerCase() } });
  // Hash anyway when the email is unknown so timing doesn't reveal which emails exist.
  const ok = await verifyPassword(password, admin?.passwordHash ?? "00:00");
  return admin && ok ? admin : null;
}

export const PASSWORD_RULE = "Use at least 12 characters.";
export const passwordOk = (password: string) => typeof password === "string" && password.length >= 12 && password.length <= 200;

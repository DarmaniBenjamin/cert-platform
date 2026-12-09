import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";

/**
 * Student sign-in. A session is a random 256-bit token kept only in an
 * httpOnly cookie; the database stores its SHA-256 hash, so a leaked database
 * can't be used to sign in. Passwords are hashed with scrypt.
 */

const scrypt = promisify(scryptCallback);
export const STUDENT_COOKIE = "certpath_student_session";
const SESSION_DAYS = 14;

export const STUDENT_PASSWORD_RULE = "Use 10 to 128 characters.";
export const studentPasswordOk = (password: unknown): password is string =>
  typeof password === "string" && password.length >= 10 && password.length <= 128;

/**
 * The password hash of an invited account that hasn't chosen a password yet. It can never
 * match a password (verifyPassword needs "salt:key"), so the account can't be signed in to
 * until the invite link is used (or the password is reset).
 */
export const NO_PASSWORD_YET = "invited:";

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(key, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * `secure` should be true only when the site is really served over HTTPS
 * (isHttps(request)); browsers drop Secure cookies on plain http://.
 */
export async function createStudentSession(studentId: string, secure: boolean) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);

  await prisma.studentSession.create({
    data: { studentId, tokenHash: hashToken(token), expiresAt },
  });
  // Expired sessions are cleaned up whenever someone signs in.
  await prisma.studentSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });

  const jar = await cookies();
  jar.set(STUDENT_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export type StudentUser = { id: string; name: string; email: string; emailVerified: boolean };

export async function getStudent(): Promise<StudentUser | null> {
  // Session checks read the clock and the database, so they always run per request.
  await io();
  const jar = await cookies();
  const token = jar.get(STUDENT_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.studentSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { student: { select: { id: true, name: true, email: true, deactivatedAt: true, emailVerifiedAt: true } } },
  });

  // Deactivated accounts are signed out everywhere, even with an old session cookie.
  if (!session || session.expiresAt <= new Date() || session.student.deactivatedAt) return null;
  const { id, name, email, emailVerifiedAt } = session.student;
  return { id, name, email, emailVerified: !!emailVerifiedAt };
}

/** The hash of this browser's session token, or "" when signed out. */
export async function currentSessionHash() {
  const token = (await cookies()).get(STUDENT_COOKIE)?.value;
  return token ? hashToken(token) : "";
}

/** Sign the student out on every other device; this browser stays signed in. Returns how many sessions ended. */
export async function endOtherStudentSessions(studentId: string) {
  const keep = await currentSessionHash();
  const result = await prisma.studentSession.deleteMany({ where: { studentId, NOT: { tokenHash: keep } } });
  return result.count;
}

export async function destroyStudentSession() {
  const jar = await cookies();
  const token = jar.get(STUDENT_COOKIE)?.value;

  if (token) {
    await prisma.studentSession.deleteMany({
      where: { tokenHash: hashToken(token) },
    });
  }

  jar.delete(STUDENT_COOKIE);
}

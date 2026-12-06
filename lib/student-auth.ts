import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";

const scrypt = promisify(scryptCallback);
const COOKIE = "certpath_student_session";
const SESSION_DAYS = 14;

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

export async function createStudentSession(studentId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);

  await prisma.studentSession.create({
    data: { studentId, tokenHash: hashToken(token), expiresAt },
  });

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getStudent() {
  // Session checks read the clock and the database, so they always run per request.
  await io();
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.studentSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { student: { select: { id: true, name: true, email: true, deactivatedAt: true } } },
  });

  // Deactivated accounts are signed out everywhere, even with an old session cookie.
  if (!session || session.expiresAt <= new Date() || session.student.deactivatedAt) return null;
  const { id, name, email } = session.student;
  return { id, name, email };
}

export async function destroyStudentSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;

  if (token) {
    await prisma.studentSession.deleteMany({
      where: { tokenHash: hashToken(token) },
    });
  }

  jar.delete(COOKIE);
}

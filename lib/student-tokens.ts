import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/student-auth";
import { linkEmail, publicUrl, sendMail } from "@/lib/mail";
import { clearAttempts } from "@/lib/rate-limit";

/**
 * One-time links emailed to students. The link carries a random token; the
 * database keeps only its hash, the expiry, and when it was used. Creating a
 * new link cancels any unused link of the same kind.
 */

export type TokenPurpose = "reset" | "verify" | "verify-code";

const LIFETIME_MS: Record<TokenPurpose, number> = {
  reset: 60 * 60 * 1000,
  verify: 48 * 60 * 60 * 1000,
  "verify-code": 60 * 60 * 1000,
};

/** Wrong codes allowed before the code stops working (a new one can be sent). */
export const CODE_TRIES = 5;
export const codeTriesKey = (studentId: string) => `verify-code:${studentId}`;

/** Codes are short, so the stored hash also includes the student. */
const codeHash = (studentId: string, code: string) => hashToken(`verify-code:${studentId}:${code}`);

async function issue(studentId: string, purpose: TokenPurpose) {
  const token = purpose === "verify-code" ? String(randomInt(0, 1_000_000)).padStart(6, "0") : randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.studentToken.deleteMany({ where: { studentId, purpose, usedAt: null } }),
    prisma.studentToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 86400000) } } }),
    prisma.studentToken.create({
      data: {
        studentId,
        purpose,
        tokenHash: purpose === "verify-code" ? codeHash(studentId, token) : hashToken(token),
        expiresAt: new Date(Date.now() + LIFETIME_MS[purpose]),
      },
    }),
  ]);
  return token;
}

/** The student a valid, unused token belongs to (without using it up), or null. */
export async function peekToken(token: string, purpose: TokenPurpose) {
  // Reads the clock and the database, so it always runs per request.
  await io();
  if (!token || token.length > 200) return null;
  const row = await prisma.studentToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { student: { select: { id: true, name: true, email: true, deactivatedAt: true } } },
  });
  if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt <= new Date() || row.student.deactivatedAt) return null;
  return row;
}

/**
 * Use a token up. Only one request can succeed, even if two arrive at the same
 * moment: the update only matches while usedAt is still empty.
 */
export async function consumeToken(token: string, purpose: TokenPurpose) {
  const row = await peekToken(token, purpose);
  if (!row) return null;
  const claimed = await prisma.studentToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  return claimed.count === 1 ? row.student : null;
}

type Recipient = { id: string; name: string; email: string };

export async function sendPasswordResetEmail(request: Request, student: Recipient) {
  const base = await publicUrl(request);
  if (!base) {
    console.error("Password reset email not sent: set the site address in Admin → Settings → Email.");
    return false;
  }
  const token = await issue(student.id, "reset");
  return sendMail(
    linkEmail({
      to: student.email,
      subject: "Reset your Packetwise password",
      greeting: `Hi ${student.name},`,
      lines: ["Someone (hopefully you) asked to reset the password for your Packetwise account.", "The link works once and expires in 1 hour."],
      button: "Choose a new password",
      url: `${base}/reset-password?token=${token}`,
      footer: "If you didn't ask for this, you can ignore this email. Your password stays the same.",
    })
  );
}

/**
 * Email a 6-digit code (typed into the banner on the dashboard) and, when the
 * site address is set, a link that does the same.
 */
export async function sendVerificationEmail(request: Request, student: Recipient, { welcome = false } = {}) {
  const base = await publicUrl(request);
  const firstName = student.name.trim().split(/\s+/)[0] || student.name;
  const code = await issue(student.id, "verify-code");
  clearAttempts([codeTriesKey(student.id)]);
  const link = base ? `${base}/verify-email?token=${await issue(student.id, "verify")}` : undefined;
  return sendMail(
    linkEmail({
      to: student.email,
      subject: welcome ? `Welcome to Packetwise, ${firstName}!` : `${code} is your Packetwise confirmation code`,
      greeting: welcome ? `Welcome to Packetwise, ${firstName}!` : `Hi ${firstName},`,
      lines: welcome
        ? [
            "Your account is ready. Every course comes with step-by-step lessons, hands-on CLI labs and practice exams, and your progress is saved as you go.",
            "One last step: enter this code on your dashboard to confirm your email address. It expires in 1 hour.",
          ]
        : ["Enter this code on your dashboard to confirm your email address. It expires in 1 hour."],
      code,
      button: link ? "Or confirm with one click" : undefined,
      url: link,
      footer: welcome ? "Happy learning! If you didn't create a Packetwise account, you can ignore this email." : "If you didn't create a Packetwise account, you can ignore this email.",
    })
  );
}

/** Mark the email confirmed when the code is right. Returns false for a wrong or expired code. */
export async function confirmWithCode(studentId: string, code: string) {
  if (!/^\d{6}$/.test(code)) return false;
  await io();
  const row = await prisma.studentToken.findUnique({ where: { tokenHash: codeHash(studentId, code) } });
  if (!row || row.studentId !== studentId || row.purpose !== "verify-code" || row.usedAt || row.expiresAt <= new Date()) return false;
  const claimed = await prisma.studentToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return false;
  await prisma.$transaction([
    prisma.student.update({ where: { id: studentId }, data: { emailVerifiedAt: new Date() } }),
    prisma.studentToken.deleteMany({ where: { studentId, purpose: { in: ["verify", "verify-code"] }, usedAt: null } }),
  ]);
  return true;
}

/** Too many wrong codes: the current code stops working. */
export async function cancelCode(studentId: string) {
  await prisma.studentToken.deleteMany({ where: { studentId, purpose: "verify-code", usedAt: null } });
}

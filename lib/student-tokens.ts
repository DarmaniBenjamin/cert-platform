import "server-only";
import { randomBytes } from "node:crypto";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/student-auth";
import { linkEmail, publicUrl, sendMail } from "@/lib/mail";

/**
 * One-time links emailed to students. The link carries a random token; the
 * database keeps only its hash, the expiry, and when it was used. Creating a
 * new link cancels any unused link of the same kind.
 */

export type TokenPurpose = "reset" | "verify";

const LIFETIME_MS: Record<TokenPurpose, number> = {
  reset: 60 * 60 * 1000,
  verify: 48 * 60 * 60 * 1000,
};

async function issue(studentId: string, purpose: TokenPurpose) {
  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.studentToken.deleteMany({ where: { studentId, purpose, usedAt: null } }),
    prisma.studentToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 86400000) } } }),
    prisma.studentToken.create({
      data: { studentId, purpose, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LIFETIME_MS[purpose]) },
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
  const base = publicUrl(request);
  if (!base) {
    console.error("Password reset email not sent: set APP_URL in .env (for example APP_URL=https://your-domain).");
    return false;
  }
  const token = await issue(student.id, "reset");
  return sendMail(
    linkEmail({
      to: student.email,
      subject: "Reset your CERTPATH password",
      greeting: `Hi ${student.name},`,
      lines: ["Someone (hopefully you) asked to reset the password for your CERTPATH account.", "The link works once and expires in 1 hour."],
      button: "Choose a new password",
      url: `${base}/reset-password?token=${token}`,
      footer: "If you didn't ask for this, you can ignore this email. Your password stays the same.",
    })
  );
}

export async function sendVerificationEmail(request: Request, student: Recipient) {
  const base = publicUrl(request);
  if (!base) {
    console.error("Verification email not sent: set APP_URL in .env (for example APP_URL=https://your-domain).");
    return false;
  }
  const token = await issue(student.id, "verify");
  return sendMail(
    linkEmail({
      to: student.email,
      subject: "Confirm your email for CERTPATH",
      greeting: `Hi ${student.name},`,
      lines: ["Welcome to CERTPATH! Please confirm that this is your email address.", "The link expires in 2 days."],
      button: "Confirm my email",
      url: `${base}/verify-email?token=${token}`,
      footer: "If you didn't create a CERTPATH account, you can ignore this email.",
    })
  );
}

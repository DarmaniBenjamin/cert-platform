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

export type TokenPurpose = "reset" | "verify" | "verify-code" | "email-change" | "invite";

const LIFETIME_MS: Record<TokenPurpose, number> = {
  reset: 60 * 60 * 1000,
  verify: 48 * 60 * 60 * 1000,
  "verify-code": 60 * 60 * 1000,
  "email-change": 60 * 60 * 1000,
  invite: 7 * 24 * 60 * 60 * 1000,
};

/** Wrong codes allowed before the code stops working (a new one can be sent). */
export const CODE_TRIES = 5;
export const codeTriesKey = (studentId: string) => `verify-code:${studentId}`;

/** Codes are short, so the stored hash also includes the student. */
const codeHash = (studentId: string, code: string) => hashToken(`verify-code:${studentId}:${code}`);
/** Email-change codes also include the new address, so a code only confirms the address it was sent to. */
const changeHash = (studentId: string, email: string, code: string) => hashToken(`email-change:${studentId}:${email}:${code}`);
export const changeTriesKey = (studentId: string) => `email-change:${studentId}`;

async function issue(studentId: string, purpose: TokenPurpose, email?: string) {
  const isCode = purpose === "verify-code" || purpose === "email-change";
  const token = isCode ? String(randomInt(0, 1_000_000)).padStart(6, "0") : randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.studentToken.deleteMany({ where: { studentId, purpose, usedAt: null } }),
    prisma.studentToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 86400000) } } }),
    prisma.studentToken.create({
      data: {
        studentId,
        purpose,
        tokenHash: purpose === "verify-code" ? codeHash(studentId, token) : purpose === "email-change" ? changeHash(studentId, email ?? "", token) : hashToken(token),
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
      subject: "Reset your PassPath password",
      greeting: `Hi ${student.name},`,
      lines: ["Someone (hopefully you) asked to reset the password for your PassPath account.", "The link works once and expires in 1 hour."],
      button: "Choose a new password",
      url: `${base}/reset-password?token=${token}`,
      footer: "If you didn't ask for this, you can ignore this email. Your password stays the same.",
    })
  );
}

/**
 * Invite someone an admin added (a tester, for example): an email with the site's address and
 * a link to choose a password. Choosing it also confirms the email address and signs them in.
 * Returns an error message, or null when the email was sent.
 */
export async function sendInviteEmail(request: Request, student: Recipient, invitedBy: string) {
  const base = await publicUrl(request);
  if (!base) return "Set the site address in Admin → Settings → Email first: the invite link needs it.";
  const token = await issue(student.id, "invite");
  const firstName = student.name.trim().split(/\s+/)[0] || student.name;
  const sent = await sendMail(
    linkEmail({
      to: student.email,
      subject: `You're invited to try PassPath`,
      greeting: `Hi ${firstName},`,
      lines: [
        `${invitedBy} invited you to test PassPath, an IT certification training site with step-by-step lessons, hands-on CLI labs and practice exams.`,
        `The site is at ${base}. An account is ready for you as ${student.email}: choose a password with the button below and you're in. Setting it also confirms your email address.`,
        "The link works once and expires in 7 days.",
      ],
      button: "Set my password",
      url: `${base}/accept-invite?token=${token}`,
      footer: "If you weren't expecting this, you can ignore this email and no account will be used.",
    })
  );
  return sent ? null : "The invite email couldn't be sent. Check Admin → Settings → Email, then send it again.";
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
      subject: welcome ? `Welcome to PassPath, ${firstName}!` : `${code} is your PassPath confirmation code`,
      greeting: welcome ? `Welcome to PassPath, ${firstName}!` : `Hi ${firstName},`,
      lines: welcome
        ? [
            "Your account is ready. Every course comes with step-by-step lessons, hands-on CLI labs and practice exams, and your progress is saved as you go.",
            "One last step: enter this code on your dashboard to confirm your email address. It expires in 1 hour.",
          ]
        : ["Enter this code on your dashboard to confirm your email address. It expires in 1 hour."],
      code,
      button: link ? "Or confirm with one click" : undefined,
      url: link,
      footer: welcome ? "Happy learning! If you didn't create a PassPath account, you can ignore this email." : "If you didn't create a PassPath account, you can ignore this email.",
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

/* ---------------- changing the email address ---------------- */

/** Send a 6-digit code to the new address. The change happens only when that code is entered. */
export async function sendEmailChangeCode(student: Recipient, newEmail: string) {
  const firstName = student.name.trim().split(/\s+/)[0] || student.name;
  await prisma.student.update({ where: { id: student.id }, data: { pendingEmail: newEmail } });
  const code = await issue(student.id, "email-change", newEmail);
  clearAttempts([changeTriesKey(student.id)]);
  return sendMail(
    linkEmail({
      to: newEmail,
      subject: `${code} is your code to change your PassPath email`,
      greeting: `Hi ${firstName},`,
      lines: [
        `You asked to change the email on your PassPath account from ${student.email} to this address.`,
        "Enter this code on your Account page to confirm it. It expires in 1 hour.",
      ],
      code,
      footer: "If you didn't ask for this, ignore this email and nothing will change.",
    })
  );
}

export type EmailChangeResult = { ok: true; oldEmail: string; newEmail: string } | { ok: false; reason: "wrong" | "none" | "taken" };

/** Switch to the pending address when the code is right. The new address counts as confirmed. */
export async function confirmEmailChange(studentId: string, code: string): Promise<EmailChangeResult> {
  await io();
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { email: true, pendingEmail: true } });
  if (!student?.pendingEmail) return { ok: false, reason: "none" };
  if (!/^\d{6}$/.test(code)) return { ok: false, reason: "wrong" };
  const row = await prisma.studentToken.findUnique({ where: { tokenHash: changeHash(studentId, student.pendingEmail, code) } });
  if (!row || row.studentId !== studentId || row.purpose !== "email-change" || row.usedAt || row.expiresAt <= new Date()) return { ok: false, reason: "wrong" };
  const newEmail = student.pendingEmail;
  const taken = await prisma.student.findFirst({ where: { email: newEmail, NOT: { id: studentId } }, select: { id: true } });
  if (taken) return { ok: false, reason: "taken" };
  const claimed = await prisma.studentToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return { ok: false, reason: "wrong" };
  try {
    await prisma.$transaction([
      prisma.student.update({ where: { id: studentId }, data: { email: newEmail, pendingEmail: null, emailVerifiedAt: new Date() } }),
      // Links and codes sent to the old address stop working.
      prisma.studentToken.deleteMany({ where: { studentId, usedAt: null } }),
    ]);
  } catch {
    // Someone registered the address a moment ago (unique email).
    return { ok: false, reason: "taken" };
  }
  return { ok: true, oldEmail: student.email, newEmail };
}

export async function cancelEmailChange(studentId: string) {
  await prisma.$transaction([
    prisma.student.update({ where: { id: studentId }, data: { pendingEmail: null } }),
    prisma.studentToken.deleteMany({ where: { studentId, purpose: "email-change", usedAt: null } }),
  ]);
}

/** Tell the old address that the account now uses a different email. */
export function sendEmailChangedNotice(name: string, oldEmail: string, newEmail: string) {
  const firstName = name.trim().split(/\s+/)[0] || name;
  return sendMail(
    linkEmail({
      to: oldEmail,
      subject: "Your PassPath email address was changed",
      greeting: `Hi ${firstName},`,
      lines: [`The email address on your PassPath account was changed to ${newEmail}. Sign in with the new address from now on.`],
      footer: "If you didn't make this change, reply to this email or contact us straight away.",
    })
  );
}

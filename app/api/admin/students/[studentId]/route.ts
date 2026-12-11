import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { maskEmail, recordAudit } from "@/lib/admin/audit";

type Params = { params: Promise<{ studentId: string }> };

/**
 * Every action must repeat the student's email. The confirmation dialog asks
 * the admin to type it, so a stale page or a mis-click can't hit the wrong account.
 */
async function loadTarget(request: Request, { params }: Params) {
  const denied = await adminGuard();
  if (denied) return { denied };
  const admin = await getAdmin();
  if (!admin) return { denied: NextResponse.json({ error: "Admin sign-in required." }, { status: 401 }) };

  const { studentId } = await params;
  const body = await request.json().catch(() => ({}));
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true, name: true, email: true, deactivatedAt: true },
  });
  if (!student) {
    return { denied: NextResponse.json({ error: "That student no longer exists. Refresh the list." }, { status: 404 }) };
  }
  const confirmEmail = typeof body.confirmEmail === "string" ? body.confirmEmail.trim().toLowerCase() : "";
  if (confirmEmail !== student.email.toLowerCase()) {
    return { denied: NextResponse.json({ error: "The email you typed doesn't match this student's email." }, { status: 400 }) };
  }
  return { admin, student, body };
}

/** Deactivate or reactivate: { action: "deactivate" | "reactivate", confirmEmail } */
export async function PATCH(request: Request, context: Params) {
  const target = await loadTarget(request, context);
  if (target.denied) return target.denied;
  const { admin, student, body } = target;

  try {
    if (body.action === "deactivate") {
      if (student.deactivatedAt) return NextResponse.json({ error: `${student.name} is already deactivated.` }, { status: 409 });
      await prisma.$transaction(async (tx) => {
        await tx.student.update({ where: { id: student.id }, data: { deactivatedAt: new Date() } });
        // Sign the student out everywhere straight away.
        await tx.studentSession.deleteMany({ where: { studentId: student.id } });
        await recordAudit(tx, admin, {
          action: "student.deactivate",
          targetType: "student",
          targetId: student.id,
          summary: `Deactivated ${student.name} <${student.email}>. Records kept; sign-in blocked.`,
        });
      });
      return NextResponse.json({ message: `${student.name}'s account was deactivated. They can no longer sign in; their records are kept.` });
    }

    if (body.action === "reactivate") {
      if (!student.deactivatedAt) return NextResponse.json({ error: `${student.name} is already active.` }, { status: 409 });
      await prisma.$transaction(async (tx) => {
        await tx.student.update({ where: { id: student.id }, data: { deactivatedAt: null } });
        await recordAudit(tx, admin, {
          action: "student.reactivate",
          targetType: "student",
          targetId: student.id,
          summary: `Reactivated ${student.name} <${student.email}>.`,
        });
      });
      return NextResponse.json({ message: `${student.name}'s account was reactivated. They can sign in again.` });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    console.error("Student status update error:", error);
    return NextResponse.json({ error: "Unable to update the student's account." }, { status: 500 });
  }
}

/** Permanently delete a student and every record that belongs to them. Course content is never touched. */
export async function DELETE(request: Request, context: Params) {
  const target = await loadTarget(request, context);
  if (target.denied) return target.denied;
  const { admin, student } = target;

  try {
    const removed = await prisma.$transaction(async (tx) => {
      const where = { studentId: student.id };
      // Explicit deletes (the schema also cascades) so the counts are exact and nothing depends on SQLite pragmas.
      const counts = {
        sessions: (await tx.studentSession.deleteMany({ where })).count,
        enrollments: (await tx.enrollment.deleteMany({ where })).count,
        courseProgress: (await tx.studentCourseProgress.deleteMany({ where })).count,
        lessonProgress: (await tx.lessonProgress.deleteMany({ where })).count,
        lessonActivity: (await tx.lessonActivity.deleteMany({ where })).count,
        labProgress: (await tx.labProgress.deleteMany({ where })).count,
        attempts: (await tx.assessmentAttempt.deleteMany({ where })).count,
        certificates: (await tx.certificate.deleteMany({ where })).count,
      };
      await tx.student.delete({ where: { id: student.id } });
      // The student's name and full email are not kept once the account is gone.
      await recordAudit(tx, admin, {
        action: "student.delete",
        targetType: "student",
        targetId: student.id,
        summary:
          `Permanently deleted student ${maskEmail(student.email)} (removed: enrollments ${counts.enrollments}, ` +
          `completed lessons ${counts.lessonProgress}, lesson activity ${counts.lessonActivity}, lab records ${counts.labProgress}, ` +
          `assessment attempts ${counts.attempts}, certificates ${counts.certificates}, course progress ${counts.courseProgress}, sessions ${counts.sessions}).`,
      });
      return counts;
    });
    return NextResponse.json({ message: `${student.name}'s account and all of their records were permanently deleted.`, removed });
  } catch (error) {
    console.error("Student delete error:", error);
    return NextResponse.json({ error: "Unable to delete the student. Nothing was changed." }, { status: 500 });
  }
}

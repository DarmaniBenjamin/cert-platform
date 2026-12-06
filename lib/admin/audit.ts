import "server-only";
import type { Prisma } from "@prisma/client";
import type { AdminUser } from "@/lib/admin-auth";

type Db = Prisma.TransactionClient;

/** Write an audit entry inside the same transaction as the change it records. */
export function recordAudit(
  db: Db,
  admin: AdminUser,
  entry: { action: string; targetType: string; targetId: string; summary: string }
) {
  return db.adminAuditLog.create({
    data: { adminId: admin.id, adminEmail: admin.email, ...entry },
  });
}

/** "darmani@example.com" -> "d•••@example.com". Used once a student's account is gone. */
export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!domain) return "•••";
  return `${local.slice(0, 1)}•••@${domain}`;
}

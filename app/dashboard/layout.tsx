export const instant = false;

import { redirect } from "next/navigation";
import { getStudent } from "@/lib/student-auth";
import { prisma } from "@/lib/prisma";
import { ensureEnrollments } from "@/lib/enrollment";
import { StudentShell } from "@/components/student/student-shell";
import { billingNotice, getAccess } from "@/lib/billing/access";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const student = await getStudent();
  if (!student) redirect("/login");
  await ensureEnrollments(student.id);
  const seen = await prisma.student.findUnique({ where: { id: student.id }, select: { tourSeenAt: true } });
  return (
    <StudentShell name={student.name} emailVerified={student.emailVerified} billing={billingNotice(await getAccess(student.id))} showTour={!seen?.tourSeenAt}>
      {children}
    </StudentShell>
  );
}

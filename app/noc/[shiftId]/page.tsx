export const instant = false;

import { notFound, redirect } from "next/navigation";
import { getStudent } from "@/lib/student-auth";
import { StudentShell } from "@/components/student/student-shell";
import { billingNotice, getAccess, lockFor } from "@/lib/billing/access";
import { LockedPanel } from "@/components/billing/locked-panel";
import { findShift, NOC_SHIFTS } from "@/lib/noc/shifts";
import { NocLoader } from "@/components/noc/noc-loader";

type PageProps = { params: Promise<{ shiftId: string }> };

export function generateStaticParams() {
  return NOC_SHIFTS.map((shift) => ({ shiftId: shift.id }));
}

export async function generateMetadata({ params }: PageProps) {
  const shift = findShift((await params).shiftId);
  return { title: shift ? `${shift.title} · NOC shift` : "Shift not found" };
}

export default async function NocShiftPage({ params }: PageProps) {
  const student = await getStudent();
  if (!student) redirect("/login");
  const { shiftId } = await params;
  const shift = findShift(shiftId);
  if (!shift) notFound();
  const access = await getAccess(student.id);
  return (
    <StudentShell name={student.name} emailVerified={student.emailVerified} billing={billingNotice(access)}>
      {access.level === "none" ? (
        <div className="mx-auto max-w-2xl py-6">
          <LockedPanel lock={lockFor(access, true)} title={shift.title} />
        </div>
      ) : (
        <NocLoader id={shift.id} />
      )}
    </StudentShell>
  );
}

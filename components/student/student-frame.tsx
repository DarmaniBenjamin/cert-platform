import type { ReactNode } from "react";
import { getStudent } from "@/lib/student-auth";
import { billingNotice, getAccess } from "@/lib/billing/access";
import { StudentShell } from "@/components/student/student-shell";
import { SiteHeader } from "@/components/ui/site-header";

/**
 * Pages students use that live outside /dashboard (assessments, drills):
 * signed-in students keep their dashboard navigation; visitors get the site header.
 */
export async function StudentFrame({ children }: { children: ReactNode }) {
  const student = await getStudent();
  if (!student) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <SiteHeader position="sticky" />
        <main className="mx-auto min-w-0 max-w-[1500px] px-4 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">{children}</main>
      </div>
    );
  }
  return (
    <StudentShell name={student.name} email={student.email} emailVerified={student.emailVerified} billing={billingNotice(await getAccess(student.id))}>
      {children}
    </StudentShell>
  );
}

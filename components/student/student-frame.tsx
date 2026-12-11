import type { ReactNode } from "react";
import { getStudent } from "@/lib/student-auth";
import { billingNotice, getAccess } from "@/lib/billing/access";
import { StudentShell } from "@/components/student/student-shell";
import { SiteHeader } from "@/components/ui/site-header";
import { Backdrop } from "@/components/ui/backdrop";

/**
 * Pages students use that live outside /dashboard (assessments, drills):
 * signed-in students keep their dashboard navigation; visitors get the site header.
 */
export async function StudentFrame({ children }: { children: ReactNode }) {
  const student = await getStudent();
  if (!student) {
    return (
      <div className="relative isolate min-h-screen bg-background text-foreground">
        <Backdrop />
        <SiteHeader position="sticky" />
        <main className="mx-auto min-w-0 max-w-[83.3333rem] min-[2400px]:max-w-[120rem] px-4 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">{children}</main>
      </div>
    );
  }
  return (
    <StudentShell name={student.name} emailVerified={student.emailVerified} billing={billingNotice(await getAccess(student.id))}>
      {children}
    </StudentShell>
  );
}

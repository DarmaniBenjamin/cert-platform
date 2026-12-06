export const instant = false;

import { redirect } from "next/navigation";
import { getStudent } from "@/lib/student-auth";
import { ensureEnrollments } from "@/lib/enrollment";
import { StudentShell } from "@/components/student/student-shell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const student = await getStudent();
  if (!student) redirect("/login");
  await ensureEnrollments(student.id);
  return (
    <StudentShell name={student.name} email={student.email} emailVerified={student.emailVerified}>
      {children}
    </StudentShell>
  );
}

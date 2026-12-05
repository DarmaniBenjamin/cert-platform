export const instant = false;

import { redirect } from "next/navigation";
import { getStudent } from "@/lib/student-auth";
import { StudentShell } from "@/components/student/student-shell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const student = await getStudent();
  if (!student) redirect("/login");
  return <StudentShell name={student.name}>{children}</StudentShell>;
}

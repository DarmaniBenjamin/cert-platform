export const instant = false;

import { prisma } from "@/lib/prisma";
import { currentSessionHash, getStudent } from "@/lib/student-auth";
import { NameForm, PasswordForm, SessionsCard } from "@/components/student/account-forms";

export const metadata = { title: "Account · Packetwise" };

export default async function AccountPage() {
  const student = (await getStudent())!;
  const others = await prisma.studentSession.count({
    where: { studentId: student.id, expiresAt: { gt: new Date() }, NOT: { tokenHash: await currentSessionHash() } },
  });

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">Account</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Your account</h1>
      <p className="mt-2 text-sm text-muted">
        Signed in as <span className="font-medium text-foreground break-all">{student.email}</span>
        {student.emailVerified ? " · email confirmed" : " · email not confirmed yet"}
      </p>
      <div className="mt-8 grid gap-5">
        <NameForm name={student.name} />
        <PasswordForm />
        <SessionsCard others={others} />
      </div>
    </div>
  );
}

export const instant = false;

import { prisma } from "@/lib/prisma";
import { currentSessionHash, getStudent } from "@/lib/student-auth";
import { EmailForm, NameForm, PasswordForm, SessionsCard, VerifyBanner } from "@/components/student/account-forms";

export const metadata = { title: "Account · PassPath" };

export default async function AccountPage() {
  const student = (await getStudent())!;
  const pending = await prisma.student.findUnique({ where: { id: student.id }, select: { pendingEmail: true } });
  const others = await prisma.studentSession.count({
    where: { studentId: student.id, expiresAt: { gt: new Date() }, NOT: { tokenHash: await currentSessionHash() } },
  });

  return (
    <div className="mx-auto max-w-5xl">
      <p className="kicker">Account</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Your account</h1>
      <p className="mt-2 text-sm text-muted">
        Signed in as <span className="font-medium text-foreground break-all">{student.email}</span>
        {student.emailVerified ? " · email confirmed" : " · email not confirmed yet"}
      </p>
      {!student.emailVerified && (
        <div className="mt-8">
          <VerifyBanner email={student.email} />
        </div>
      )}
      <div className="mt-8 grid items-start gap-5 lg:grid-cols-2">
        <NameForm name={student.name} />
        <EmailForm email={student.email} verified={student.emailVerified} pendingEmail={pending?.pendingEmail ?? null} />
        <PasswordForm />
        <SessionsCard others={others} />
      </div>
    </div>
  );
}

export const instant = false;

import Link from "next/link";
import { AuthCard } from "@/components/student/auth-card";
import { ResetPasswordForm } from "@/components/student/password-forms";
import { peekToken } from "@/lib/student-tokens";

export const metadata = { title: "Choose a new password · Packetwise", referrer: "no-referrer" };

type Props = { searchParams: Promise<{ token?: string }> };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const token = (await searchParams).token ?? "";
  const valid = await peekToken(token, "reset");
  if (!valid) {
    return (
      <AuthCard title="This link has expired" intro="Reset links work once and expire after an hour.">
        <Link href="/forgot-password" className="block w-full rounded-xl bg-primary px-5 py-3 text-center font-semibold text-primary-foreground">
          Send me a new link
        </Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Choose a new password" intro={`For ${valid.student.email}. You'll be signed out on every device.`}>
      <ResetPasswordForm token={token} />
    </AuthCard>
  );
}

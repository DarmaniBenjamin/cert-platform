export const instant = false;

import Link from "next/link";
import { AuthCard } from "@/components/student/auth-card";
import { VerifyEmailButton } from "@/components/student/password-forms";
import { peekToken } from "@/lib/student-tokens";

export const metadata = { title: "Confirm your email · Packetwise", referrer: "no-referrer" };

type Props = { searchParams: Promise<{ token?: string }> };

/** The link only opens this page; the email is confirmed when the student presses the button (email scanners open links too). */
export default async function VerifyEmailPage({ searchParams }: Props) {
  const token = (await searchParams).token ?? "";
  const valid = await peekToken(token, "verify");
  if (!valid) {
    return (
      <AuthCard title="This link has expired" intro="Confirmation links work once and expire after 2 days. Log in to send a new one from your dashboard.">
        <Link href="/dashboard" className="block w-full rounded-xl bg-primary px-5 py-3 text-center font-semibold text-primary-foreground">
          Go to my dashboard
        </Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Confirm your email" intro={`Press the button to confirm ${valid.student.email}.`}>
      <VerifyEmailButton token={token} />
    </AuthCard>
  );
}

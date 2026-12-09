export const instant = false;

import Link from "next/link";
import { AuthCard } from "@/components/student/auth-card";
import { AcceptInviteForm } from "@/components/student/password-forms";
import { peekToken } from "@/lib/student-tokens";

export const metadata = { title: "Set your password · PassPath", referrer: "no-referrer", robots: { index: false } };

type Props = { searchParams: Promise<{ token?: string }> };

/** The page an invite email links to: choose a password, which also confirms the email address. */
export default async function AcceptInvitePage({ searchParams }: Props) {
  const token = (await searchParams).token ?? "";
  const valid = await peekToken(token, "invite");
  if (!valid) {
    return (
      <AuthCard title="This invite link has expired" intro="Invite links work once and expire after 7 days. Ask the person who invited you for a new one, or set a password with “Forgot password”.">
        <Link href="/forgot-password" className="block w-full rounded-xl bg-primary px-5 py-3 text-center font-semibold text-primary-foreground">
          Set a password by email
        </Link>
      </AuthCard>
    );
  }
  const firstName = valid.student.name.trim().split(/\s+/)[0] || valid.student.name;
  return (
    <AuthCard title={`Welcome, ${firstName}`} intro={`Choose a password for ${valid.student.email}. Setting it confirms your email address and signs you in.`}>
      <AcceptInviteForm token={token} />
    </AuthCard>
  );
}

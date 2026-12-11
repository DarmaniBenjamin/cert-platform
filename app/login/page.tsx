export const instant = false;

import { AuthCard } from "@/components/student/auth-card";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/student/auth-form";
import { getStudent } from "@/lib/student-auth";
import { captchaFor } from "@/lib/recaptcha";
import { safeNext } from "@/lib/safe-next";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  // ?next=/courses/... brings the student back to what they were opening (e.g. the free course).
  const next = safeNext((await searchParams).next);
  if (await getStudent()) redirect(next ?? "/dashboard");
  return (
    <AuthCard title="Welcome back" intro="Pick up where you left off.">
      <AuthForm mode="login" captcha={await captchaFor("login")} next={next} />
    </AuthCard>
  );
}

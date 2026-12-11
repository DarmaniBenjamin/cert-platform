export const instant = false;

import { AuthCard } from "@/components/student/auth-card";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/student/auth-form";
import { getStudent } from "@/lib/student-auth";
import { captchaFor } from "@/lib/recaptcha";
import { safeNext } from "@/lib/safe-next";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  // ?next=/courses/... brings the student back to what they were opening (e.g. the free course).
  const next = safeNext((await searchParams).next);
  if (await getStudent()) redirect(next ?? "/dashboard");
  return (
    <AuthCard title="Create your account" intro={`It takes about a minute${next?.startsWith("/courses/") ? ", and then you go straight back to your course" : ""}.`}>
      <AuthForm mode="register" captcha={await captchaFor("register")} next={next} />
    </AuthCard>
  );
}

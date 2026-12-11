export const instant = false;

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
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
    <main className="grid min-h-screen place-items-center bg-background px-5 py-12 text-foreground">
      <section className="w-full max-w-md rounded-3xl border border-border bg-surface p-8">
        <Link href="/" aria-label="PassPath home" className="inline-flex text-xl font-bold tracking-tight"><Logo /></Link>
        <h1 className="mt-8 text-3xl font-semibold">Welcome back</h1>
        <p className="mt-2 mb-8 text-sm text-muted">Pick up where you left off.</p>
        <AuthForm mode="login" captcha={await captchaFor("login")} next={next} />
      </section>
    </main>
  );
}

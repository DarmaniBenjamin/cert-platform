export const instant = false;

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/student/auth-form";
import { getStudent } from "@/lib/student-auth";
import { captchaFor } from "@/lib/recaptcha";

export default async function RegisterPage() {
  if (await getStudent()) redirect("/dashboard");
  return (
    <main className="grid min-h-screen place-items-center bg-background px-5 py-12 text-foreground">
      <section className="w-full max-w-md rounded-3xl border border-border bg-surface p-8">
        <Link href="/" aria-label="PassPath home" className="inline-flex text-xl font-bold tracking-tight"><Logo /></Link>
        <h1 className="mt-8 text-3xl font-semibold">Create your account</h1>
        <p className="mt-2 mb-8 text-sm text-muted">It takes about a minute.</p>
        <AuthForm mode="register" captcha={await captchaFor("register")} />
      </section>
    </main>
  );
}

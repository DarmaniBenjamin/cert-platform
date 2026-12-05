export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/student/auth-form";
import { getStudent } from "@/lib/student-auth";

export default async function LoginPage() {
  if (await getStudent()) redirect("/dashboard");
  return (
    <main className="grid min-h-screen place-items-center bg-background px-5 py-12 text-foreground">
      <section className="w-full max-w-md rounded-3xl border border-border bg-surface p-8">
        <Link href="/" className="text-xl font-bold"><span className="text-emerald-500">CERT</span>PATH</Link>
        <h1 className="mt-8 text-3xl font-semibold">Welcome back</h1>
        <p className="mt-2 mb-8 text-sm text-muted">Log in to continue your certification journey.</p>
        <AuthForm mode="login" />
      </section>
    </main>
  );
}

import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin-auth";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { captchaFor } from "@/lib/recaptcha";

export const metadata = { title: "Admin sign in · PassPath", robots: { index: false } };

type Props = { searchParams: Promise<{ next?: string }> };

/** Only send people back to admin pages after signing in. */
function safeNext(value: string | undefined) {
  return value && value.startsWith("/admin") && !value.startsWith("//") ? value : "/admin";
}

async function LoginContent({ searchParams }: Props) {
  const { next } = await searchParams;
  const target = safeNext(next);
  if (await getAdmin()) redirect(target);
  return <AdminLoginForm next={target} captcha={await captchaFor("admin")} />;
}

export default function AdminLoginPage(props: Props) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 shadow-sm">
        <Link href="/" aria-label="PassPath home" className="inline-flex text-2xl font-black tracking-tight">
          <Logo />
        </Link>
        <p className="mt-6 kicker">Admin</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">Sign in to manage PassPath</h1>
        <p className="mt-2 text-sm text-muted">Staff accounts only. Students sign in from the main site.</p>
        <Suspense fallback={<p className="mt-8 text-sm text-muted">Loading…</p>}>
          <LoginContent {...props} />
        </Suspense>
      </div>
    </main>
  );
}

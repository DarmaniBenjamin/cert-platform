"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Recaptcha } from "@/components/ui/recaptcha";

/**
 * captcha: the reCAPTCHA site key when this form shows the "I'm not a robot" box.
 * next: where to go once signed in (already checked to be a path on this site); the dashboard otherwise.
 */
export function AuthForm({ mode, captcha = null, next = null }: { mode: "login" | "register"; captcha?: string | null; next?: string | null }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [resetCaptcha, setResetCaptcha] = useState(0);
  const register = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (captcha && !token) {
      setError("Tick the “I'm not a robot” box first.");
      return;
    }
    setBusy(true);

    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") || ""),
      email: String(form.get("email") || ""),
      password: String(form.get("password") || ""),
      captcha: token,
    };

    try {
      const response = await fetch(`/api/student/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      router.replace(next ?? "/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to continue.");
      if (captcha) setResetCaptcha((count) => count + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {register && (
        <label className="block text-sm">
          Full name
          <input name="name" required minLength={2} maxLength={80} autoComplete="name"
            className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3" />
        </label>
      )}
      <label className="block text-sm">
        Email address
        <input name="email" type="email" required autoComplete="email"
          className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3" />
      </label>
      <label className="block text-sm">
        Password
        <input name="password" type="password" required minLength={register ? 10 : 1} maxLength={128}
          autoComplete={register ? "new-password" : "current-password"}
          className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3" />
        {register && <span className="mt-1 block text-xs text-muted">Use at least 10 characters.</span>}
      </label>
      {!register && (
        <p className="-mt-2 text-right text-sm">
          <Link className="text-emerald-500 underline" href="/forgot-password">Forgot your password?</Link>
        </p>
      )}
      {captcha && <Recaptcha siteKey={captcha} onChange={setToken} resetKey={resetCaptcha} />}
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50">
        {busy ? "Please wait…" : register ? "Create account" : "Log in"}
      </button>
      {register && (
        <p className="text-center text-xs leading-5 text-muted">
          By creating an account you agree to the{" "}
          <Link className="underline underline-offset-2 hover:text-emerald-500" href="/terms">Terms of Service</Link> and{" "}
          <Link className="underline underline-offset-2 hover:text-emerald-500" href="/privacy">Privacy Policy</Link>.
        </p>
      )}
      <p className="text-center text-sm text-muted">
        {register ? "Already registered? " : "New to PassPath? "}
        <Link className="text-emerald-500 underline" href={`${register ? "/login" : "/register"}${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
          {register ? "Log in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}

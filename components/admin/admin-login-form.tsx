"use client";

import { useState, type FormEvent } from "react";
import { Recaptcha } from "@/components/ui/recaptcha";

export function AdminLoginForm({ next, captcha = null }: { next: string; captcha?: string | null }) {
  const [token, setToken] = useState("");
  const [resetCaptcha, setResetCaptcha] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (captcha && !token) {
      setError("Tick the “I'm not a robot” box first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin-auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, captcha: token }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to sign in.");
      window.location.assign(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
      setBusy(false);
      if (captcha) setResetCaptcha((count) => count + 1);
    }
  }

  const input = "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition focus:border-emerald-500";

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      <label className="block text-sm font-medium">
        Email
        <input type="email" required autoComplete="username" className={input} value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input type="password" required autoComplete="current-password" className={input} value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
      {captcha && <Recaptcha siteKey={captcha} onChange={setToken} resetKey={resetCaptcha} />}
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

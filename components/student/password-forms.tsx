"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormStatus, buttonClass, inputClass, useJsonForm } from "@/components/student/form-kit";
import { Recaptcha } from "@/components/ui/recaptcha";

export function ForgotPasswordForm({ captcha = null }: { captcha?: string | null }) {
  const [sent, setSent] = useState(false);
  const [token, setToken] = useState("");
  const [resetCaptcha, setResetCaptcha] = useState(0);
  const { busy, error, message, submit, setError } = useJsonForm("/api/student/password/forgot", "POST", () => setSent(true), () => setResetCaptcha((n) => n + 1));
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        if (captcha && !token) {
          event.preventDefault();
          setError("Tick the “I'm not a robot” box first.");
          return;
        }
        submit(event, { email: String(new FormData(event.currentTarget).get("email") || ""), captcha: token });
      }}
    >
      <label className="block text-sm">
        Email address
        <input name="email" type="email" required autoComplete="email" maxLength={200} className={inputClass} />
      </label>
      {captcha && !sent && <Recaptcha siteKey={captcha} onChange={setToken} resetKey={resetCaptcha} />}
      <FormStatus error={error} message={message} />
      <button disabled={busy || sent} className={buttonClass}>{busy ? "Sending…" : sent ? "Link sent" : "Email me a reset link"}</button>
      <p className="text-center text-sm text-muted">
        Remembered it? <Link className="text-emerald-500 underline" href="/login">Log in</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const [mismatch, setMismatch] = useState("");
  const { busy, error, message, submit } = useJsonForm("/api/student/password/reset", "POST", () => setDone(true));

  if (done) {
    return (
      <div className="space-y-5">
        <FormStatus error="" message={message} />
        <Link href="/login" className={`${buttonClass} block text-center`}>Log in</Link>
      </div>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        const form = new FormData(event.currentTarget);
        const password = String(form.get("password") || "");
        if (password !== String(form.get("confirm") || "")) {
          event.preventDefault();
          setMismatch("The two passwords don't match.");
          return;
        }
        setMismatch("");
        submit(event, { token, password });
      }}
    >
      <label className="block text-sm">
        New password
        <input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className={inputClass} />
        <span className="mt-1 block text-xs text-muted">Use at least 10 characters.</span>
      </label>
      <label className="block text-sm">
        Type it again
        <input name="confirm" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className={inputClass} />
      </label>
      <FormStatus error={mismatch || error} message="" />
      <button disabled={busy} className={buttonClass}>{busy ? "Saving…" : "Set new password"}</button>
    </form>
  );
}

/** Accepting an invite: choose a password; the account is confirmed and signed in, then off to the dashboard. */
export function AcceptInviteForm({ token }: { token: string }) {
  const router = useRouter();
  const [mismatch, setMismatch] = useState("");
  // Signed in now (the server set the session cookie): open the dashboard.
  const { busy, error, message, submit } = useJsonForm("/api/student/invite/accept", "POST", () => {
    router.replace("/dashboard");
    router.refresh();
  });

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        const form = new FormData(event.currentTarget);
        const password = String(form.get("password") || "");
        if (password !== String(form.get("confirm") || "")) {
          event.preventDefault();
          setMismatch("The two passwords don't match.");
          return;
        }
        setMismatch("");
        submit(event, { token, password });
      }}
    >
      <label className="block text-sm">
        Password
        <input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className={inputClass} />
        <span className="mt-1 block text-xs text-muted">Use at least 10 characters.</span>
      </label>
      <label className="block text-sm">
        Type it again
        <input name="confirm" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className={inputClass} />
      </label>
      <FormStatus error={mismatch || error} message={message} />
      <button disabled={busy || !!message} className={buttonClass}>{busy ? "Saving…" : message ? "Opening your dashboard…" : "Set password and continue"}</button>
    </form>
  );
}

export function VerifyEmailButton({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const { busy, error, message, submit } = useJsonForm("/api/student/email/verify", "POST", () => setDone(true));
  return (
    <form className="space-y-5" onSubmit={(event) => submit(event, { token })}>
      <FormStatus error={error} message={message} />
      {done ? (
        <Link href="/dashboard" className={`${buttonClass} block text-center`}>Go to my dashboard</Link>
      ) : (
        <button disabled={busy} className={buttonClass}>{busy ? "Confirming…" : "Confirm my email"}</button>
      )}
    </form>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormStatus, inputClass, useJsonForm } from "@/components/student/form-kit";

const saveClass = "rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const cardClass = "rounded-3xl border border-border bg-surface p-5 sm:p-7";

export function NameForm({ name }: { name: string }) {
  const router = useRouter();
  const { busy, error, message, submit } = useJsonForm("/api/student/account", "PATCH", () => router.refresh());
  return (
    <form className={cardClass} onSubmit={(event) => submit(event, { name: String(new FormData(event.currentTarget).get("name") || "") })}>
      <h2 className="text-lg font-semibold">Your name</h2>
      <p className="mt-1 text-sm text-muted">Shown on your dashboard.</p>
      <label className="mt-5 block text-sm">
        Full name
        <input name="name" defaultValue={name} required minLength={2} maxLength={80} autoComplete="name" className={inputClass} />
      </label>
      <div className="mt-5 space-y-4">
        <FormStatus error={error} message={message} />
        <button disabled={busy} className={saveClass}>{busy ? "Saving…" : "Save name"}</button>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [mismatch, setMismatch] = useState("");
  const { busy, error, message, submit } = useJsonForm("/api/student/account/password", "POST", (_data, form) => form.reset());
  return (
    <form
      className={cardClass}
      onSubmit={(event) => {
        const form = new FormData(event.currentTarget);
        const next = String(form.get("next") || "");
        if (next !== String(form.get("confirm") || "")) {
          event.preventDefault();
          setMismatch("The two new passwords don't match.");
          return;
        }
        setMismatch("");
        submit(event, { current: String(form.get("current") || ""), next });
      }}
    >
      <h2 className="text-lg font-semibold">Change password</h2>
      <p className="mt-1 text-sm text-muted">Your other devices will be signed out.</p>
      <div className="mt-5 grid gap-4">
        <label className="block text-sm">
          Current password
          <input name="current" type="password" required autoComplete="current-password" maxLength={200} className={inputClass} />
        </label>
        <label className="block text-sm">
          New password
          <input name="next" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className={inputClass} />
          <span className="mt-1 block text-xs text-muted">Use at least 10 characters.</span>
        </label>
        <label className="block text-sm">
          New password again
          <input name="confirm" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className={inputClass} />
        </label>
      </div>
      <div className="mt-5 space-y-4">
        <FormStatus error={mismatch || error} message={message} />
        <button disabled={busy} className={saveClass}>{busy ? "Saving…" : "Change password"}</button>
      </div>
    </form>
  );
}

export function SessionsCard({ others }: { others: number }) {
  const router = useRouter();
  const { busy, error, message, submit } = useJsonForm("/api/student/account/sessions", "DELETE", () => router.refresh());
  return (
    <form className={cardClass} onSubmit={(event) => submit(event, {})}>
      <h2 className="text-lg font-semibold">Signed-in devices</h2>
      <p className="mt-1 text-sm text-muted">
        {others === 0
          ? "You're only signed in on this device."
          : `You're also signed in on ${others} other device${others === 1 ? "" : "s"} or browser${others === 1 ? "" : "s"}.`}
      </p>
      <div className="mt-5 space-y-4">
        <FormStatus error={error} message={message} />
        <button disabled={busy || others === 0} className="rounded-xl border border-border px-5 py-3 text-sm font-semibold transition hover:border-red-400/50 hover:text-red-500 disabled:opacity-50">
          {busy ? "Signing out…" : "Sign out other devices"}
        </button>
      </div>
    </form>
  );
}

export function VerifyBanner({ email }: { email: string }) {
  const { busy, error, message, submit } = useJsonForm("/api/student/email/resend");
  return (
    <form
      onSubmit={(event) => submit(event, {})}
      className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="min-w-0">
        {message || error || (
          <>
            Please confirm your email address. We sent a link to <span className="font-semibold break-all">{email}</span>.
          </>
        )}
      </p>
      {!message && (
        <button disabled={busy} className="shrink-0 self-start rounded-full border border-amber-500/50 px-4 py-2 text-xs font-semibold disabled:opacity-50 sm:self-auto">
          {busy ? "Sending…" : "Send a new link"}
        </button>
      )}
    </form>
  );
}

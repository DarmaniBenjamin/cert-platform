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

/**
 * Change the sign-in email: the new address must be confirmed with a code sent
 * to it, so a typo can't lock the student out.
 */
export function EmailForm({ email, verified, pendingEmail }: { email: string; verified: boolean; pendingEmail: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(!!pendingEmail);
  const [pending, setPending] = useState(pendingEmail);
  const request = useJsonForm("/api/student/email/change", "POST", (data) => setPending((data as { pendingEmail?: string }).pendingEmail ?? null));
  const confirm = useJsonForm("/api/student/email/change", "POST", () => {
    setPending(null);
    setOpen(false);
    router.refresh();
  });
  const [cancelling, setCancelling] = useState(false);
  const [cancelNote, setCancelNote] = useState("");
  async function cancelChange() {
    setCancelling(true);
    const response = await fetch("/api/student/email/change", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    }).catch(() => null);
    setCancelling(false);
    if (response?.ok) {
      setPending(null);
      setOpen(false);
      setCancelNote("Email change cancelled. Your address stays the same.");
    }
  }
  const note = confirm.message || cancelNote;

  return (
    <section className={cardClass}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Email address</h2>
          <p className="mt-1 break-all text-sm">
            {email}{" "}
            <span className={verified ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>· {verified ? "confirmed" : "not confirmed"}</span>
          </p>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="rounded-xl border border-border px-4 py-2 text-sm font-medium transition hover:border-emerald-500/50">
            Change email
          </button>
        )}
      </div>
      {!open && note && <div className="mt-4"><FormStatus error="" message={note} /></div>}

      {open && !pending && (
        <form
          className="mt-5 grid gap-4"
          onSubmit={(event) => {
            const form = new FormData(event.currentTarget);
            request.submit(event, { action: "request", email: String(form.get("email") || ""), password: String(form.get("password") || "") });
          }}
        >
          <label className="block text-sm">
            New email address
            <input name="email" type="email" required maxLength={200} autoComplete="email" className={inputClass} />
          </label>
          <label className="block text-sm">
            Current password
            <input name="password" type="password" required maxLength={200} autoComplete="current-password" className={inputClass} />
            <span className="mt-1 block text-xs text-muted">We&apos;ll send a code to the new address. Your email only changes once you enter it.</span>
          </label>
          <FormStatus error={request.error} message="" />
          <div className="flex flex-wrap gap-3">
            <button disabled={request.busy} className={saveClass}>{request.busy ? "Sending code…" : "Send code"}</button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-border px-5 py-3 text-sm">Cancel</button>
          </div>
        </form>
      )}

      {open && pending && (
        <form
          className="mt-5 grid gap-4"
          onSubmit={(event) => confirm.submit(event, { action: "confirm", code: String(new FormData(event.currentTarget).get("code") || "") })}
        >
          <p className="text-sm text-muted">
            {request.message || <>We sent a 6-digit code to <span className="font-medium text-foreground">{pending}</span>. Enter it to finish.</>}
          </p>
          <label className="block text-sm">
            Code from the email
            <input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={7} placeholder="123456" className={`${inputClass} block max-w-[12rem] font-mono tracking-[0.3em]`} />
          </label>
          <FormStatus error={confirm.error} message="" />
          <div className="flex flex-wrap gap-3">
            <button disabled={confirm.busy} className={saveClass}>{confirm.busy ? "Checking…" : "Confirm new email"}</button>
            <button type="button" disabled={cancelling} onClick={cancelChange} className="rounded-xl border border-border px-5 py-3 text-sm">
              Cancel change
            </button>
          </div>
          <p className="text-xs text-muted">No email? Check spam, or cancel and start again to get a new code.</p>
        </form>
      )}
    </section>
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
  const router = useRouter();
  const [code, setCode] = useState("");
  const confirm = useJsonForm("/api/student/email/code", "POST", () => router.refresh());
  const resend = useJsonForm("/api/student/email/resend");
  // Show the answer to whichever button was pressed last.
  const [last, setLast] = useState<"confirm" | "resend">("confirm");
  const shown = last === "confirm" ? confirm : resend;
  const status = shown.error || shown.message;
  const failed = !!shown.error;
  return (
    <div id="confirm-email" className="scroll-mt-24 border-l-2 border-amber-500 py-1 pl-4 text-sm">
      <p className="font-medium">Confirm your email</p>
      <p className="mt-1 min-w-0 text-[0.8125rem] leading-6 text-muted">
        We sent a 6-digit code to <span className="break-all text-foreground">{email}</span> so password resets and receipts reach you.
      </p>
      <form
        onSubmit={(event) => {
          setLast("confirm");
          confirm.submit(event, { code });
        }}
        className="mt-3 flex items-center gap-2"
      >
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          required
          placeholder="123456"
          aria-label="6-digit code"
          className="w-36 min-w-0 rounded-md border border-border bg-background px-3 py-2 text-center font-mono text-base tracking-[0.3em]"
        />
        <button
          disabled={confirm.busy || code.length !== 6}
          className="rounded-md border border-foreground/70 px-4 py-2 text-sm font-medium transition hover:border-emerald-500 hover:bg-emerald-500 hover:text-white disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-inherit"
        >
          {confirm.busy ? "Checking…" : "Confirm"}
        </button>
      </form>
      <form
        onSubmit={(event) => {
          setLast("resend");
          resend.submit(event, {});
        }} className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="text-muted">Nothing yet? Check spam, or</span>
        <button disabled={resend.busy} className="text-link disabled:opacity-50">
          {resend.busy ? "sending…" : "send a new code"}
        </button>
      </form>
      {status && (
        <p role={failed ? "alert" : "status"} className={`mt-3 text-xs font-medium ${failed ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
          {status}
        </p>
      )}
    </div>
  );
}

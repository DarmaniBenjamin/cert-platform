"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const input = "mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm";

/**
 * Invite a tester by email. They get the site's address and a link to choose a password;
 * setting it confirms their email and signs them in. Free access is on by default so
 * testers can open everything even when billing is on.
 */
export function InviteTester() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [freeAccess, setFreeAccess] = useState(true);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/students/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") || ""),
          email: String(data.get("email") || ""),
          freeAccess,
          until: freeAccess ? String(data.get("until") || "") : "",
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Something went wrong.");
      setMessage(result.message);
      form.reset();
      setFreeAccess(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      // A new account may have been created even when the email failed.
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10 rounded-2xl border border-border bg-surface">
      <div className="border-b border-border px-6 py-5">
        <h2 className="font-semibold">Invite a tester</h2>
        <p className="mt-1 text-xs text-muted">
          They get an email with the site&apos;s address and a link to set a password. Setting it confirms their email and signs them in. The link works
          for 7 days; invite the same email again to send a new one.
        </p>
      </div>
      <form onSubmit={submit} className="grid gap-4 px-6 py-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <label className="text-sm">
          Name
          <input name="name" required minLength={2} maxLength={80} autoComplete="off" className={input} />
        </label>
        <label className="text-sm">
          Email
          <input name="email" type="email" required maxLength={200} autoComplete="off" className={input} />
        </label>
        <button
          disabled={busy}
          className="rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50 sm:col-span-2 lg:col-span-1"
        >
          {busy ? "Sending…" : "Send invite"}
        </button>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm sm:col-span-2 lg:col-span-3">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={freeAccess} onChange={(event) => setFreeAccess(event.target.checked)} className="h-4 w-4 accent-emerald-500" />
            Give free access to every lesson and lab
          </label>
          {freeAccess && (
            <label className="flex items-center gap-2 text-muted">
              until
              <input name="until" type="date" className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground" />
              <span className="text-xs">(empty: no end)</span>
            </label>
          )}
        </div>
        {(error || message) && (
          <p role={error ? "alert" : "status"} className={`text-sm sm:col-span-2 lg:col-span-3 ${error ? "text-red-500" : "text-emerald-600 dark:text-emerald-400"}`}>
            {error || message}
          </p>
        )}
      </form>
    </section>
  );
}

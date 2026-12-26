"use client";

import { useState, type FormEvent } from "react";

const input = "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-base outline-none transition focus:border-emerald-500 sm:text-sm";

/** Admin → Settings: get an email whenever a student signs up. */
export function SignupAlerts({ initial, adminEmail, mailOn }: { initial: string; adminEmail: string; mailOn: boolean }) {
  const [to, setTo] = useState(initial || adminEmail);
  const [saved, setSaved] = useState(initial);
  const [state, setState] = useState({ busy: false, error: "", message: "" });

  async function save(value: string) {
    setState({ busy: true, error: "", message: "" });
    try {
      const response = await fetch("/api/admin/settings/signup-alerts", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to: value }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      setSaved(value.trim());
      setState({ busy: false, error: "", message: data.message });
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : "Something went wrong.", message: "" });
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save(to);
  }

  return (
    <section className="mt-10 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Sign-up alerts</h2>
          <p className="mt-1 text-sm text-muted">Get an email with the student&apos;s name and email address whenever someone signs up.</p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${saved ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400"}`}>
          {saved ? "Alerts are on" : "Alerts are off"}
        </span>
      </div>
      {!mailOn && <p className="mt-4 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">Set up Email above first: the alerts are sent through it.</p>}
      <form onSubmit={submit} className="mt-5 space-y-4">
        <label className="block text-sm font-semibold">
          Send alerts to
          <input type="email" value={to} onChange={(event) => setTo(event.target.value)} placeholder="you@example.com" className={input} />
        </label>
        {state.error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{state.error}</p>}
        {state.message && <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{state.message}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={state.busy || !to.trim()} className="rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">
            {saved ? "Save" : "Turn on alerts"}
          </button>
          {saved && (
            <button type="button" disabled={state.busy} onClick={() => void save("")} className="text-sm font-semibold text-muted hover:text-foreground">
              Turn off
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

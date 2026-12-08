"use client";

import { useState, type FormEvent } from "react";

export const inputClass = "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-base sm:text-sm";
export const buttonClass = "w-full rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50";

type Result = { message?: string; error?: string };

/**
 * Submit a form as JSON and show the server's message. `onDone` runs after a
 * successful answer (for example to redirect).
 */
export function useJsonForm(url: string, method = "POST", onDone?: (data: Result, form: HTMLFormElement) => void, onFail?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>, payload: Record<string, unknown>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data: Result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      setMessage(data.message ?? "");
      onDone?.(data, form);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      onFail?.();
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, message, submit, setError };
}

export function FormStatus({ error, message }: { error: string; message: string }) {
  if (error) return <p role="alert" className="text-sm text-red-500">{error}</p>;
  if (message) return <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{message}</p>;
  return null;
}

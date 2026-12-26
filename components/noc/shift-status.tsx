"use client";

import { useSyncExternalStore } from "react";

/*
 * Whether a student has finished a NOC shift, for the shift list. Progress lives in the
 * browser (localStorage), so this reads it after the page has loaded. A finished shift is
 * kept under its own key when it ends, so it stays "completed" after starting it again;
 * shifts finished before that record existed are still found from their saved progress.
 */
export type ShiftDone = { at: number; score: number; of: number };
export const doneKey = (id: string) => `passpath-noc-done:${id}`;

type Status = { kind: "done"; score?: number; of?: number } | { kind: "started" } | null;

function read(id: string): string {
  try {
    const done = localStorage.getItem(doneKey(id));
    if (done) return `done:${done}`;
    const saved = localStorage.getItem(`passpath-noc:${id}`);
    if (!saved) return "";
    return (JSON.parse(saved) as { state?: { ended?: boolean } }).state?.ended ? "done:{}" : "started";
  } catch {
    return "";
  }
}

function parse(raw: string): Status {
  if (raw === "started") return { kind: "started" };
  if (!raw.startsWith("done:")) return null;
  try {
    const done = JSON.parse(raw.slice(5)) as Partial<ShiftDone>;
    return { kind: "done", score: done.score, of: done.of };
  } catch {
    return { kind: "done" };
  }
}

const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
};

/** "✓ Completed · 7/8" or "In progress" next to a shift, or nothing if it hasn't been opened. */
export function ShiftStatus({ id }: { id: string }) {
  const status = parse(useSyncExternalStore(subscribe, () => read(id), () => ""));
  if (!status) return null;
  if (status.kind === "started")
    return <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[0.625rem] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">In progress</span>;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[0.625rem] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
      <span aria-hidden>✓</span> Completed{status.of ? ` · ${status.score}/${status.of}` : ""}
    </span>
  );
}

import Link from "next/link";
import { lockText, type LockState } from "@/lib/billing/lock";

/** Shown in place of a lesson, lab or exam the visitor can't open. */
export function LockedPanel({ lock, title, compact = false }: { lock: LockState; title?: string; compact?: boolean }) {
  const copy = lockText(lock);
  return (
    <div className={`rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-surface to-surface text-center ${compact ? "p-6" : "px-6 py-12 sm:px-10"}`}>
      <span aria-hidden className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-xl">🔒</span>
      {title && <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-muted">{title}</p>}
      <h2 className="mt-3 text-xl font-semibold tracking-tight sm:text-2xl">{copy.title}</h2>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-muted">{copy.text}</p>
      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href={copy.href} className="w-full max-w-xs rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:w-auto">
          {copy.cta}
        </Link>
        {copy.second && (
          <Link href={copy.second.href} className="w-full max-w-xs rounded-full border border-border px-6 py-3 text-sm font-medium transition hover:border-emerald-500/40 sm:w-auto">
            {copy.second.label}
          </Link>
        )}
      </div>
    </div>
  );
}

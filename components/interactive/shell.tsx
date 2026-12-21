import type { ReactNode } from "react";

export const MONO = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

/** The frame every interactive lesson tool sits in. */
export function ToolCard({ label, title, intro, children, actions }: { label: string; title: string; intro?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-violet-500/30 bg-violet-500/[0.04] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-600 dark:text-violet-400">{label}</p>
          <p className="mt-1 font-semibold">{title}</p>
          {intro && <p className="mt-1 text-sm leading-6 text-muted">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

export function SmallButton({ children, onClick, active = false, disabled = false }: { children: ReactNode; onClick: () => void; active?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "border-violet-500 bg-violet-600 text-white" : "border-border bg-background hover:border-violet-500/60"
      }`}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({ children, onClick, disabled = false, type = "button" }: { children: ReactNode; onClick?: () => void; disabled?: boolean; type?: "button" | "submit" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="rounded-full bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** A tip line: the shortcuts that make subnetting fast. */
export function Tip({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs leading-5 text-foreground/85">
      <span className="font-semibold text-amber-700 dark:text-amber-300">Speed tip: </span>
      {children}
    </p>
  );
}

export function Feedback({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <div className={`rounded-xl border p-3 text-sm leading-6 ${ok ? "border-emerald-500/40 bg-emerald-500/10" : "border-red-400/40 bg-red-500/5"}`}>{children}</div>
  );
}

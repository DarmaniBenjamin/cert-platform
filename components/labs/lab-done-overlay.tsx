"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

const primary =
  "inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 px-6 py-3.5 text-sm font-semibold text-[#04130d] shadow-lg shadow-emerald-500/20 transition hover:opacity-90 sm:w-auto";
const secondary =
  "inline-flex w-full items-center justify-center rounded-md border border-border bg-surface px-6 py-3.5 text-sm font-medium transition hover:border-emerald-500/40 sm:w-auto";

/**
 * Full-screen "lab complete" card shown when a lab's flag is accepted, the same look as
 * the card at the end of a lesson or module: go on to the next lab, back to all labs,
 * or stay and keep exploring this one.
 */
export function LabDoneOverlay({
  title,
  next,
  onStay,
}: {
  title: string;
  next: { id: string; title: string; topic: string } | null;
  onStay: () => void;
}) {
  const first = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onStay();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onStay]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lab-done-title"
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-x-hidden bg-black/60 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-md sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onStay();
      }}
    >
      <div className="completion-card relative max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-emerald-500/30 bg-background px-6 pb-8 pt-10 text-center shadow-2xl sm:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-emerald-500/15 to-transparent" />
        <span
          aria-hidden
          className="completion-badge relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-4xl text-white shadow-xl shadow-emerald-500/30"
        >
          ✓
        </span>
        <p className="relative mt-6 text-[0.6875rem] font-semibold tracking-[0.22em] text-emerald-600 dark:text-emerald-400">LAB COMPLETE</p>
        <h2 id="lab-done-title" className="relative mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          Nice work!
        </h2>
        <p className="relative mt-3 text-sm leading-7 text-muted">
          You finished &ldquo;{title}&rdquo;. Your flag was accepted and the lab is marked as complete.
        </p>

        {next && (
          <div className="relative mt-6 rounded-2xl border border-border bg-surface p-4 text-left">
            <p className="text-[0.625rem] font-semibold tracking-[0.18em] text-muted">UP NEXT · {next.topic.toUpperCase()}</p>
            <p className="mt-1.5 text-sm font-semibold leading-6">{next.title}</p>
          </div>
        )}

        <div className="relative mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          {next ? (
            <>
              <Link ref={first} href={`/labs/${next.id}`} className={primary}>
                Next lab →
              </Link>
              <Link href="/dashboard/labs" className={secondary}>
                All labs
              </Link>
            </>
          ) : (
            <Link ref={first} href="/dashboard/labs" className={primary}>
              Back to all labs
            </Link>
          )}
        </div>

        <button type="button" onClick={onStay} className="relative mt-5 text-xs font-medium text-muted underline-offset-4 hover:text-foreground hover:underline">
          Stay and explore this lab
        </button>
      </div>
    </div>
  );
}

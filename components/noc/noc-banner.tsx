"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { NocBadge } from "./noc-icon";

/*
 * A slim banner at the very top of the student pages pointing to the NOC shift simulator.
 * Closing it hides it for a week in this browser, and it comes back for everyone when a new
 * shift is released (bump RELEASE). It isn't shown on the NOC pages themselves, and it shows
 * after the page has loaded (so the server-rendered page never disagrees with the browser).
 */
const KEY = "passpath-noc-banner";
/** The newest shift: a student who closed the banner for an older one sees it again. */
const RELEASE = "week1-wed";
const HIDE_FOR = 7 * 24 * 60 * 60 * 1000;
const listeners = new Set<() => void>();

function dismissed() {
  try {
    const [state, release, at] = (localStorage.getItem(KEY) ?? "").split(":");
    return state === "closed" && release === RELEASE && Date.now() - Number(at) < HIDE_FOR;
  } catch {
    return false;
  }
}

function close() {
  try {
    localStorage.setItem(KEY, `closed:${RELEASE}:${Date.now()}`);
  } catch {
    // Storage unavailable: it just closes for this page.
  }
  listeners.forEach((listener) => listener());
}

export function NocBanner() {
  const pathname = usePathname();
  const hidden = useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    dismissed,
    () => true
  );
  if (hidden || pathname.startsWith("/noc")) return null;
  return (
    <div className="noc-banner relative overflow-hidden border-b border-violet-500/30 bg-[linear-gradient(90deg,rgba(124,58,237,.16),rgba(192,38,211,.10),rgba(14,165,233,.14))]">
      <style>{`
@keyframes noc-sweep{0%{transform:translateX(-120%) skewX(-20deg)}55%,100%{transform:translateX(420%) skewX(-20deg)}}
@keyframes noc-live{0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,.55)}70%{box-shadow:0 0 0 6px rgba(239,68,68,0)}}
@keyframes noc-nudge{0%,70%,100%{transform:translateX(0)}80%{transform:translateX(3px)}90%{transform:translateX(0)}}
@keyframes noc-shine{0%,60%{transform:translateX(-150%) skewX(-20deg)}85%,100%{transform:translateX(250%) skewX(-20deg)}}
.noc-sweep{animation:noc-sweep 7s ease-in-out infinite}
.noc-live{animation:noc-live 1.8s ease-out infinite}
.noc-nudge{animation:noc-nudge 2.6s ease-in-out infinite}
.noc-shine{animation:noc-shine 3.2s ease-in-out infinite}
.noc-cta:hover .noc-nudge{animation:none;transform:translateX(4px)}
@media (prefers-reduced-motion:reduce){.noc-sweep,.noc-live,.noc-nudge,.noc-shine{animation:none!important}.noc-sweep,.noc-shine{opacity:0}}
`}</style>
      {/* A soft band of light that sweeps across now and then. */}
      <span aria-hidden className="noc-sweep pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/10" />
      <div className="relative mx-auto flex max-w-[83.3333rem] items-center gap-3 px-4 py-2 pr-12 sm:gap-4 sm:px-8 sm:pr-14">
        <Link href="/noc/week1-mon" aria-label="Open the NOC shift simulator" className="shrink-0">
          <NocBadge size="sm" />
        </Link>
        <div className="min-w-0 flex-1 text-sm leading-5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
              <span className="noc-live h-1.5 w-1.5 rounded-full bg-red-500" />
              Live now
            </span>
            <span className="font-semibold">The NOC shift simulator</span>
          </p>
          <p className="text-xs text-muted max-sm:hidden">New: Wednesday’s shift. A whole store can’t pay, and the only one not bothered is the iguana on the card machine.</p>
        </div>
        <Link
          href="/noc/week1-mon"
          className="noc-cta relative shrink-0 overflow-hidden rounded-full bg-[linear-gradient(135deg,#7c3aed,#c026d3)] px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgba(124,58,237,.8)] transition hover:brightness-110"
        >
          <span aria-hidden className="noc-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
          <span className="relative inline-flex items-center gap-1.5">
            <span className="max-sm:hidden">Take your first shift</span>
            <span className="sm:hidden">Try it</span>
            <span className="noc-nudge inline-block">→</span>
          </span>
        </Link>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Close the NOC simulator banner"
        className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10 sm:right-4"
      >
        ✕
      </button>
    </div>
  );
}

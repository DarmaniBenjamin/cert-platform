"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { NocIcon } from "./noc-icon";

/*
 * A slim banner at the very top of the student pages pointing to the NOC shift simulator.
 * Students can close it; that's remembered in this browser. It isn't shown on the NOC pages
 * themselves, and it shows after the page has loaded (so the server-rendered page never
 * disagrees with what's stored in the browser).
 */
const KEY = "passpath-noc-banner";
const listeners = new Set<() => void>();

function dismissed() {
  try {
    return localStorage.getItem(KEY) === "closed";
  } catch {
    return false;
  }
}

function close() {
  try {
    localStorage.setItem(KEY, "closed");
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
    <div className="relative border-b border-violet-500/25 bg-gradient-to-r from-violet-600/15 via-violet-500/10 to-sky-500/10">
      <div className="mx-auto flex max-w-[83.3333rem] items-center gap-3 px-4 py-2 pr-12 sm:px-8 sm:pr-14">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white shadow-sm">
          <NocIcon className="h-5 w-5" />
        </span>
        <p className="min-w-0 flex-1 text-sm leading-5">
          <span className="font-semibold">New: the NOC shift simulator.</span>{" "}
          <span className="text-muted max-sm:hidden">Work a real night in a network operations centre, with Marcus guiding your first shift.</span>
        </p>
        <Link href="/noc/week1-mon" className="shrink-0 rounded-full bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500">
          Try it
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

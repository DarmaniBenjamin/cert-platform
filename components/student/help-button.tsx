"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Round help button in the bottom-right corner of student pages. It opens a
 * small panel to report a problem with the current page or ask a question.
 */
export function HelpButton() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [shownFor, setShownFor] = useState(pathname);
  const box = useRef<HTMLDivElement>(null);

  // Close after moving to another page.
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const onPointer = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const links = [
    { href: `/contact?type=problem&from=${encodeURIComponent(pathname)}`, title: "Report a problem", text: "Something broken or wrong on this page" },
    { href: "/contact?type=question", title: "Ask a question", text: "About a course, lab or exam" },
    { href: "/contact?type=billing", title: "Billing or account", text: "Your plan, a charge or signing in" },
  ];

  return (
    <div
      ref={box}
      data-tour="help"
      data-site-chrome
      className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6"
    >
      {open && (
        <div
          id="help-panel"
          role="dialog"
          aria-label="Help"
          className="w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-background shadow-2xl"
        >
          <div className="border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Need help?</p>
            <p className="mt-0.5 text-xs text-muted">We reply by email, usually within 2 business days.</p>
          </div>
          <div className="p-2">
            {links.map((link) => (
              <Link
                key={link.title}
                href={link.href}
                onClick={() => setOpen(false)}
                className="block rounded-xl px-3 py-2.5 transition hover:bg-surface-secondary"
              >
                <span className="block text-sm font-medium">{link.title}</span>
                <span className="block text-xs text-muted">{link.text}</span>
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new Event("passpath:tour"));
              }}
              className="block w-full rounded-xl px-3 py-2.5 text-left transition hover:bg-surface-secondary"
            >
              <span className="block text-sm font-medium">Take the tour</span>
              <span className="block text-xs text-muted">A quick look at where everything is</span>
            </button>
          </div>
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="help-panel"
        aria-label={open ? "Close help" : "Help and contact"}
        onClick={() => setOpen(!open)}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-[#04130d] shadow-lg shadow-emerald-950/30 ring-4 ring-background transition hover:scale-105 hover:bg-emerald-400"
      >
        {open ? (
          <span aria-hidden className="text-xl leading-none">✕</span>
        ) : (
          <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12Z" />
            <path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.6-2.4 2-2.4 3.4" />
            <path d="M12 16.8h.01" />
          </svg>
        )}
      </button>
    </div>
  );
}

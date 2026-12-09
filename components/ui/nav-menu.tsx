"use client";

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type NavItem = { href: string; label: string; active: boolean };

const noop = () => () => {};

/**
 * Phone and tablet navigation: a menu button in the header that slides a panel
 * in from the right with every link. Wide screens show the navigation in the header instead.
 * The panel is rendered at the end of <body>: the header's blur effect would
 * otherwise trap it inside the header.
 */
export function NavMenu({
  items,
  footer,
  label,
  wideFrom = "lg",
}: {
  items: NavItem[];
  footer?: ReactNode;
  label: string;
  /** The screen width from which the header navigation is shown instead of this menu. */
  wideFrom?: "md" | "lg" | "xl";
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const button = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [shownFor, setShownFor] = useState(pathname);
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  // Close after navigating to another page.
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const hidden = wideFrom === "xl" ? "xl:hidden" : wideFrom === "md" ? "md:hidden" : "lg:hidden";

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="nav-menu-panel"
        aria-label="Open menu"
        onClick={() => setOpen(true)}
        className={`${hidden} flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border text-foreground transition hover:border-emerald-500/40`}
      >
        <span aria-hidden className="flex w-[1rem] flex-col gap-[4px]">
          <span className="h-0.5 rounded bg-current" />
          <span className="h-0.5 rounded bg-current" />
          <span className="h-0.5 rounded bg-current" />
        </span>
      </button>

      {mounted &&
        createPortal(
          <div className={hidden}>
            <div
              aria-hidden
              onClick={() => setOpen(false)}
              className={`fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
            />
            <aside
              id="nav-menu-panel"
              role="dialog"
              aria-modal="true"
              aria-label={label}
              aria-hidden={!open}
              className={`fixed inset-y-0 right-0 z-[90] flex w-[84vw] max-w-xs flex-col border-l border-border bg-background shadow-2xl transition-[transform,visibility] duration-300 ease-out ${
                open ? "visible translate-x-0" : "invisible translate-x-full"
              }`}
            >
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <Logo className="text-xl font-black tracking-tight" />
                <button
                  ref={closeButton}
                  type="button"
                  aria-label="Close menu"
                  onClick={() => {
                    setOpen(false);
                    button.current?.focus();
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-md border border-border text-lg transition hover:border-emerald-500/40"
                >
                  <span aria-hidden>✕</span>
                </button>
              </div>

              <nav aria-label={label} className="flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4">
                {items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={`flex items-center justify-between border-l-2 px-4 py-3.5 text-[0.9375rem] font-medium transition ${
                      item.active ? "border-emerald-500 bg-emerald-500/10 text-foreground" : "border-transparent text-foreground hover:bg-surface-secondary"
                    }`}
                  >
                    {item.label}
                    <span aria-hidden className={item.active ? "text-emerald-600 dark:text-emerald-400" : "text-muted"}>
                      →
                    </span>
                  </Link>
                ))}
              </nav>

              {footer && (
                <div className="flex flex-wrap gap-2 border-t border-border px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">{footer}</div>
              )}
            </aside>
          </div>,
          document.body
        )}
    </>
  );
}

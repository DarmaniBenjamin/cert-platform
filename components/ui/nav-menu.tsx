"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

export type NavItem = { href: string; label: string; active: boolean };

/**
 * Phone and tablet navigation: a Menu button that opens every link as a full-width
 * list under the header. Wide screens show the pill navigation instead.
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
  /** The screen width from which the pill navigation is shown instead of this menu. */
  wideFrom?: "lg" | "xl";
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [shownFor, setShownFor] = useState(pathname);

  // Close after navigating to another page.
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const current = items.find((item) => item.active);

  return (
    <div className={wideFrom === "xl" ? "xl:hidden" : "lg:hidden"}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="nav-menu-panel"
        onClick={() => setOpen((value) => !value)}
        className={`flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition ${
          open ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-border text-foreground hover:border-emerald-500/40"
        }`}
      >
        <span aria-hidden className="flex w-4 flex-col gap-[3px]">
          <span className={`h-0.5 rounded bg-current transition ${open ? "translate-y-[5px] rotate-45" : ""}`} />
          <span className={`h-0.5 rounded bg-current transition ${open ? "opacity-0" : ""}`} />
          <span className={`h-0.5 rounded bg-current transition ${open ? "-translate-y-[5px] -rotate-45" : ""}`} />
        </span>
        <span className="max-w-[7rem] truncate">{open ? "Close" : current?.label ?? "Menu"}</span>
      </button>

      {open && (
        <div
          ref={panel}
          id="nav-menu-panel"
          className="absolute inset-x-0 top-full z-50 border-b border-border bg-background shadow-2xl shadow-black/10"
        >
          <nav aria-label={label} className="mx-auto grid max-w-[1600px] gap-1 px-4 py-3 sm:grid-cols-2 sm:px-8">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={`flex items-center justify-between rounded-xl px-4 py-3.5 text-sm font-medium transition ${
                  item.active ? "bg-emerald-500 text-[#04130d]" : "text-foreground hover:bg-surface-secondary"
                }`}
              >
                {item.label}
                <span aria-hidden className={item.active ? "" : "text-muted"}>
                  →
                </span>
              </Link>
            ))}
          </nav>
          {footer && <div className="mx-auto flex max-w-[1600px] flex-wrap gap-2 border-t border-border px-4 py-3 sm:px-8">{footer}</div>}
        </div>
      )}
    </div>
  );
}

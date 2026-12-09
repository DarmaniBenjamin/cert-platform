"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTheme } from "@teispace/next-themes";

const noop = () => () => {};

export type ProfileLink = { href: string; label: string; external?: boolean };

/**
 * The round profile button in the student and admin headers. It opens a small
 * menu with a dark mode switch (which starts from the theme in use now, including
 * the device's own setting) and a few links. The choice is saved in the browser,
 * so it is still there after a reload.
 */
export function ProfileMenu({
  name,
  subtitle,
  badge,
  links,
  onLogout,
  tourTarget,
  showName = true,
}: {
  name: string;
  subtitle: string;
  /** A small dot on the button, such as "confirm your email". */
  badge?: { title: string } | null;
  links: ProfileLink[];
  onLogout: () => void;
  tourTarget?: string;
  /** Show the name beside the button on wider screens. */
  showName?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const { resolvedTheme, setTheme } = useTheme();
  // The theme is only known in the browser; until then the switch shows nothing.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const dark = mounted && resolvedTheme === "dark";

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const item = "block w-full rounded-lg px-3 py-2.5 text-left text-sm transition hover:bg-surface-secondary";

  let switchLabel: ReactNode = null;
  if (mounted) switchLabel = dark ? "On" : "Off";

  return (
    <div ref={wrapper} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${name}: profile menu`}
        data-tour={tourTarget}
        className="group flex min-w-0 items-center gap-2 rounded-full sm:gap-3"
      >
        {showName && (
          <span className="hidden min-w-0 text-right sm:block">
            <span className="block max-w-36 truncate text-sm font-semibold group-hover:text-emerald-500">{name}</span>
            <span className="block text-[0.6875rem] text-muted">{subtitle}</span>
          </span>
        )}
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface font-display text-base font-semibold text-emerald-700 group-hover:border-emerald-500 dark:text-emerald-400">
          {initial}
          {badge && <span title={badge.title} className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-background bg-amber-500" />}
        </span>
      </button>

      {open && (
        <div role="menu" aria-label="Profile" className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-border bg-surface p-2 shadow-2xl">
          <div className="border-b border-border px-3 pb-3 pt-2">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="text-xs text-muted">{subtitle}</p>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-3">
            <span id="dark-mode-label" className="text-sm font-medium">
              Dark mode
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={dark}
              aria-labelledby="dark-mode-label"
              disabled={!mounted}
              onClick={() => setTheme(dark ? "light" : "dark")}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${dark ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-600"}`}
            >
              <span className="sr-only">{switchLabel}</span>
              <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${dark ? "translate-x-[1.2222rem]" : "translate-x-0.5"}`} />
            </button>
          </div>

          <div className="pt-1">
            {links.map((link) =>
              link.external ? (
                <a key={link.href} href={link.href} role="menuitem" className={item} onClick={() => setOpen(false)}>
                  {link.label}
                </a>
              ) : (
                <Link key={link.href} href={link.href} role="menuitem" className={item} onClick={() => setOpen(false)}>
                  {link.label}
                </Link>
              )
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className={`${item} text-muted hover:text-red-500`}
            >
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

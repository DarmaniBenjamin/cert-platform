"use client";

import Link from "next/link";
import { ActiveScroller } from "@/components/ui/active-scroller";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const navigation = [
  { label: "Overview", href: "/admin" },
  { label: "Courses", href: "/admin/courses" },
  { label: "Import", href: "/admin/import" },
  { label: "Interactive Labs", href: "/admin/labs" },
  { label: "Students", href: "/admin/students" },
  { label: "Billing", href: "/admin/billing" },
  { label: "Settings", href: "/admin/settings" },
];

export function AdminSidebar({ adminName }: { adminName?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    await fetch("/api/admin-auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/admin-login");
    router.refresh();
  }

  function isActive(href: string) {
    return href === "/admin"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 shadow-sm backdrop-blur-2xl">
      <div className="mx-auto grid max-w-[1600px] grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-8 lg:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/admin" className="shrink-0 text-2xl font-black tracking-tight">
            <span className="text-emerald-500">CERT</span>PATH
          </Link>
          <span className="hidden rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted sm:inline">
            Admin
          </span>
        </div>

        <nav aria-label="Admin navigation" className="col-span-2 row-start-2 flex w-full min-w-0 items-center justify-start gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1.5 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:w-auto lg:justify-center">
          {navigation.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-emerald-500 text-[#04130d] shadow-md shadow-emerald-500/20"
                    : "text-muted hover:bg-surface-secondary hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <ActiveScroller />
          </nav>

        <div className="flex shrink-0 items-center gap-2 justify-self-end lg:col-start-3">
          {adminName && <span className="hidden text-xs text-muted xl:inline">{adminName}</span>}
          <Link
            href="/"
            className="rounded-full border border-border px-3 py-2 text-xs font-medium text-muted transition hover:border-emerald-400/40 hover:text-foreground"
          >
            View website ↗
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="rounded-full border border-border px-3 py-2 text-xs font-medium text-muted transition hover:border-red-400/50 hover:text-red-500 disabled:opacity-50"
          >
            {signingOut ? "Signing out…" : "Log out"}
          </button>
        </div>
      </div>
    </header>
  );
}

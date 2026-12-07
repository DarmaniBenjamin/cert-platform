"use client";

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { NavMenu } from "@/components/ui/nav-menu";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const navigation = [
  { label: "Overview", href: "/admin" },
  { label: "Courses", href: "/admin/courses" },
  { label: "Import", href: "/admin/import" },
  { label: "Interactive Labs", href: "/admin/labs" },
  { label: "Students", href: "/admin/students" },
  { label: "Billing", href: "/admin/billing" },
  { label: "Messages", href: "/admin/messages" },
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
      <div className="mx-auto grid max-w-[1600px] grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-3 sm:px-8 xl:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/admin" aria-label="Packetwise admin home" className="inline-flex shrink-0 text-xl font-black tracking-tight sm:text-2xl">
            <Logo />
          </Link>
          <span className="hidden rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted sm:inline xl:hidden 2xl:inline">
            Admin
          </span>
        </div>

        <nav aria-label="Admin navigation" className="hidden items-center gap-1 rounded-full border border-border bg-surface p-1.5 xl:col-start-2 xl:flex">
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
        </nav>

        <div className="flex shrink-0 items-center gap-2 justify-self-end xl:col-start-3">
          {adminName && <span className="hidden text-xs text-muted 2xl:inline">{adminName}</span>}
          <Link
            href="/"
            className="hidden rounded-full border border-border px-3 py-2 text-xs font-medium text-muted transition hover:border-emerald-400/40 hover:text-foreground sm:block"
          >
            View website ↗
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="hidden rounded-full border border-border px-3 py-2 text-xs font-medium text-muted transition hover:border-red-400/50 hover:text-red-500 disabled:opacity-50 sm:block"
          >
            {signingOut ? "Signing out…" : "Log out"}
          </button>
          <NavMenu
            label="Admin navigation"
            wideFrom="xl"
            items={navigation.map((item) => ({ ...item, active: isActive(item.href) }))}
            footer={
              <>
                <Link href="/" className="rounded-full border border-border px-4 py-2.5 text-sm font-medium text-muted transition hover:text-foreground">
                  View website ↗
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  disabled={signingOut}
                  className="rounded-full border border-border px-4 py-2.5 text-sm font-medium text-muted transition hover:border-red-400/50 hover:text-red-500 disabled:opacity-50"
                >
                  {signingOut ? "Signing out…" : "Log out"}
                </button>
              </>
            }
          />
        </div>
      </div>
    </header>
  );
}

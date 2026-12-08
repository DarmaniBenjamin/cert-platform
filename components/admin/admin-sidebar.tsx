"use client";

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { NavMenu } from "@/components/ui/nav-menu";
import { ProfileMenu } from "@/components/ui/profile-menu";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const navigation = [
  { label: "Overview", href: "/admin" },
  { label: "Courses", href: "/admin/courses" },
  { label: "Import", href: "/admin/import" },
  { label: "Labs", href: "/admin/labs" },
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
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-stretch justify-between gap-x-4 px-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-3 py-3.5">
          <Link href="/admin" aria-label="PassPath admin home" className="inline-flex shrink-0 text-xl sm:text-[1.4rem]">
            <Logo />
          </Link>
          <span className="hidden font-mono text-[11px] text-muted sm:inline xl:hidden 2xl:inline">/ admin</span>
        </div>

        <nav aria-label="Admin navigation" className="hidden items-stretch gap-6 text-sm xl:flex 2xl:gap-7">
          {navigation.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`-mb-px flex shrink-0 items-center whitespace-nowrap border-b-2 transition-colors ${
                  active ? "border-emerald-500 font-medium text-foreground" : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          {adminName && <span className="hidden text-xs text-muted 2xl:inline">{adminName}</span>}
          <Link
            href="/"
            className="hidden text-xs font-medium text-muted underline-offset-4 transition hover:text-foreground hover:underline sm:block"
          >
            View website ↗
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="hidden text-xs font-medium text-muted underline-offset-4 transition hover:text-red-500 hover:underline disabled:opacity-50 sm:block"
          >
            {signingOut ? "Signing out…" : "Log out"}
          </button>
          <ProfileMenu
            name={adminName || "Admin"}
            subtitle="Administrator"
            showName={false}
            links={[{ href: "/admin/settings", label: "Settings" }, { href: "/", label: "View website ↗" }]}
            onLogout={signOut}
          />
          <NavMenu
            label="Admin navigation"
            wideFrom="xl"
            items={navigation.map((item) => ({ ...item, active: isActive(item.href) }))}
            footer={
              <>
                <Link href="/" className="rounded-md border border-border px-4 py-2.5 text-sm font-medium text-muted transition hover:text-foreground">
                  View website ↗
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  disabled={signingOut}
                  className="rounded-md border border-border px-4 py-2.5 text-sm font-medium text-muted transition hover:border-red-400/50 hover:text-red-500 disabled:opacity-50"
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

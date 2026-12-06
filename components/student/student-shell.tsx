"use client";

import Link from "next/link";
import { ActiveScroller } from "@/components/ui/active-scroller";
import { usePathname, useRouter } from "next/navigation";
import { VerifyBanner } from "@/components/student/account-forms";
import type { BillingNotice } from "@/lib/billing/access";

const items = [
  ["/dashboard", "Overview"],
  ["/dashboard/courses", "Courses"],
  ["/dashboard/labs", "Labs"],
  ["/dashboard/exams", "Exams"],
  ["/dashboard/billing", "Billing"],
] as const;

type ShellProps = { name: string; email: string; emailVerified: boolean; billing?: BillingNotice | null; children: React.ReactNode };

export function StudentShell({ name, email, emailVerified, billing = null, children }: ShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    try {
      await fetch("/api/student/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 shadow-sm backdrop-blur-2xl">
        <div className="mx-auto grid max-w-[1500px] grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-8 lg:grid-cols-[1fr_auto_1fr]">
          <Link href="/dashboard" className="min-w-0 justify-self-start text-2xl font-black tracking-tight">
            <span className="text-emerald-500">CERT</span>PATH
            <span className="ml-2 hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-muted xl:inline">Learn</span>
          </Link>

          <nav aria-label="Student navigation" className="col-span-2 row-start-2 flex w-full min-w-0 items-center justify-start gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1.5 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:w-auto lg:justify-center">
            {items.map(([href, label]) => {
              const active = href === "/dashboard"
                ? pathname === href
                : pathname === href || pathname.startsWith(`${href}/`);

              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-emerald-500 text-[#04130d] shadow-md shadow-emerald-500/20"
                      : "text-muted hover:bg-surface-secondary hover:text-foreground"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
            <ActiveScroller />
          </nav>

          <div className="flex min-w-0 items-center justify-self-end gap-2 sm:gap-3 lg:col-start-3">
            <Link
              href="/dashboard/account"
              aria-label="Your account"
              aria-current={pathname === "/dashboard/account" ? "page" : undefined}
              className="group flex min-w-0 items-center gap-2 rounded-full sm:gap-3"
            >
              <span className="hidden min-w-0 text-right sm:block">
                <span className="block max-w-36 truncate text-sm font-semibold group-hover:text-emerald-500">{name}</span>
                <span className="block text-[10px] uppercase tracking-widest text-muted">Account</span>
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/10 text-sm font-bold text-emerald-500 group-hover:border-emerald-400">
                {name.trim().charAt(0).toUpperCase() || "S"}
              </span>
            </Link>
            <button
              type="button"
              onClick={logout}
              className="shrink-0 rounded-full border border-border px-3 py-2 text-xs font-medium text-muted transition hover:border-red-400/40 hover:text-red-500"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto min-w-0 max-w-[1500px] px-4 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
        {!emailVerified && <VerifyBanner email={email} />}
        {billing && pathname !== "/dashboard/billing" && (
          <div
            className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
              billing.tone === "warn"
                ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                : "border-emerald-500/25 bg-emerald-500/5 text-foreground"
            }`}
          >
            <span className="min-w-0">{billing.text}</span>
            <Link href="/dashboard/billing" className="shrink-0 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90">
              {billing.cta}
            </Link>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

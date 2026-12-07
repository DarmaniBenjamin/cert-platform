"use client";

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { usePathname, useRouter } from "next/navigation";
import { VerifyBanner } from "@/components/student/account-forms";
import { HelpButton } from "@/components/student/help-button";
import type { BillingNotice } from "@/lib/billing/access";
import { NavMenu } from "@/components/ui/nav-menu";

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Each item is active on its own pages and on the related pages outside /dashboard. */
const items: { href: string; label: string; match: (pathname: string) => boolean }[] = [
  { href: "/dashboard", label: "Overview", match: (path) => path === "/dashboard" },
  { href: "/dashboard/courses", label: "Courses", match: (path) => under(path, "/dashboard/courses") || (under(path, "/courses") && !path.includes("/assessments")) },
  { href: "/dashboard/labs", label: "Labs", match: (path) => under(path, "/dashboard/labs") || under(path, "/labs") || under(path, "/drills") },
  { href: "/dashboard/exams", label: "Exams", match: (path) => under(path, "/dashboard/exams") || path.includes("/assessments") },
  { href: "/dashboard/billing", label: "Billing", match: (path) => under(path, "/dashboard/billing") },
  { href: "/dashboard/account", label: "Account", match: (path) => under(path, "/dashboard/account") },
  { href: "/contact", label: "Help & contact", match: (path) => path === "/contact" },
];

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
        <div className="mx-auto grid max-w-[1500px] grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-3 sm:px-8 lg:grid-cols-[1fr_auto_1fr]">
          <Link href="/dashboard" aria-label="Packetwise dashboard" className="inline-flex min-w-0 items-center justify-self-start text-xl font-black tracking-tight sm:text-2xl">
            <Logo />
            <span className="ml-2 hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-muted xl:inline">Learn</span>
          </Link>

          <nav aria-label="Student navigation" className="hidden items-center gap-1 rounded-full border border-border bg-surface p-1.5 lg:col-start-2 lg:flex">
            {items.filter(({ href }) => href !== "/dashboard/account" && href !== "/contact").map(({ href, label, match }) => {
              const active = match(pathname);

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
              className="hidden shrink-0 rounded-full border border-border px-3 py-2 text-xs font-medium text-muted transition hover:border-red-400/40 hover:text-red-500 sm:block"
            >
              Log out
            </button>
            <NavMenu
              label="Student navigation"
              items={items.map(({ href, label, match }) => ({ href, label, active: match(pathname) }))}
              footer={
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-full border border-border px-4 py-2.5 text-sm font-medium text-muted transition hover:border-red-400/40 hover:text-red-500"
                >
                  Log out
                </button>
              }
            />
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

      <footer className="border-t border-border px-4 pb-24 pt-6 sm:px-8 sm:pb-6 lg:px-10">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <nav aria-label="Help and policies" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href={`/contact?type=problem&from=${encodeURIComponent(pathname)}`} className="font-semibold text-foreground transition hover:text-emerald-500">
              Report a problem with this page
            </Link>
            <Link href="/contact" className="transition hover:text-emerald-500">Help &amp; contact</Link>
            <Link href="/terms" className="transition hover:text-emerald-500">Terms</Link>
            <Link href="/privacy" className="transition hover:text-emerald-500">Privacy</Link>
            <Link href="/refunds" className="transition hover:text-emerald-500">Refunds</Link>
          </nav>
          <span>© 2026 Packetwise</span>
        </div>
      </footer>
      <HelpButton />
    </div>
  );
}

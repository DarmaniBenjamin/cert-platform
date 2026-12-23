"use client";

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HelpButton } from "@/components/student/help-button";
import type { BillingNotice } from "@/lib/billing/access";
import { NavMenu } from "@/components/ui/nav-menu";
import { ProfileMenu } from "@/components/ui/profile-menu";
import { WelcomeTour } from "@/components/student/welcome-tour";
import { Backdrop } from "@/components/ui/backdrop";
import { SiteFx } from "@/components/ui/site-fx";
import { NocBanner } from "@/components/noc/noc-banner";

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Each item is active on its own pages and on the related pages outside /dashboard. */
const items: { href: string; label: string; match: (pathname: string) => boolean }[] = [
  { href: "/dashboard", label: "Overview", match: (path) => path === "/dashboard" },
  { href: "/dashboard/courses", label: "Courses", match: (path) => under(path, "/dashboard/courses") || (under(path, "/courses") && !path.includes("/assessments")) },
  { href: "/dashboard/labs", label: "Labs", match: (path) => under(path, "/dashboard/labs") || under(path, "/dashboard/remote-lab") || under(path, "/labs") || under(path, "/drills") },
  { href: "/dashboard/exams", label: "Exams", match: (path) => under(path, "/dashboard/exams") || under(path, "/dashboard/readiness") || path.includes("/assessments") },
  { href: "/dashboard/billing", label: "Billing", match: (path) => under(path, "/dashboard/billing") },
  { href: "/dashboard/account", label: "Account", match: (path) => under(path, "/dashboard/account") },
  { href: "/contact", label: "Help & contact", match: (path) => path === "/contact" },
];

type ShellProps = {
  name: string;
  emailVerified: boolean;
  billing?: BillingNotice | null;
  /** Start the welcome tour on the Overview (students who haven't seen it). */
  showTour?: boolean;
  /** Full-screen pages (the lesson workspace): only the navigation bar, no page frame or footer. */
  bare?: boolean;
  children: React.ReactNode;
};

export function StudentShell({ name, emailVerified, billing = null, showTour = false, bare = false, children }: ShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  // The bar stays on screen everywhere; its height is shared (as --shell-bar) with pages that stick things below it.
  const header = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    const node = header.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeaderHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  async function logout() {
    try {
      await fetch("/api/student/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <div className="skin min-h-screen bg-background text-foreground" style={{ "--shell-bar": `${headerHeight}px` } as React.CSSProperties}>
      <Backdrop />
      <SiteFx />
      <header ref={header} data-site-chrome className="app-bar z-40">
        <NocBanner />
        <div className={`flex items-stretch justify-between gap-x-4 px-4 ${bare ? "sm:px-6 lg:px-7" : "mx-auto max-w-[83.3333rem] min-[2400px]:max-w-[120rem] sm:px-8"}`}>
          <Link href="/dashboard" aria-label="PassPath dashboard" className="inline-flex min-w-0 items-center py-3.5 text-xl sm:text-[1.4rem]">
            <Logo />
          </Link>

          <nav aria-label="Student navigation" className="hidden items-stretch gap-1 text-sm lg:flex xl:gap-2">
            {items.filter(({ href }) => href !== "/dashboard/account" && href !== "/contact").map(({ href, label, match }) => {
              const active = match(pathname);

              return (
                <Link
                  key={href}
                  href={href}
                  data-tour={`nav-${label.toLowerCase()}`}
                  aria-current={active ? "page" : undefined}
                  className={`app-link shrink-0 whitespace-nowrap ${active ? "font-medium text-foreground" : "text-muted hover:text-foreground"}`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <ProfileMenu
              name={name}
              subtitle="Your account"
              badge={emailVerified ? null : { title: "Confirm your email" }}
              tourTarget="account"
              links={[{ href: emailVerified ? "/dashboard/account" : "/dashboard/account#confirm-email", label: emailVerified ? "Your account" : "Your account · confirm your email" }]}
              onLogout={logout}
            />
            <button
              type="button"
              onClick={logout}
              className="hidden shrink-0 rounded-md px-2 py-2 text-xs font-medium text-muted underline-offset-4 transition hover:text-red-500 hover:underline sm:block"
            >
              Log out
            </button>
            <div data-tour="menu" className="flex lg:hidden">
            <NavMenu
              label="Student navigation"
              items={items.map(({ href, label, match }) => ({ href, label, active: match(pathname) }))}
              footer={
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-md border border-border px-4 py-2.5 text-sm font-medium text-muted transition hover:border-red-400/40 hover:text-red-500"
                >
                  Log out
                </button>
              }
            />
            </div>
          </div>
        </div>
      </header>

      {bare ? children : (
      <>
      <main className="mx-auto min-w-0 max-w-[83.3333rem] min-[2400px]:max-w-[120rem] px-4 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
        {billing && pathname !== "/dashboard/billing" && (
          <div
            data-site-chrome
            className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border-l-4 px-4 py-3 text-sm ${
              billing.tone === "warn"
                ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                : "border-emerald-500 bg-emerald-500/5 text-foreground"
            }`}
          >
            <span className="min-w-0">{billing.text}</span>
            <Link href="/dashboard/billing" className="shrink-0 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90">
              {billing.cta}
            </Link>
          </div>
        )}
        {children}
      </main>

      <footer data-site-chrome className="border-t border-border px-4 pb-24 pt-6 sm:px-8 sm:pb-6 lg:px-10">
        <div className="mx-auto flex max-w-[83.3333rem] min-[2400px]:max-w-[120rem] flex-col gap-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <nav aria-label="Help and policies" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href={`/contact?type=problem&from=${encodeURIComponent(pathname)}`} className="font-semibold text-foreground transition hover:text-emerald-500">
              Report a problem with this page
            </Link>
            <Link href="/contact" className="transition hover:text-emerald-500">Help &amp; contact</Link>
            <Link href="/terms" className="transition hover:text-emerald-500">Terms</Link>
            <Link href="/privacy" className="transition hover:text-emerald-500">Privacy</Link>
            <Link href="/refunds" className="transition hover:text-emerald-500">Refunds</Link>
          </nav>
          <span>© 2026 PassPath</span>
        </div>
      </footer>
      <HelpButton />
      <WelcomeTour autoStart={showTour} />
      </>
      )}
    </div>
  );
}

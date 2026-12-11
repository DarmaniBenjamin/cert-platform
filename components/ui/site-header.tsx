"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { HeaderAccount } from "@/components/ui/header-account";
import { NavMenu } from "@/components/ui/nav-menu";
import { SiteFx } from "@/components/ui/site-fx";

const links = [
  { href: "/", label: "Home", match: (path: string) => path === "/" },
  { href: "/courses", label: "Courses", match: (path: string) => path === "/courses" || path.startsWith("/courses/") },
  { href: "/#how", label: "How it works", match: () => false },
  { href: "/contact", label: "Contact", match: (path: string) => path === "/contact" },
];

/** fixed: stays at the top over the landing page. sticky: takes its own space at the top of other pages. */
export function SiteHeader({ position = "fixed" }: { position?: "fixed" | "sticky" }) {
  const pathname = usePathname();
  return (
    <header className={`${position === "fixed" ? "fixed inset-x-0" : "sticky"} top-0 z-50 px-3 pt-3 sm:px-5`}>
      <SiteFx />
      {/* A floating glass bar: it narrows and firms up once the page has scrolled. */}
      <div className="site-nav glass mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-2xl pl-4 pr-2.5 sm:pl-6 sm:pr-3">
        <Link href="/" aria-label="PassPath home" className="inline-flex shrink-0 py-3 text-xl font-semibold sm:text-[1.35rem]">
          <Logo />
        </Link>

        <nav aria-label="Site" className="hidden items-center gap-1 text-sm md:flex">
          {links.map(({ href, label, match }) => {
            const active = match(pathname);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative rounded-full px-3.5 py-2 transition ${
                  active ? "bg-emerald-500/10 font-medium text-foreground" : "text-muted hover:bg-foreground/5 hover:text-foreground"
                }`}
              >
                {label}
                {active && <span aria-hidden className="absolute inset-x-4 -bottom-px h-px bg-gradient-to-r from-transparent via-emerald-400 to-transparent" />}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <HeaderAccount />
          <NavMenu
            label="Site navigation"
            wideFrom="md"
            items={links.map(({ href, label, match }) => ({ href, label, active: match(pathname) }))}
            footer={<HeaderAccount place="menu" />}
          />
        </div>
      </div>
    </header>
  );
}

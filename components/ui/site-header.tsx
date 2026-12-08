"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { HeaderAccount } from "@/components/ui/header-account";
import { NavMenu } from "@/components/ui/nav-menu";

const links = [
  { href: "/", label: "Home", match: (path: string) => path === "/" },
  { href: "/courses", label: "Courses", match: (path: string) => path === "/courses" || path.startsWith("/courses/") },
  { href: "/labs", label: "Labs", match: (path: string) => path === "/labs" || path.startsWith("/labs/") },
  { href: "/#how", label: "How it works", match: () => false },
  { href: "/contact", label: "Contact", match: (path: string) => path === "/contact" },
];

/** fixed: stays at the top over the landing page. sticky: takes its own space at the top of other pages. */
export function SiteHeader({ position = "fixed" }: { position?: "fixed" | "sticky" }) {
  const pathname = usePathname();
  return (
    <header className={`${position === "fixed" ? "fixed inset-x-0" : "sticky"} top-0 z-50 border-b border-border bg-background/95 backdrop-blur`}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" aria-label="PassPath home" className="inline-flex shrink-0 py-4 text-xl font-semibold sm:text-[1.4rem]">
          <Logo />
        </Link>

        <nav aria-label="Site" className="hidden items-stretch gap-7 self-stretch text-sm md:flex">
          {links.map(({ href, label, match }) => {
            const active = match(pathname);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`-mb-px flex items-center border-b-2 transition ${
                  active ? "border-emerald-500 font-medium text-foreground" : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                {label}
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

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigation = [
  { label: "Overview", href: "/admin" },
  { label: "Courses", href: "/admin/courses" },
  { label: "Interactive Labs", href: "/admin/labs" },
  { label: "Students", href: "/admin/students" },
];

export function AdminSidebar() {
  const pathname = usePathname();

  function isActive(href: string) {
    return href === "/admin"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/85 backdrop-blur-2xl">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-2xl font-black tracking-tight">
            <span className="text-emerald-500">CERT</span>PATH
          </Link>
          <span className="hidden rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted sm:inline">
            Admin
          </span>
        </div>

        <nav className="order-3 flex w-full items-center justify-center gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1.5 sm:order-2 sm:w-auto">
          {navigation.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                  active
                    ? "bg-emerald-500 text-[#04130d] shadow-lg shadow-emerald-500/20"
                    : "text-muted hover:bg-surface-secondary hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/"
          className="order-2 rounded-full border border-border px-3 py-2 text-xs font-medium text-muted transition hover:border-emerald-400/40 hover:text-foreground sm:order-3"
        >
          View website ↗
        </Link>
      </div>
    </header>
  );
}

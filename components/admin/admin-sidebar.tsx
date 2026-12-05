"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigation = [
  {
    label: "Overview",
    href: "/admin",
    icon: "▦",
  },
  {
    label: "Courses",
    href: "/admin/courses",
    icon: "▤",
  },
  {
    label: "Interactive Labs",
    href: "/admin/labs",
    icon: "⌘",
  },
  {
    label: "Students",
    href: "/admin/students",
    icon: "♙",
  },
];

export function AdminSidebar() {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/admin") {
      return pathname === "/admin";
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border bg-surface lg:flex">
        <div className="border-b border-border px-6 py-7">
          <Link href="/" className="text-2xl font-bold tracking-tight">
            <span className="text-emerald-500">CERT</span>
            <span className="text-foreground">PATH</span>
          </Link>

          <p className="mt-2 text-xs font-medium uppercase tracking-widest text-muted">
            Administration
          </p>
        </div>

        <nav className="flex-1 space-y-2 overflow-y-auto px-4 py-6">
          <p className="mb-4 px-3 text-[10px] font-semibold uppercase tracking-widest text-muted">
            Workspace
          </p>

          {navigation.map((item) => {
            const active = isActive(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "text-muted hover:bg-surface-secondary hover:text-foreground"
                }`}
              >
                <span className="flex h-6 w-6 items-center justify-center text-base">
                  {item.icon}
                </span>
                {item.label}
                {active && (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-500" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-5">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-muted transition hover:bg-surface-secondary hover:text-foreground"
          >
            <span>←</span>
            Back to website
          </Link>
        </div>
      </aside>

      <div className="border-b border-border bg-surface px-4 py-4 lg:hidden">
        <div className="mb-4 flex items-center justify-between">
          <Link href="/" className="text-xl font-bold tracking-tight">
            <span className="text-emerald-500">CERT</span>
            <span className="text-foreground">PATH</span>
          </Link>

          <span className="text-xs font-medium uppercase tracking-wider text-muted">
            Admin
          </span>
        </div>

        <nav className="flex gap-2 overflow-x-auto pb-1">
          {navigation.map((item) => {
            const active = isActive(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-emerald-500 text-black"
                    : "bg-surface-secondary text-muted hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}

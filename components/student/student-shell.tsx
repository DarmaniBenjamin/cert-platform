"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const items = [
  ["/dashboard", "Overview"],
  ["/dashboard/courses", "Courses"],
  ["/dashboard/labs", "Labs"],
  ["/dashboard/exams", "Exams"],
] as const;

export function StudentShell({ name, children }: { name: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/student/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <aside className="border-b border-border bg-surface p-5 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <Link href="/dashboard" className="text-2xl font-bold"><span className="text-emerald-500">CERT</span>PATH</Link>
        <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-muted">Student portal</p>
        <nav className="mt-3 flex gap-2 overflow-x-auto lg:flex-col">
          {items.map(([href, label]) => {
            const active = href === "/dashboard" ? pathname === href : pathname.startsWith(href);
            return <Link key={href} href={href}
              className={`whitespace-nowrap rounded-xl px-4 py-3 text-sm ${active ? "bg-emerald-500/10 font-semibold text-emerald-500" : "text-muted hover:bg-surface-secondary hover:text-foreground"}`}>
              {label}
            </Link>;
          })}
        </nav>
        <div className="mt-8 border-t border-border pt-5 lg:absolute lg:bottom-6 lg:left-5 lg:right-5">
          <p className="truncate text-sm font-semibold">{name}</p>
          <button onClick={logout} className="mt-3 text-sm text-muted hover:text-foreground">Log out</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10">{children}</main>
    </div>
  );
}

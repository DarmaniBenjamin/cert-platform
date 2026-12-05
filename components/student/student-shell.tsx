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
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/dashboard" className="shrink-0 text-2xl font-black tracking-tight">
            <span className="text-emerald-500">CERT</span>PATH
            <span className="ml-2 hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-muted sm:inline">Learn</span>
          </Link>

          <nav className="order-3 flex w-full items-center justify-center gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1.5 sm:order-2 sm:w-auto">
            {items.map(([href, label]) => {
              const active = href === "/dashboard" ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                    active
                      ? "bg-emerald-500 text-[#04130d] shadow-lg shadow-emerald-500/20"
                      : "text-muted hover:bg-surface-secondary hover:text-foreground"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="order-2 flex min-w-0 items-center gap-3 sm:order-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-36 truncate text-sm font-semibold">{name}</p>
              <p className="text-[10px] uppercase tracking-widest text-muted">Student account</p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/10 text-sm font-bold text-emerald-500">
              {name.trim().charAt(0).toUpperCase() || "S"}
            </div>
            <button onClick={logout} className="rounded-full border border-border px-3 py-2 text-xs font-medium text-muted transition hover:border-red-400/40 hover:text-red-500">
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto min-w-0 max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        {children}
      </main>
    </div>
  );
}

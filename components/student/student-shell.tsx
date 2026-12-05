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
          </nav>

          <div className="flex min-w-0 items-center justify-self-end gap-2 sm:gap-3 lg:col-start-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="max-w-36 truncate text-sm font-semibold">{name}</p>
              <p className="text-[10px] uppercase tracking-widest text-muted">Student account</p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/10 text-sm font-bold text-emerald-500">
              {name.trim().charAt(0).toUpperCase() || "S"}
            </div>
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

      <main className="mx-auto min-w-0 max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        {children}
      </main>
    </div>
  );
}

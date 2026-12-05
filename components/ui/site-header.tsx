
import Link from "next/link";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function SiteHeader() {
  return (
    <header className="relative z-20 border-b border-border bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-5 lg:px-10">
        <Link href="/" className="shrink-0 text-2xl font-bold tracking-tight">
          <span className="text-emerald-500">CERT</span>
          <span className="text-foreground">PATH</span>
        </Link>

        <nav className="hidden items-center gap-9 text-sm text-muted md:flex">
          <Link href="/#courses" className="transition hover:text-foreground">
            Courses
          </Link>

          <Link href="/#features" className="transition hover:text-foreground">
            How it works
          </Link>

          <Link href="/#about" className="transition hover:text-foreground">
            About
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <ThemeToggle />

          <Link
            href="/login"
            className="hidden rounded-full px-4 py-2 text-sm text-muted transition hover:text-foreground sm:block"
          >
            Log in
          </Link>

          <Link
            href="/register"
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}


import Link from "next/link";
import { HeaderAccount } from "@/components/ui/header-account";

export function SiteHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border bg-background/85 shadow-sm shadow-black/5 backdrop-blur-2xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5 lg:px-10">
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

        <HeaderAccount />
      </div>
    </header>
  );
}

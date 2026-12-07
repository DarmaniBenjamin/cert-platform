
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { HeaderAccount } from "@/components/ui/header-account";
import { NavMenu } from "@/components/ui/nav-menu";

/** fixed: floats over the landing page hero. sticky: takes its own space at the top of other pages. */
export function SiteHeader({ position = "fixed" }: { position?: "fixed" | "sticky" }) {
  return (
    <header
      className={`${position === "fixed" ? "fixed inset-x-0" : "sticky"} top-0 z-50 border-b border-border bg-background/85 shadow-sm shadow-black/5 backdrop-blur-2xl`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5 lg:px-10">
        <Link href="/" aria-label="Packetwise home" className="inline-flex shrink-0 text-xl font-bold tracking-tight sm:text-2xl">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-9 text-sm text-muted md:flex">
          <Link href="/courses" className="transition hover:text-foreground">
            Courses
          </Link>

          <Link href="/labs" className="transition hover:text-foreground">
            Labs
          </Link>

          <Link href="/#features" className="transition hover:text-foreground">
            How it works
          </Link>

          <Link href="/contact" className="transition hover:text-foreground">
            Contact
          </Link>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <HeaderAccount />
          <NavMenu
            label="Site navigation"
            wideFrom="md"
            items={[
              { href: "/courses", label: "Courses", active: false },
              { href: "/labs", label: "Labs", active: false },
              { href: "/#features", label: "How it works", active: false },
              { href: "/contact", label: "Contact", active: false },
            ]}
            footer={<HeaderAccount place="menu" />}
          />
        </div>
      </div>
    </header>
  );
}

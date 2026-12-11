import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export const FOOTER_LINKS = [
  { href: "/contact", label: "Contact" },
  { href: "/contact?type=problem", label: "Report a problem" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/refunds", label: "Refunds" },
];

const COLUMNS = [
  {
    title: "Study",
    links: [
      { href: "/courses", label: "Courses" },
      { href: "/#how", label: "How it works" },
      { href: "/register", label: "Create an account" },
      { href: "/login", label: "Log in" },
    ],
  },
  { title: "Help", links: FOOTER_LINKS.slice(0, 2) },
  { title: "Legal", links: FOOTER_LINKS.slice(2) },
];

/** Footer for public pages: where to go next, help, the legal pages and the name written large. */
export function SiteFooter({ tagline }: { tagline?: string }) {
  return (
    <footer className="relative overflow-hidden border-t border-border pt-14">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" aria-label="PassPath home" className="inline-flex text-xl font-semibold">
              <Logo />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-muted">Certification training you do with your hands: short lessons, Cisco CLI labs in the browser and timed practice exams.</p>
            <p className="chip mt-5">
              <span className="chip-dot" />
              {tagline ?? "Made in Grenada."}
            </p>
          </div>
          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <p className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">{column.title}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {column.links.map(({ href, label }) => (
                  <li key={href}>
                    <Link href={href} className="text-foreground/80 transition hover:text-emerald-500">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col justify-between gap-2 border-t border-border pt-6 text-xs text-muted sm:flex-row">
          <span>© 2026 PassPath. All rights reserved.</span>
          <span className="max-w-xl text-[0.6875rem] leading-5 text-muted/80 sm:text-right">
            PassPath is an independent training site and is not affiliated with or endorsed by Cisco. Cisco, CCNA and CCNP are trademarks of Cisco Systems, Inc.
          </span>
        </div>
      </div>
      <p aria-hidden className="wordmark pointer-events-none -mb-[0.12em] mt-4 text-center text-[21vw] lg:text-[13rem]">
        PassPath
      </p>
    </footer>
  );
}

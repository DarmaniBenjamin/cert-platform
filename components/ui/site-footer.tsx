import Link from "next/link";

export const FOOTER_LINKS = [
  { href: "/contact", label: "Contact" },
  { href: "/contact?type=problem", label: "Report a problem" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/refunds", label: "Refunds" },
];

/** Footer for public pages: copyright, help and the legal pages. */
export function SiteFooter({ tagline }: { tagline?: string }) {
  return (
    <footer className="border-t border-border px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 text-xs text-muted sm:px-4">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {FOOTER_LINKS.map(({ href, label }) => (
            <Link key={href} href={href} className="transition hover:text-emerald-500">
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-col justify-between gap-2 sm:flex-row">
          <span>© 2026 PassPath. All rights reserved.</span>
          <span>{tagline ?? "Made in Grenada."}</span>
        </div>
        <p className="text-[0.6875rem] leading-5 text-muted/80">
          PassPath is an independent training site and is not affiliated with or endorsed by Cisco. Cisco, CCNA and CCNP are trademarks of Cisco Systems, Inc.
        </p>
      </div>
    </footer>
  );
}

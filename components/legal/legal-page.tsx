import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/ui/site-header";
import { SiteFooter } from "@/components/ui/site-footer";
import { Backdrop } from "@/components/ui/backdrop";
import { LEGAL } from "@/lib/legal";

const PAGES = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/refunds", label: "Refund Policy" },
];

/** Shared layout for the Terms, Privacy and Refund pages. */
export function LegalPage({ path, title, intro, children }: { path: string; title: string; intro: string; children: ReactNode }) {
  return (
    <div className="relative isolate min-h-screen bg-background text-foreground">
      <Backdrop />
      <SiteHeader position="sticky" />
      <main className="mx-auto max-w-3xl px-5 py-10 sm:px-6 sm:py-14">
        <nav aria-label="Policies" className="flex flex-wrap gap-2">
          {PAGES.map((page) => (
            <Link
              key={page.href}
              href={page.href}
              aria-current={page.href === path ? "page" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                page.href === path ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "border-border text-muted hover:text-foreground"
              }`}
            >
              {page.label}
            </Link>
          ))}
        </nav>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {LEGAL.updated}</p>
        <p className="mt-6 text-base leading-7">{intro}</p>
        <div className="legal mt-8 space-y-8 text-[0.9375rem] leading-7">{children}</div>
        <p className="mt-12 glass rounded-2xl px-5 py-4 text-sm leading-6 text-muted">
          Questions about this page? <Link href="/contact" className="font-semibold text-emerald-600 underline underline-offset-2 dark:text-emerald-400">Contact us</Link> and we&apos;ll reply by email.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}

/** One numbered section of a policy page. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 text-foreground/85 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-2 [&_a]:font-semibold [&_a]:text-emerald-600 [&_a]:underline [&_a]:underline-offset-2 dark:[&_a]:text-emerald-400">{children}</div>
    </section>
  );
}

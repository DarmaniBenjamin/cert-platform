import Link from "next/link";
import { SiteHeader } from "@/components/ui/site-header";
import { DrillTrainer } from "@/components/drills/drill-trainer";

export const metadata = {
  title: "Subnetting and IPv6 drills",
  description: "Unlimited CCNA subnetting and IPv6 EUI-64 practice questions with instant feedback.",
};

export default function DrillsPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <section className="border-b border-border bg-surface px-6 py-10">
        <div className="mx-auto max-w-6xl">
          <Link href="/labs" className="text-xs text-muted transition hover:text-primary">
            ← Labs
          </Link>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Subnetting &amp; IPv6 drills</h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">
            The exam expects these to be instant. Answer random questions until you can get {20} in a row without a
            mistake.
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-6 py-8">
        <DrillTrainer />
      </section>
    </main>
  );
}

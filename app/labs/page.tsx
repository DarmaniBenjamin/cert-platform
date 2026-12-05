import { SiteHeader } from "@/components/ui/site-header";
import { LabCatalog } from "@/components/labs/lab-catalog";

export const metadata = {
  title: "Networking labs",
  description: "Hands-on CCNA and CCNP labs with real Cisco IOS command simulation.",
};

export default function LabsPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      <section className="border-b border-border bg-surface px-6 py-12 sm:py-14">
        <div className="mx-auto max-w-7xl">
          <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[10px] font-semibold tracking-widest text-emerald-600 dark:text-emerald-300">
            HANDS-ON LABS
          </span>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">Networking labs</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
            Configure Cisco routers, Layer 2 and Layer 3 switches and PCs from their consoles. Each lab is graded
            against the live network, and finishing every task earns you the lab&apos;s flag.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
        <LabCatalog />
      </section>
    </main>
  );
}

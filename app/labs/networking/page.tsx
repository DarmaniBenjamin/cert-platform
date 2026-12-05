import Link from "next/link";
import { SiteHeader } from "@/components/ui/site-header";
import { NetworkingTerminal } from "@/components/labs/networking-terminal";

export default function NetworkingLabPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      <section className="border-b border-border bg-surface px-6 py-12 sm:py-16">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/courses"
            className="text-xs text-muted transition hover:text-primary"
          >
            ← Certification programs
          </Link>

          <div className="mt-8 max-w-3xl">
            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[10px] font-semibold tracking-widest text-emerald-600 dark:text-emerald-300">
              INTERACTIVE NETWORKING LAB
            </span>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">
              Networking Command Simulator
            </h1>
            <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
              Pick a lab and configure Cisco routers, Layer 2 and Layer 3 Catalyst switches and
              Windows PCs from their consoles. Practise IOS modes, VLANs, trunks, inter-VLAN
              routing, routed ports and static routing with realistic command output.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap gap-3 text-xs text-muted">
            <span className="rounded-full border border-border px-4 py-2">Beginner friendly</span>
            <span className="rounded-full border border-border px-4 py-2">Routers · L2 &amp; L3 switches · PCs</span>
            <span className="rounded-full border border-border px-4 py-2">No installation required</span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
        <NetworkingTerminal />
      </section>

      <footer className="border-t border-border px-6 py-8">
        <div className="mx-auto max-w-7xl text-xs text-muted">
          © CERTPATH. All rights reserved.
        </div>
      </footer>
    </main>
  );
}

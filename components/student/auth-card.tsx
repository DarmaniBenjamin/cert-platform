import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { Backdrop } from "@/components/ui/backdrop";
import { NetworkCanvas } from "@/components/ui/network-canvas";
import { SiteFx } from "@/components/ui/site-fx";
import { HeroVideo } from "@/components/ui/hero-video";
import { heroVideo } from "@/lib/hero-video";

const POINTS = ["Cisco CLI labs that run in your browser", "Your config checked task by task", "Timed practice exams with a readiness score"];

/**
 * The frame for the sign-in, registration and password pages: the form in a glass card with a
 * light travelling round its edge and, on wide screens, a panel beside it that says what PassPath is.
 */
export function AuthCard({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  const video = heroVideo();
  return (
    <main className="relative isolate grid min-h-screen bg-background text-foreground lg:grid-cols-[1.1fr_1fr]">
      <Backdrop />
      <SiteFx />
      <aside className={`${video ? "dark text-foreground " : ""}relative hidden overflow-hidden border-r border-border lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16`}>
        {video ? (
          <div aria-hidden className="absolute inset-0 -z-10">
            <HeroVideo {...video} className="h-full w-full object-cover" />
            <div className="hero-shade absolute inset-0" />
          </div>
        ) : (
          <NetworkCanvas className="absolute inset-0 -z-10 h-full w-full" />
        )}
        <Link href="/" aria-label="PassPath home" className="inline-flex text-2xl font-semibold">
          <Logo />
        </Link>
        <div>
          <p className="rise rise-1 text-4xl font-semibold leading-[1.1] xl:text-5xl">
            Learn it by <span className="shimmer">typing it</span>.
          </p>
          <ul className="mt-8 space-y-3 text-[0.9375rem] text-muted">
            {POINTS.map((point, index) => (
              <li key={point} className={`rise rise-${index + 2} flex items-center gap-3`}>
                <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs text-emerald-600 ring-1 ring-emerald-500/30 dark:text-emerald-400">✓</span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="font-mono text-xs text-muted">R1# copy running-config startup-config</p>
      </aside>

      <div className="grid place-items-center px-4 py-10 sm:px-5 sm:py-12">
        <div className="halo rise rise-1 w-full max-w-md">
          <section className="rounded-[1.05rem] bg-surface p-6 sm:p-8">
            <Link href="/" aria-label="PassPath home" className="inline-flex text-xl font-bold tracking-tight lg:hidden">
              <Logo />
            </Link>
            <h1 className="mt-8 text-2xl font-semibold sm:text-3xl lg:mt-0">{title}</h1>
            {intro && <p className="mb-8 mt-2 text-sm text-muted">{intro}</p>}
            {!intro && <div className="mb-8" />}
            {children}
          </section>
        </div>
      </div>
    </main>
  );
}

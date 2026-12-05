import Link from "next/link";
import { LABS } from "@/lib/netsim/labs";

export const instant = false;

export default function AdminLabsPage() {
  const topics = [...new Set(LABS.map((lab) => lab.topic))];
  const ccnaCount = LABS.filter((lab) => lab.level === "CCNA").length;
  const ccnpCount = LABS.filter((lab) => lab.level === "CCNP").length;

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        <section className="relative isolate overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-[#08251b] via-[#0c3024] to-[#102b32] p-7 text-white sm:p-9">
          <div className="pointer-events-none absolute -right-20 -top-24 -z-10 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-300">Admin management</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Interactive labs</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-emerald-50/70">
            Review the networking lab library, inspect each scenario and open a lab preview.
          </p>
          <div className="mt-7 flex flex-wrap gap-3 text-xs">
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2">{LABS.length} total labs</span>
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2">{ccnaCount} CCNA</span>
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2">{ccnpCount} CCNP</span>
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2">{topics.length} topics</span>
          </div>
        </section>

        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Lab library</h2>
            <p className="mt-1 text-sm text-muted">All currently configured simulator labs.</p>
          </div>
          <span className="text-xs text-muted">Listed from the active lab definitions</span>
        </div>

        <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {LABS.map((lab) => (
            <article key={lab.id} className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-5 transition duration-200 hover:-translate-y-1 hover:border-emerald-500/40 hover:shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                  {lab.level} · {lab.topic}
                </span>
                <span className="text-xs text-muted">{lab.difficulty}</span>
              </div>
              <h3 className="mt-4 text-base font-semibold">{lab.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted">{lab.summary}</p>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted">
                <span>{lab.minutes} min · {lab.tasks.length} tasks · {lab.devices.length} devices</span>
                <Link href={`/labs/${lab.id}`} className="font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-300">
                  Preview lab →
                </Link>
              </div>
            </article>
          ))}
        </section>

        <p className="mt-8 rounded-xl border border-border bg-surface p-4 text-xs leading-6 text-muted">
          Lab scenarios and grading tasks are currently defined in the simulator source. This page provides an inventory and preview; it does not yet edit or publish lab definitions.
        </p>
      </div>
    </main>
  );
}

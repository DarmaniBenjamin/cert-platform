import Link from "next/link";
import { LABS } from "@/lib/netsim/labs";

export const instant = false;

export default function AdminLabsPage() {
  const topics = [...new Set(LABS.map((lab) => lab.topic))];
  const ccnaCount = LABS.filter((lab) => lab.level === "CCNA").length;
  const ccnpCount = LABS.filter((lab) => lab.level === "CCNP").length;

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-[83.3333rem] min-[2400px]:max-w-[120rem] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        <section className="border-b border-border pb-8">
          <p className="kicker">Admin</p>
          <h1 className="mt-4 text-4xl sm:text-5xl">Labs</h1>
          <p className="mt-3 max-w-2xl text-[0.9375rem] leading-7 text-muted">
            The simulator lab library. Open any lab to see its scenario and try it as a student would.
          </p>
          <p className="mt-5 font-mono text-xs text-muted">
            {LABS.length} labs · {ccnaCount} CCNA · {ccnpCount} CCNP · {topics.length} topics
          </p>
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
            <article key={lab.id} className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-5 transition duration-200 hover:border-emerald-500/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[0.625rem] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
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

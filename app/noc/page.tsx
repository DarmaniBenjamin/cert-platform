export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";
import { getStudent } from "@/lib/student-auth";
import { StudentShell } from "@/components/student/student-shell";
import { billingNotice, getAccess } from "@/lib/billing/access";
import { NOC_SHIFTS } from "@/lib/noc/shifts";
import { NocBadge } from "@/components/noc/noc-icon";
import { ShiftStatus } from "@/components/noc/shift-status";

export const metadata = { title: "NOC shifts" };

export default async function NocPage() {
  const student = await getStudent();
  if (!student) redirect("/login");
  return (
    <StudentShell name={student.name} emailVerified={student.emailVerified} billing={billingNotice(await getAccess(student.id))}>
      <section className="mx-auto max-w-5xl px-4 py-10">
        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[0.625rem] font-semibold tracking-widest text-emerald-600 dark:text-emerald-300">
          JOB-READY
        </span>
        <h1 className="mt-5 flex items-center gap-3 text-4xl font-semibold tracking-tight">
          <NocBadge size="lg" ring={false} />
          NOC shift simulator
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
          Labs teach you to build a network. A shift teaches you to keep one running. Watch live monitoring, work the tickets that alerts open, investigate and fix from the
          console, escalate what isn&apos;t yours to fix, and get a debrief at the end, the way a real network operations centre works.
        </p>
        <h2 className="mt-10 text-lg font-semibold">Week 1 at Harbour & Pine Market</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
          Take the nights in order. Monday is fully guided, and each night after that is a little bigger, with a little less help, until Friday, when you&apos;re on your own.
          Nothing before Friday is a race: take your time and get comfortable with the commands.
        </p>
        <ol className="mt-6 space-y-3">
          {NOC_SHIFTS.map((shift, index) => (
            <li key={shift.id}>
              <Link
                href={`/noc/${shift.id}`}
                className="group grid gap-3 rounded-2xl border border-border bg-surface p-5 transition hover:border-emerald-500 sm:grid-cols-[6.5rem_minmax(0,1fr)_auto] sm:items-center"
              >
                <div>
                  <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">Day {shift.series?.day ?? index + 1}</p>
                  <p className="text-base font-semibold">{shift.series?.label}</p>
                </div>
                <div className="min-w-0">
                  <p className="font-semibold first-letter:uppercase">{shift.title.replace(/^[A-Za-z]+( night)?: /, "")}</p>
                  <p className="mt-1 text-sm leading-6 text-muted">{shift.series?.blurb}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end">
                  <span className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <ShiftStatus id={shift.id} />
                    <span className="rounded-full border border-border px-2.5 py-1 text-[0.625rem] font-semibold uppercase tracking-wider text-muted">{shift.series?.help}</span>
                  </span>
                  <span className="text-sm font-semibold text-emerald-600 group-hover:underline dark:text-emerald-300">
                    {index === 0 ? "Start here →" : `${shift.incidents.length} ticket${shift.incidents.length === 1 ? "" : "s"} →`}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-6 rounded-2xl border border-dashed border-border p-5 text-sm leading-6 text-muted">More weeks are on the way: a hospital, a school and a CCNP-level ISP night.</p>
      </section>
    </StudentShell>
  );
}

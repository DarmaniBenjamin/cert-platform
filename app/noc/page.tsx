export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";
import { getStudent } from "@/lib/student-auth";
import { StudentShell } from "@/components/student/student-shell";
import { billingNotice, getAccess } from "@/lib/billing/access";
import { NOC_SHIFTS } from "@/lib/noc/shifts";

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
        <h1 className="mt-5 text-4xl font-semibold tracking-tight">NOC shift simulator</h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
          Labs teach you to build a network. A shift teaches you to keep one running. Watch live monitoring, work the tickets that alerts open, investigate and fix from the
          console, escalate what isn&apos;t yours to fix, and get a debrief at the end, the way a real network operations centre works.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {NOC_SHIFTS.map((shift, index) => (
            <Link key={shift.id} href={`/noc/${shift.id}`} className="group rounded-2xl border border-border bg-surface p-5 transition hover:border-emerald-500">
              <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Shift {index + 1} · {shift.company}
              </p>
              <p className="mt-2 text-lg font-semibold">{shift.title}</p>
              <p className="mt-2 text-sm leading-6 text-muted">{shift.intro.story[shift.intro.story.length - 1]}</p>
              <p className="mt-4 text-sm font-semibold text-emerald-600 group-hover:underline dark:text-emerald-300">
                {shift.incidents.length} incidents · about 25 minutes · Start →
              </p>
            </Link>
          ))}
          <div className="rounded-2xl border border-dashed border-border p-5 text-sm leading-6 text-muted">More shifts are on the way: a hospital, a school and a CCNP-level ISP night.</div>
        </div>
      </section>
    </StudentShell>
  );
}

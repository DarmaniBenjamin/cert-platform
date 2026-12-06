export const instant = false;

import Link from "next/link";
import { LABS } from "@/lib/netsim/labs";
import { getStudent } from "@/lib/student-auth";
import { prisma } from "@/lib/prisma";
import { LabCatalog } from "@/components/labs/lab-catalog";
import { getAccess, openLabs } from "@/lib/billing/access";

export default async function StudentLabsPage() {
  const student = await getStudent();
  if (!student) return null;

  const completed = await prisma.labProgress.findMany({
    where: { studentId: student.id },
    select: { labId: true },
  });

  const completedIds = completed.map((item) => item.labId);
  const access = await getAccess(student.id);
  const open = await openLabs(access);
  const openIds = open === "all" ? null : [...open];
  // While billing is on, the labs a free trial includes get a badge.
  const freeIds = access.billingOn ? [...((await openLabs({ ...access, level: "trial" })) as Set<string>)] : [];

  return (
    <div className="mx-auto max-w-7xl">
      <section className="border-b border-border bg-surface px-6 py-10">
        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[10px] font-semibold tracking-widest text-emerald-600 dark:text-emerald-300">
          HANDS-ON LABS
        </span>

        <h1 className="mt-5 text-4xl font-semibold tracking-tight">
          Networking labs
        </h1>

        <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
          Configure Cisco routers, Layer 2 and Layer 3 switches and PCs from
          their consoles. Each lab is graded against the live network, and
          finishing every task earns you the lab&apos;s flag.
        </p>
      </section>

      <section className="py-8">
        <Link
          href="/drills"
          className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 transition hover:border-emerald-500"
        >
          <div>
            <p className="text-[10px] font-semibold tracking-widest text-emerald-500">
              DRILLS
            </p>
            <p className="mt-1 text-base font-semibold">
              Subnetting &amp; IPv6 EUI-64 drills
            </p>
            <p className="mt-1 text-sm text-muted">
              Unlimited exam-style questions with instant marking and worked answers.
            </p>
          </div>
          <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-300">
            Start drilling →
          </span>
        </Link>

        <div className="mb-6 text-sm text-muted">
          {completedIds.length}/{LABS.length} labs completed
        </div>

        <LabCatalog completedIds={completedIds} openIds={openIds} freeIds={freeIds} />
      </section>
    </div>
  );
}

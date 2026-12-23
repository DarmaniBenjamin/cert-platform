export const instant = false;

import { NocIcon } from "@/components/noc/noc-icon";
import Link from "next/link";
import { getStudent } from "@/lib/student-auth";
import { prisma } from "@/lib/prisma";
import { LabCatalog } from "@/components/labs/lab-catalog";
import { getAccess, openLabs } from "@/lib/billing/access";
import { getActiveCourse, labIdsForCourse } from "@/lib/active-course";
import { CourseSwitcher } from "@/components/student/course-switcher";
import { LABS } from "@/lib/netsim/labs";
import { labCard } from "@/lib/netsim/lab-tags";

export default async function StudentLabsPage() {
  const student = await getStudent();
  if (!student) return null;

  const completed = await prisma.labProgress.findMany({
    where: { studentId: student.id },
    select: { labId: true },
  });

  // Only the labs for the course the student is studying.
  const { active, courses } = await getActiveCourse(student.id);
  const labIds = active ? await labIdsForCourse(active) : [];
  const completedIds = completed.map((item) => item.labId).filter((id) => labIds.includes(id));
  const access = await getAccess(student.id);
  const open = await openLabs(access);
  const openIds = open === "all" ? null : [...open];
  // While billing is on, the labs a free trial includes get a badge.
  const freeIds = access.billingOn ? [...((await openLabs({ ...access, level: "trial" })) as Set<string>)] : [];

  return (
    <div className="mx-auto max-w-7xl">
      <section className="border-b border-border bg-surface px-6 py-10">
        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[0.625rem] font-semibold tracking-widest text-emerald-600 dark:text-emerald-300">
          HANDS-ON LABS
        </span>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-4xl font-semibold tracking-tight">
            {active ? `${active.name} labs` : "Labs"}
          </h1>
          <CourseSwitcher courses={courses.map(({ id, name }) => ({ id, name }))} activeId={active?.id ?? null} />
        </div>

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
            <p className="text-[0.625rem] font-semibold tracking-widest text-emerald-500">
              DRILLS
            </p>
            <p className="mt-1 text-base font-semibold">
              Subnetting, IPv6 &amp; domain drills
            </p>
            <p className="mt-1 text-sm text-muted">
              Unlimited exam-style questions with instant marking and worked answers.
            </p>
          </div>
          <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-300">
            Start drilling →
          </span>
        </Link>

        <Link
          href="/noc"
          className="mb-8 -mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-500/30 bg-violet-500/5 p-5 transition hover:border-violet-500"
        >
          <div className="flex min-w-0 flex-1 basis-72 items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm">
              <NocIcon className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[0.625rem] font-semibold tracking-widest text-violet-500">NEW · NOC SHIFT SIMULATOR</p>
              <p className="mt-1 text-base font-semibold">Work a real night in a network operations centre</p>
              <p className="mt-1 text-sm text-muted">Live monitoring, alerts, tickets and outages to fix or escalate, then a debrief on how you did.</p>
            </div>
          </div>
          <span className="text-sm font-semibold text-violet-600 dark:text-violet-300">Start a shift →</span>
        </Link>

        <Link
          href="/dashboard/remote-lab"
          className="mb-8 -mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-5 transition hover:border-sky-500"
        >
          <div>
            <p className="text-[0.625rem] font-semibold tracking-widest text-sky-500">REMOTE LAB</p>
            <p className="mt-1 text-base font-semibold">Use your own computer</p>
            <p className="mt-1 text-sm text-muted">Run a lab on our server and reach it with PuTTY, Python, Ansible, RESTCONF or a VPN.</p>
          </div>
          <span className="text-sm font-semibold text-sky-600 dark:text-sky-300">Open remote lab →</span>
        </Link>

        <LabCatalog labs={LABS.filter((lab) => labIds.includes(lab.id)).map(labCard)} completedIds={completedIds} openIds={openIds} freeIds={freeIds} />
      </section>
    </div>
  );
}

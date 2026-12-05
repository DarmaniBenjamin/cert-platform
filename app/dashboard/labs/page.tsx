export const instant = false;

import Link from "next/link";
import { LABS } from "@/lib/netsim/labs";
import { getStudent } from "@/lib/student-auth";
import { prisma } from "@/lib/prisma";

export default async function StudentLabsPage() {
  const student = await getStudent();
  if (!student) return null;
  const completed = await prisma.labProgress.findMany({ where: { studentId: student.id }, select: { labId: true } });
  const done = new Set(completed.map((item) => item.labId));

  return <div className="mx-auto max-w-6xl"><h1 className="text-3xl font-semibold">Networking labs</h1><p className="mt-2 text-muted">Hands-on practice using the CERTPATH network simulator.</p>
    <p className="mt-5 text-sm text-muted">{done.size} of {LABS.length} labs completed</p>
    <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{LABS.map((lab) => <article key={lab.id} className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-3"><span className="text-xs uppercase tracking-widest text-emerald-500">{lab.level}</span>{done.has(lab.id) && <span className="text-xs text-emerald-500">Completed</span>}</div>
      <h2 className="mt-3 font-semibold">{lab.title}</h2><p className="mt-2 text-sm text-muted">{lab.summary}</p>
      <Link href={`/labs/${lab.id}`} className="mt-5 inline-block text-sm font-semibold text-emerald-500">Open lab →</Link>
    </article>)}</div>
  </div>;
}

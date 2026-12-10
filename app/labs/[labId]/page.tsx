export const instant = false;

import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { LabWorkspace } from "@/components/labs/lab-workspace";
import { getStudent } from "@/lib/student-auth";
import { StudentShell } from "@/components/student/student-shell";
import { LABS, findLab } from "@/lib/netsim/labs";
import { billingNotice, canUseLab, getAccess, lockFor } from "@/lib/billing/access";
import { LockedPanel } from "@/components/billing/locked-panel";
import { loadLabSave } from "@/lib/labs/save";

type PageProps = {
  params: Promise<{ labId: string }>;
};

export function generateStaticParams() {
  return LABS.map((lab) => ({ labId: lab.id }));
}

export async function generateMetadata({ params }: PageProps) {
  const { labId } = await params;
  const lab = findLab(labId);
  return { title: lab ? `${lab.title} · Lab` : "Lab not found" };
}

async function LabContent({ params, studentId }: PageProps & { studentId: string }) {
  const { labId } = await params;
  const lab = findLab(labId);
  if (!lab) notFound();
  const access = await getAccess(studentId);
  if (!(await canUseLab(access, labId))) {
    return (
      <div className="mx-auto max-w-2xl py-6">
        <LockedPanel lock={lockFor(access, true)} title={lab.title} />
      </div>
    );
  }
  // The student's saved work, so the lab carries on where they left off.
  return <LabWorkspace labId={labId} owner={studentId} serverSaved={await loadLabSave(studentId, labId)} />;
}

export default async function LabPage({ params }: PageProps) {
  const student = await getStudent();
  if (!student) redirect("/login");
  return (
    <StudentShell name={student.name} emailVerified={student.emailVerified} billing={billingNotice(await getAccess(student.id))}>
      <section className="mx-auto max-w-[83.3333rem] min-[2400px]:max-w-[120rem]">
        <Suspense fallback={<p className="py-20 text-center text-sm text-muted">Loading lab…</p>}>
          <LabContent params={params} studentId={student.id} />
        </Suspense>
      </section>
    </StudentShell>
  );
}

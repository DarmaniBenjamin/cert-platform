export const instant = false;

import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { LabWorkspace } from "@/components/labs/lab-workspace";
import { getStudent } from "@/lib/student-auth";
import { StudentShell } from "@/components/student/student-shell";
import { LABS, findLab } from "@/lib/netsim/labs";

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

async function LabContent({ params }: PageProps) {
  const { labId } = await params;
  if (!findLab(labId)) notFound();
  return <LabWorkspace labId={labId} />;
}

export default async function LabPage({ params }: PageProps) {
  const student = await getStudent();
  if (!student) redirect("/login");
  return (
    <StudentShell name={student.name} email={student.email} emailVerified={student.emailVerified}>
      <section className="mx-auto max-w-[1500px]">
        <Suspense fallback={<p className="py-20 text-center text-sm text-muted">Loading lab…</p>}>
          <LabContent params={params} />
        </Suspense>
      </section>
    </StudentShell>
  );
}

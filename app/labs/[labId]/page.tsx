import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/ui/site-header";
import { LabWorkspace } from "@/components/labs/lab-workspace";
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

export default function LabPage({ params }: PageProps) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <section className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
        <Suspense fallback={<p className="py-20 text-center text-sm text-muted">Loading lab…</p>}>
          <LabContent params={params} />
        </Suspense>
      </section>
    </main>
  );
}

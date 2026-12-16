import { getStudent } from "@/lib/student-auth";
import { getAccess, openLabs } from "@/lib/billing/access";
import { getActiveCourse, labIdsForCourse } from "@/lib/active-course";
import { AUTOMATION_LABS } from "@/lib/netsim/automation-labs";
import { LABS } from "@/lib/netsim/labs";
import { RemoteLab } from "@/components/student/remote-lab";

export const instant = false;

export default async function RemoteLabPage() {
  const student = await getStudent();
  if (!student) return null;

  // The automation network, then the labs of the course the student is studying that are open to them.
  const access = await getAccess(student.id);
  const open = await openLabs(access);
  const { active } = await getActiveCourse(student.id);
  const courseLabs = active ? await labIdsForCourse(active) : [];
  const options = [
    ...(access.level !== "none" ? AUTOMATION_LABS.map((lab) => ({ id: lab.id, title: lab.title, summary: lab.summary, kind: "automation" as const })) : []),
    ...LABS.filter((lab) => courseLabs.includes(lab.id) && (open === "all" || open.has(lab.id)) && lab.devices.filter((device) => device.model !== "pc").length <= 10 && !lab.devices.some((device) => ["9800", "ap", "laptop", "phone"].includes(device.model))).map((lab) => ({
      id: lab.id,
      title: lab.title,
      summary: lab.summary,
      kind: "lab" as const,
    })),
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <section className="border-b border-border bg-surface px-6 py-10">
        <span className="rounded-full border border-sky-500/20 bg-sky-500/5 px-3 py-1.5 text-[0.625rem] font-semibold tracking-widest text-sky-600 dark:text-sky-300">REMOTE LAB</span>
        <h1 className="mt-5 text-4xl font-semibold tracking-tight">Use your own computer</h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
          Start a lab on PassPath&apos;s server and connect to its routers and switches from your own computer: SSH from PuTTY or a terminal, Python scripts with Netmiko, RESTCONF with curl or requests, Ansible, or a WireGuard VPN, exactly as you would on a real network.
        </p>
      </section>
      <section className="px-6 py-8">
        {options.length ? <RemoteLab options={options} /> : <p className="text-sm text-muted">Remote labs come with a plan or a free trial. Open Billing to start one.</p>}
      </section>
    </div>
  );
}

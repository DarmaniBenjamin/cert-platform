import Link from "next/link";
import { DrillTrainer } from "@/components/drills/drill-trainer";
import { StudentFrame } from "@/components/student/student-frame";
import { redirect } from "next/navigation";
import { getStudent } from "@/lib/student-auth";

export const instant = false;

export const metadata = {
  title: "Subnetting, IPv6 and domain drills",
  description: "Unlimited subnetting, IPv6 EUI-64 and collision and broadcast domain practice questions with instant feedback, for beginners through the CCNA.",
};

export default async function DrillsPage() {
  // Practice is for signed-in students, like the labs.
  if (!(await getStudent())) redirect("/login");
  return (
    <StudentFrame>
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard/labs" className="text-xs text-muted transition hover:text-primary">
          ← Labs
        </Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Subnetting, IPv6 &amp; domain drills</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">
          The exam expects these to be instant. Answer random questions until you can get {20} in a row without a
          mistake.
        </p>
        <div className="mt-8">
          <DrillTrainer />
        </div>
      </div>
    </StudentFrame>
  );
}

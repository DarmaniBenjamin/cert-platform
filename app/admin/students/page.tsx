import { prisma } from "@/lib/prisma";
import { io } from "next/cache";
import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-auth";
import { StudentTable, type StudentRow } from "@/components/admin/student-table";
import { InviteTester } from "@/components/admin/invite-tester";
import { NO_PASSWORD_YET } from "@/lib/student-auth";

export const instant = false;

type Props = { searchParams: Promise<{ show?: string }> };

export default async function AdminStudentsPage({ searchParams }: Props) {
  await requireAdminPage();
  const showDeactivated = (await searchParams).show === "deactivated";
  // Database reads happen per request (Prisma reads the clock), not at build time.
  await io();
  const allStudents = await prisma.student.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          enrollments: true,
          lessonProgress: true,
          lessonActivity: true,
          labProgress: true,
          attempts: true,
        },
      },
      enrollments: {
        select: {
          course: { select: { name: true, slug: true } },
        },
      },
    },
  });

  const activeStudents = allStudents.filter((student) => !student.deactivatedAt);
  const deactivatedStudents = allStudents.filter((student) => student.deactivatedAt);
  // Totals describe active students; deactivated accounts have their own tab.
  const students = activeStudents;
  const listed = showDeactivated ? deactivatedStudents : activeStudents;
  const rows: StudentRow[] = listed.map((student) => ({
    id: student.id,
    name: student.name,
    email: student.email,
    registered: student.createdAt.toLocaleDateString(),
    deactivatedAt: student.deactivatedAt ? student.deactivatedAt.toLocaleDateString() : null,
    invited: student.passwordHash === NO_PASSWORD_YET,
    courses: student.enrollments.map(({ course }) => course.name),
    counts: {
      enrollments: student._count.enrollments,
      lessons: student._count.lessonProgress,
      lessonActivity: student._count.lessonActivity,
      labs: student._count.labProgress,
      attempts: student._count.attempts,
    },
  }));

  const auditEntries = await prisma.adminAuditLog.findMany({
    where: { targetType: "student" },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  const totalEnrollments = students.reduce(
    (sum, student) => sum + student._count.enrollments,
    0
  );

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10">
        <div>
          <p className="kicker">
            Admin management
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Students</h1>
          <p className="mt-3 text-sm text-muted">
            View registered students, their course enrollments and learning activity.
          </p>
        </div>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-sm text-muted">Active students</p>
            <p className="mt-3 text-3xl font-bold">{students.length}</p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-sm text-muted">Course enrollments</p>
            <p className="mt-3 text-3xl font-bold">{totalEnrollments}</p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-sm text-muted">Lessons completed</p>
            <p className="mt-3 text-3xl font-bold">
              {students.reduce((sum, student) => sum + student._count.lessonProgress, 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-sm text-muted">Labs completed</p>
            <p className="mt-3 text-3xl font-bold">
              {students.reduce((sum, student) => sum + student._count.labProgress, 0)}
            </p>
          </div>
        </section>

        <InviteTester />

        <section className="mt-10 overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border px-6 py-5">
            <div>
              <h2 className="font-semibold">{showDeactivated ? "Deactivated students" : "Active students"}</h2>
              <p className="mt-1 text-xs text-muted">
                {showDeactivated
                  ? "These students can't sign in. Their records are kept until you reactivate or delete them."
                  : "Student accounts are listed newest first."}
              </p>
            </div>
            <nav className="flex gap-2 text-xs font-medium" aria-label="Student status">
              <Link
                href="/admin/students"
                aria-current={showDeactivated ? undefined : "page"}
                className={`rounded-full border px-4 py-2 transition ${showDeactivated ? "border-border text-muted hover:border-emerald-500/50" : "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"}`}
              >
                Active ({activeStudents.length})
              </Link>
              <Link
                href="/admin/students?show=deactivated"
                aria-current={showDeactivated ? "page" : undefined}
                className={`rounded-full border px-4 py-2 transition ${showDeactivated ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400" : "border-border text-muted hover:border-amber-500/50"}`}
              >
                Deactivated ({deactivatedStudents.length})
              </Link>
            </nav>
          </div>

          <StudentTable
            students={rows}
            empty={
              showDeactivated
                ? { title: "No deactivated students", text: "Students you deactivate will appear here." }
                : { title: "No active students", text: "Student accounts will appear here after someone completes registration." }
            }
          />
        </section>

        <section className="mt-10 rounded-2xl border border-border bg-surface">
          <div className="border-b border-border px-6 py-5">
            <h2 className="font-semibold">Recent student account changes</h2>
            <p className="mt-1 text-xs text-muted">Audit log of invites, deactivations, reactivations and deletions.</p>
          </div>
          {auditEntries.length === 0 ? (
            <p className="px-6 py-8 text-sm text-muted">No account changes yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {auditEntries.map((entry) => (
                <li key={entry.id} className="px-6 py-4 text-sm">
                  <p>{entry.summary}</p>
                  <p className="mt-1 text-xs text-muted">
                    {entry.createdAt.toLocaleString()} · by {entry.adminEmail}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-6">
          <Link href="/admin" className="text-sm font-medium text-emerald-600 hover:text-emerald-500 dark:text-emerald-400">
            ← Back to admin
          </Link>
        </div>
      </div>
    </main>
  );
}

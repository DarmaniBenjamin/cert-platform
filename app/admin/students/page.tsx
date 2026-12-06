import { prisma } from "@/lib/prisma";
import { io } from "next/cache";
import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-auth";

export const instant = false;

export default async function AdminStudentsPage() {
  await requireAdminPage();
  // Database reads happen per request (Prisma reads the clock), not at build time.
  await io();
  const students = await prisma.student.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          enrollments: true,
          lessonProgress: true,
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

  const totalEnrollments = students.reduce(
    (sum, student) => sum + student._count.enrollments,
    0
  );

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">
            Admin management
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Students</h1>
          <p className="mt-3 text-sm text-muted">
            View registered students, their course enrollments and learning activity.
          </p>
        </div>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-sm text-muted">Registered students</p>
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

        <section className="mt-10 overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="border-b border-border px-6 py-5">
            <h2 className="font-semibold">All students</h2>
            <p className="mt-1 text-xs text-muted">
              Student accounts are listed newest first.
            </p>
          </div>

          {students.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <h3 className="text-lg font-semibold">No students registered yet</h3>
              <p className="mt-2 text-sm text-muted">
                Student accounts will appear here after someone completes registration.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left">
                <thead className="border-b border-border bg-background/50">
                  <tr className="text-xs text-muted">
                    <th className="px-6 py-4 font-medium">Student</th>
                    <th className="px-6 py-4 font-medium">Registered</th>
                    <th className="px-6 py-4 font-medium">Courses</th>
                    <th className="px-6 py-4 font-medium">Lessons</th>
                    <th className="px-6 py-4 font-medium">Labs</th>
                    <th className="px-6 py-4 font-medium">Exams</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {students.map((student) => (
                    <tr key={student.id} className="align-top transition hover:bg-background/50">
                      <td className="px-6 py-5">
                        <p className="font-semibold">{student.name}</p>
                        <p className="mt-1 text-xs text-muted">{student.email}</p>
                      </td>
                      <td className="px-6 py-5 text-sm text-muted">
                        {student.createdAt.toLocaleDateString()}
                      </td>
                      <td className="px-6 py-5">
                        <p className="text-sm font-medium">{student._count.enrollments}</p>
                        {student.enrollments.length > 0 && (
                          <ul className="mt-2 space-y-1 text-xs text-muted">
                            {student.enrollments.map(({ course }) => (
                              <li key={course.slug}>{course.name}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="px-6 py-5 text-sm">{student._count.lessonProgress}</td>
                      <td className="px-6 py-5 text-sm">{student._count.labProgress}</td>
                      <td className="px-6 py-5 text-sm">{student._count.attempts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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


import Link from "next/link";
import { DeleteContentButton } from "@/components/admin/delete-content-button";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin-auth";

export const instant = false;

export default async function AdminCoursesPage() {
  await requireAdminPage();
  // Database reads happen per request (Prisma reads the clock), not at build time.
  await io();
  const courses = await prisma.course.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { modules: true, questions: true },
      },
    },
  });

  const published = courses.filter((course) => course.isPublished).length;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">
              Admin management
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">Courses</h1>
            <p className="mt-3 text-sm text-muted">
              Create, manage and organize your certification programs.
            </p>
          </div>

          <Link
            href="/admin/courses/new"
            className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            + Create course
          </Link>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-sm text-muted">Total courses</p>
            <p className="mt-3 text-3xl font-bold">{courses.length}</p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-sm text-muted">Published</p>
            <p className="mt-3 text-3xl font-bold">{published}</p>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-sm text-muted">Drafts</p>
            <p className="mt-3 text-3xl font-bold">
              {courses.length - published}
            </p>
          </div>
        </div>

        <section className="mt-10 overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="border-b border-border px-6 py-5">
            <h2 className="font-semibold">All courses</h2>
            <p className="mt-1 text-xs text-muted">
              Courses stored in your database
            </p>
          </div>

          {courses.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <h3 className="text-lg font-semibold">No courses yet</h3>
              <p className="mt-2 text-sm text-muted">
                Create your first certification course to get started.
              </p>
              <Link
                href="/admin/courses/new"
                className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
              >
                Create your first course
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left">
                <thead className="border-b border-border bg-background/50">
                  <tr className="text-xs text-muted">
                    <th className="px-6 py-4 font-medium">Course</th>
                    <th className="px-6 py-4 font-medium">Category</th>
                    <th className="px-6 py-4 font-medium">Level</th>
                    <th className="px-6 py-4 font-medium">Modules</th>
                    <th className="px-6 py-4 font-medium">Questions</th>
                    <th className="px-6 py-4 font-medium">Price</th>
                    <th className="px-6 py-4 font-medium">Status</th>
                    <th className="px-6 py-4 font-medium">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-border">
                  {courses.map((course) => (
                    <tr key={course.id} className="transition hover:bg-background/50">
                      <td className="px-6 py-5">
                        <p className="font-semibold">{course.name}</p>
                        <p className="mt-1 text-xs text-muted">
                          {course.fullName}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          /{course.slug}
                        </p>
                      </td>
                      <td className="px-6 py-5 text-sm text-muted">
                        {course.category}
                      </td>
                      <td className="px-6 py-5 text-sm text-muted">
                        {course.level}
                      </td>
                      <td className="px-6 py-5 text-sm">
                        {course._count.modules}
                      </td>
                      <td className="px-6 py-5 text-sm">
                        {course._count.questions}
                      </td>
                      <td className="px-6 py-5 text-sm">
                        ${course.price.toFixed(2)}
                      </td>
                      <td className="px-6 py-5">
                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                          course.isPublished
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }`}>
                          {course.isPublished ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className="px-6 py-5">
                        <Link
                          href={`/admin/courses/${course.id}`}
                          className="text-sm font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                        >
                          Manage →
                        </Link>
                        <div className="mt-3">
                          <DeleteContentButton
                            endpoint={`/api/admin/courses/${course.id}`}
                            confirmMessage={`Delete course "${course.name}"?`}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

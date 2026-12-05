import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ModuleManager } from "@/components/admin/module-manager";
import { CourseAdminNav } from "@/components/admin/course-admin-nav";
import { CoursePublicationControl } from "@/components/admin/course-publication-control";

export const instant = false;

export default async function AdminCourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      modules: {
        orderBy: { position: "asc" },
        include: {
          _count: {
            select: { lessons: true },
          },
        },
      },
    },
  });

  if (!course) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10">
        <Link
          href="/admin/courses"
          className="text-sm text-muted transition hover:text-primary"
        >
          ← Back to courses
        </Link>

        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">
            Course editor
          </p>

          <h1 className="mt-3 text-3xl font-bold tracking-tight">
            {course.name}
          </h1>

          <p className="mt-2 text-sm text-muted">
            {course.fullName}
          </p>

          <div className="mt-5 flex flex-wrap gap-3 text-xs text-muted">
            <span className="rounded-full border border-border px-3 py-1.5">
              {course.provider}
            </span>
            <span className="rounded-full border border-border px-3 py-1.5">
              {course.category}
            </span>
            <span className="rounded-full border border-border px-3 py-1.5">
              {course.level}
            </span>
            <span className="rounded-full border border-border px-3 py-1.5">
              {course.isPublished ? "Published" : "Draft"}
            </span>
          </div>
        </div>

        <CourseAdminNav courseId={course.id} active="overview" />

        <CoursePublicationControl
          courseId={course.id}
          initialIsPublished={course.isPublished}
        />

        <ModuleManager
          courseId={course.id}
          initialModules={course.modules}
        />
      </div>
    </main>
  );
}

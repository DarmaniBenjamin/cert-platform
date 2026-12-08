import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ModuleManager } from "@/components/admin/module-manager";
import { CourseAdminNav } from "@/components/admin/course-admin-nav";
import { CoursePublicationControl } from "@/components/admin/course-publication-control";
import { requireAdminPage } from "@/lib/admin-auth";
import { CourseDetailsForm } from "@/components/admin/course-details-form";

export const instant = false;

export default async function AdminCourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  await requireAdminPage();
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

  const [draftLessons, draftAssessments] = await Promise.all([
    prisma.lesson.count({ where: { isPublished: false, module: { courseId } } }),
    prisma.assessment.count({ where: { courseId, isPublished: false, questions: { some: {} } } }),
  ]);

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
          <p className="kicker">
            Course editor
          </p>

          <h1 className="mt-3 text-3xl font-bold tracking-tight">
            {course.name}
          </h1>

          <p className="mt-2 text-sm text-muted">
            {course.fullName}
          </p>

          <div className="mt-5 flex flex-wrap gap-3 text-xs text-muted">
            <span className="rounded-md border border-border px-3 py-1.5">
              {course.provider}
            </span>
            <span className="rounded-md border border-border px-3 py-1.5">
              {course.category}
            </span>
            <span className="rounded-md border border-border px-3 py-1.5">
              {course.level}
            </span>
            <span className="rounded-md border border-border px-3 py-1.5">
              {course.isPublished ? "Published" : "Draft"}
            </span>
          </div>
        </div>

        <CourseAdminNav courseId={course.id} active="overview" />

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/admin/courses/${course.id}/preview`}
            className="inline-flex rounded-full border border-emerald-500/40 px-5 py-2.5 text-sm font-semibold text-emerald-600 transition hover:bg-emerald-500/10 dark:text-emerald-400"
          >
            Preview student experience →
          </Link>
          {/* A plain link: the browser downloads the file. Import it on another server from Admin → Import. */}
          <a
            href={`/api/admin/courses/${course.id}/export`}
            download
            className="inline-flex rounded-md border border-border px-5 py-2.5 text-sm font-semibold transition hover:bg-surface"
          >
            Download course file
          </a>
        </div>

        <CoursePublicationControl
          courseId={course.id}
          courseSlug={course.slug}
          initialIsPublished={course.isPublished}
          draftLessons={draftLessons}
          draftAssessments={draftAssessments}
        />

        <CourseDetailsForm
          courseId={course.id}
          initial={{
            name: course.name,
            fullName: course.fullName,
            slug: course.slug,
            provider: course.provider,
            category: course.category,
            level: course.level,
            description: course.description,
            imageUrl: course.imageUrl ?? "",
          }}
        />

        <ModuleManager
          courseId={course.id}
          initialModules={course.modules}
        />
      </div>
    </main>
  );
}

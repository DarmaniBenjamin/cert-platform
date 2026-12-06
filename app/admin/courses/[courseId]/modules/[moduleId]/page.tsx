
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { LessonManager } from "@/components/admin/lesson-manager";
import { requireAdminPage } from "@/lib/admin-auth";

export const instant = false;

export default async function AdminModuleDetailPage({
  params,
}: {
  params: Promise<{ courseId: string; moduleId: string }>;
}) {
  await requireAdminPage();
  const { courseId, moduleId } = await params;

  const courseModule = await prisma.module.findFirst({
    where: {
      id: moduleId,
      courseId,
    },
    include: {
      course: true,
      lessons: {
        orderBy: { position: "asc" },
      },
    },
  });

  if (!courseModule) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10">
        <Link
          href={`/admin/courses/${courseId}`}
          className="text-sm text-muted transition hover:text-primary"
        >
          ← Back to {courseModule.course.name}
        </Link>

        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">
            Module editor
          </p>

          <h1 className="mt-3 text-3xl font-bold tracking-tight">
            {courseModule.title}
          </h1>

          <p className="mt-3 text-sm text-muted">
            {courseModule.description || "Add lessons to this courseModule."}
          </p>

          <p className="mt-3 text-xs text-muted">
            Course: {courseModule.course.name}
          </p>
        </div>

        <LessonManager
          courseId={courseId}
          moduleId={courseModule.id}
          initialLessons={courseModule.lessons}
        />
      </div>
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CourseAdminNav } from "@/components/admin/course-admin-nav";
import { ObjectiveManager } from "@/components/admin/objective-manager";
import { requireAdminPage } from "@/lib/admin-auth";

export const instant = false;

export default async function CourseObjectivesPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  await requireAdminPage();
  const { courseId } = await params;
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      name: true,
      objectives: { orderBy: { position: "asc" }, include: { _count: { select: { lessons: true, questions: true } } } },
    },
  });

  if (!course) notFound();

  return (
    <main className="min-h-screen bg-background px-6 py-10 text-foreground lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link href="/admin/courses" className="text-sm text-muted hover:text-foreground">
          ← Back to courses
        </Link>

        <div className="mt-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            {course.name} · Content management
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Certification Objectives</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">
            Maintain the official certification objectives in their published exam order.
            This list is independent of your modules, lessons and questions.
          </p>
        </div>

        <CourseAdminNav courseId={course.id} active="objectives" />
        <div className="mt-8">
          <ObjectiveManager courseId={course.id} initialObjectives={course.objectives} />
        </div>
      </div>
    </main>
  );
}

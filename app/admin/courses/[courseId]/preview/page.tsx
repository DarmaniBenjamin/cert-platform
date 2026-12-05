import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { LessonWorkspace } from "@/components/learning/lesson-workspace";

export const instant = false;

export default async function CoursePreviewPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      name: true, fullName: true, slug: true, isPublished: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          id: true, title: true, position: true,
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true, title: true, description: true,
              content: true, position: true,
            },
          },
        },
      },
    },
  });

  if (!course) notFound();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="border-b border-amber-500/30 bg-amber-500/10 px-6 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">
            ADMIN PREVIEW · {course.isPublished ? "This course is published" : "Draft course — students cannot see this"}
          </p>
          <Link href={`/admin/courses/${courseId}`} className="text-sm font-semibold text-foreground underline underline-offset-4">
            Back to course editor
          </Link>
        </div>
      </div>
      <LessonWorkspace
        courseSlug={course.slug}
        previewBackHref={`/admin/courses/${courseId}`}
        courseName={course.name}
        courseFullName={course.fullName}
        modules={course.modules}
        previewMode
      />
    </main>
  );
}

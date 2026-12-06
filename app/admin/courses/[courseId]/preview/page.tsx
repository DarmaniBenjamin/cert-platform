import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { toClientLesson } from "@/lib/lessons/content";
import { LessonWorkspace } from "@/components/learning/lesson-workspace";
import { requireAdminPage } from "@/lib/admin-auth";
import { toQuiz } from "@/lib/lessons/quiz";

export const instant = false;

export default async function CoursePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  await requireAdminPage();
  const { courseId } = await params;
  // ?lesson=<id> opens the preview at a specific lesson (used by the lesson editor).
  const { lesson: previewLessonId } = await searchParams;
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      name: true, fullName: true, slug: true, isPublished: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          id: true, title: true, position: true,
          assessments: {
            where: { type: "PRACTICE" },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { id: true, title: true, questionCount: true, _count: { select: { questions: true } } },
          },
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true, title: true, description: true,
              content: true, position: true,
              contentFormat: true, labId: true, labObjectives: true, labTasks: true,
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
        modules={course.modules.map(({ assessments, ...module }) => ({ ...module, quiz: toQuiz(assessments[0]), lessons: module.lessons.map(toClientLesson) }))}
        initialLastLessonId={typeof previewLessonId === "string" ? previewLessonId : null}
        previewMode
      />
    </main>
  );
}

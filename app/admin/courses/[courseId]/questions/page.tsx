import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { QuestionManager } from "@/components/admin/question-manager";
import { CourseAdminNav } from "@/components/admin/course-admin-nav";
import { requireAdminPage } from "@/lib/admin-auth";

export const instant = false;

export default async function CourseQuestionsPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  await requireAdminPage();
  const { courseId } = await params;

  const [course, questions] = await Promise.all([
    prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        name: true,
        modules: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            title: true,
            lessons: {
              orderBy: { position: "asc" },
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
      },
    }),

    prisma.question.findMany({
      where: { courseId },
      orderBy: { createdAt: "desc" },
      include: {
        options: true,
        course: {
          select: { name: true },
        },
        lesson: {
          select: { title: true, moduleId: true },
        },
      },
    }),
  ]);

  if (!course) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-background px-6 py-10 text-foreground lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/admin/courses"
          className="text-sm text-muted transition hover:text-foreground"
        >
          ← Back to courses
        </Link>

        <div className="mt-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            {course.name} · Content management
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Question Bank
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">
            Create and organize questions for {course.name}. Questions from
            other courses will not appear here.
          </p>
        </div>

        <CourseAdminNav courseId={course.id} active="questions" />

        <QuestionManager
          initialCourses={[course]}
          initialQuestions={questions}
        />
      </div>
    </main>
  );
}

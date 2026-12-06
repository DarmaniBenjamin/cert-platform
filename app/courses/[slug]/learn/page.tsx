import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { toClientLesson } from "@/lib/lessons/content";
import { LessonWorkspace } from "@/components/learning/lesson-workspace";
import { getStudent } from "@/lib/student-auth";
import { ensureEnrollments } from "@/lib/enrollment";
import { toQuiz } from "@/lib/lessons/quiz";

export const instant = false;

export default async function LearnPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // Course data is read per request (Prisma reads the clock), not at build time.
  await io();
  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      name: true,
      fullName: true,
      isPublished: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          id: true, title: true, position: true,
          assessments: {
            where: { type: "PRACTICE", isPublished: true }, orderBy: { createdAt: "asc" },
            take: 1,
            select: { id: true, title: true, questionCount: true, _count: { select: { questions: true } } },
          },
          lessons: {
            where: { isPublished: true },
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

  if (!course || !course.isPublished) notFound();

  const student = await getStudent();
  if (student) await ensureEnrollments(student.id);
  const [savedLessons, savedCourseProgress] = student
    ? await Promise.all([
        prisma.lessonProgress.findMany({
          where: { studentId: student.id, lesson: { module: { course: { slug } } } },
          select: { lessonId: true },
        }),
        prisma.studentCourseProgress.findUnique({
          where: { studentId_courseId: { studentId: student.id, courseId: (await prisma.course.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id } },
          select: { lastLessonId: true },
        }),
      ])
    : [[], null];

  const availableLessonIds = new Set(
    course.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id))
  );
  const initialCompletedLessonIds = savedLessons
    .map((item) => item.lessonId)
    .filter((id) => availableLessonIds.has(id));
  const initialLastLessonId =
    savedCourseProgress?.lastLessonId && availableLessonIds.has(savedCourseProgress.lastLessonId)
      ? savedCourseProgress.lastLessonId
      : null;

  return (
    <LessonWorkspace
      courseSlug={slug}
      courseName={course.name}
      courseFullName={course.fullName}
      modules={course.modules
        .filter((module) => module.lessons.length > 0)
        .map(({ assessments, ...module }) => ({ ...module, quiz: toQuiz(assessments[0]), lessons: module.lessons.map(toClientLesson) }))}
      studentSignedIn={!!student}
      initialCompletedLessonIds={initialCompletedLessonIds}
      initialLastLessonId={initialLastLessonId}
    />
  );
}

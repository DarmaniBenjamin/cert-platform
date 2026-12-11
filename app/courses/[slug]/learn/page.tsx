import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { toClientLesson } from "@/lib/lessons/content";
import { LessonWorkspace } from "@/components/learning/lesson-workspace";
import { StudentShell } from "@/components/student/student-shell";
import { getStudent } from "@/lib/student-auth";
import { ensureEnrollments } from "@/lib/enrollment";
import { setActiveCourse } from "@/lib/active-course";
import { quizStatuses, toQuiz } from "@/lib/lessons/quiz";
import { canOpenModule, getAccess, lockFor } from "@/lib/billing/access";

export const instant = false;

export default async function LearnPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string | string[] }>;
}) {
  const { slug } = await params;
  // ?lesson=<id> opens that lesson (links from quiz results), instead of where the student left off.
  const { lesson: requestedLesson } = await searchParams;
  // Course data is read per request (Prisma reads the clock), not at build time.
  await io();
  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      name: true,
      fullName: true,
      isPublished: true,
      isFree: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          id: true, title: true, position: true, freeInTrial: true,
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
  if (student) {
    await ensureEnrollments(student.id);
    // Opening a course makes it the one labs, exams and the daily review follow.
    const current = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
    if (current) await setActiveCourse(student.id, current.id);
  }
  const access = await getAccess(student?.id ?? null);
  const lock = lockFor(access, !!student);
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

  // The lesson list shows each module quiz as passed, or with the last score, once it has been tried.
  const quizIds = course.modules.flatMap((module) => module.assessments.map((assessment) => assessment.id));
  const quizzes = quizStatuses(
    student && quizIds.length
      ? await prisma.assessmentAttempt.findMany({
          where: { studentId: student.id, assessmentId: { in: quizIds } },
          orderBy: { createdAt: "desc" },
          select: { assessmentId: true, score: true, passed: true },
        })
      : []
  );

  const availableLessonIds = new Set(
    course.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id))
  );
  const initialCompletedLessonIds = savedLessons
    .map((item) => item.lessonId)
    .filter((id) => availableLessonIds.has(id));
  const initialLastLessonId =
    typeof requestedLesson === "string" && availableLessonIds.has(requestedLesson)
      ? requestedLesson
      : savedCourseProgress?.lastLessonId && availableLessonIds.has(savedCourseProgress.lastLessonId)
        ? savedCourseProgress.lastLessonId
        : null;

  const workspace = (
    <LessonWorkspace
      courseSlug={slug}
      courseName={course.name}
      courseFullName={course.fullName}
      modules={course.modules
        .filter((module) => module.lessons.length > 0)
        .map(({ assessments, freeInTrial, ...module }) => {
          const open = canOpenModule(access, { freeInTrial, course });
          return {
            ...module,
            free: access.billingOn && freeInTrial && !course.isFree,
            quiz: open ? toQuiz(assessments[0], assessments[0] ? quizzes.get(assessments[0].id) ?? null : null) : null,
            // Locked lessons are sent as titles only: their content never reaches the browser.
            lessons: module.lessons.map((lesson) =>
              open
                ? toClientLesson(lesson)
                : { ...toClientLesson({ ...lesson, content: "", contentFormat: null }), labObjectives: null, labTasks: null, locked: true }
            ),
          };
        })}
      lock={access.level === "full" || (course.isFree && access.signedIn) ? null : { ...lock, freeCourse: course.isFree, next: `/courses/${slug}/learn` }}
      studentSignedIn={!!student}
      initialCompletedLessonIds={initialCompletedLessonIds}
      initialLastLessonId={initialLastLessonId}
    />
  );

  // Signed-in students keep the student navigation at the top, so Labs, Exams and the rest are one click away.
  return student ? (
    <StudentShell name={student.name} emailVerified={student.emailVerified} bare>
      {workspace}
    </StudentShell>
  ) : (
    workspace
  );
}

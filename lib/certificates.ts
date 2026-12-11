import "server-only";
import { randomInt } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { lessonHref } from "@/lib/assessments/study";

/** Letters and digits that can't be misread on paper: no 0/O, 1/I/L. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** A new certificate code such as PP-7KQ2-M9XD. 31^8 possibilities, so they can't be guessed. */
export function certificateCode() {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `PP-${part()}-${part()}`;
}

/** The course each free course leads into, by slug. */
const LEADS_TO: Record<string, string> = { "networking-starter": "ccna-networking-fundamentals" };

/** The paid course to offer after a free one: the one it leads into, or else the first published paid course. */
export async function nextCourseAfter(slug: string) {
  const select = { slug: true, name: true, fullName: true } as const;
  const named = LEADS_TO[slug] ? await prisma.course.findFirst({ where: { slug: LEADS_TO[slug], isPublished: true }, select }) : null;
  return named ?? prisma.course.findFirst({ where: { isPublished: true, isFree: false }, orderBy: { createdAt: "asc" }, select });
}

/** The public address of a certificate, for LinkedIn and anyone checking it. */
export const certificateUrl = (id: string) => `${(process.env.APP_URL || "https://passpath.org").replace(/\/+$/, "")}/certificates/${id}`;

export type RemainingLesson = { number: string; title: string; href: string };
export type RemainingQuiz = { module: string; title: string; href: string; best: number | null };

/**
 * How far a student is through a course: what a certificate needs is every published lesson
 * completed and every module quiz (one with questions) passed. Null if the course isn't published.
 */
export async function courseCompletion(studentId: string, slug: string) {
  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      fullName: true,
      isFree: true,
      isPublished: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          position: true,
          title: true,
          lessons: { where: { isPublished: true }, orderBy: { position: "asc" }, select: { id: true, title: true, position: true } },
          // The same quiz the lesson list shows: the first published practice quiz that has questions.
          assessments: {
            where: { type: "PRACTICE", isPublished: true, questions: { some: {} } },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { id: true, title: true },
          },
        },
      },
    },
  });
  if (!course?.isPublished) return null;

  // A module with no published lessons isn't shown to students, so its quiz isn't needed either.
  const modules = course.modules.filter((module) => module.lessons.length > 0);
  const lessonIds = modules.flatMap((module) => module.lessons.map((lesson) => lesson.id));
  const quizIds = modules.flatMap((module) => module.assessments.map((quiz) => quiz.id));
  const [done, attempts] = await Promise.all([
    prisma.lessonProgress.findMany({ where: { studentId, lessonId: { in: lessonIds } }, select: { lessonId: true } }),
    prisma.assessmentAttempt.findMany({ where: { studentId, assessmentId: { in: quizIds } }, select: { assessmentId: true, passed: true, score: true } }),
  ]);
  const completed = new Set(done.map((row) => row.lessonId));
  const passed = new Set(attempts.filter((row) => row.passed).map((row) => row.assessmentId));
  const best = new Map<string, number>();
  for (const row of attempts) best.set(row.assessmentId, Math.max(best.get(row.assessmentId) ?? 0, row.score));

  const lessons: RemainingLesson[] = [];
  const quizzes: RemainingQuiz[] = [];
  for (const part of modules) {
    for (const lesson of part.lessons) {
      if (!completed.has(lesson.id)) lessons.push({ number: `${part.position}.${lesson.position}`, title: lesson.title, href: lessonHref(course.slug, lesson.id) });
    }
    const quiz = part.assessments[0];
    if (quiz && !passed.has(quiz.id)) {
      quizzes.push({ module: `Module ${part.position}: ${part.title}`, title: quiz.title, href: `/courses/${course.slug}/assessments/${quiz.id}`, best: best.get(quiz.id) ?? null });
    }
  }

  return {
    course: { id: course.id, slug: course.slug, name: course.name, fullName: course.fullName, isFree: course.isFree },
    total: { lessons: lessonIds.length, quizzes: quizIds.length },
    remaining: { lessons, quizzes },
    // A course with nothing in it can't be "finished".
    complete: lessonIds.length > 0 && lessons.length === 0 && quizzes.length === 0,
  };
}

/** The student's certificate for a course, issuing it the first time. Call only once the course is complete. */
export async function issueCertificate(studentId: string, courseId: string, name: string) {
  const existing = await prisma.certificate.findUnique({ where: { studentId_courseId: { studentId, courseId } } });
  if (existing) return existing;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.certificate.create({ data: { id: certificateCode(), studentId, courseId, name } });
    } catch (error) {
      if (!(typeof error === "object" && error !== null && "code" in error && error.code === "P2002")) throw error;
      // Two requests at once: the other one issued it.
      const issued = await prisma.certificate.findUnique({ where: { studentId_courseId: { studentId, courseId } } });
      if (issued) return issued;
      // Otherwise the random code was already taken (very unlikely): try another.
    }
  }
  throw new Error("Could not issue a certificate code.");
}

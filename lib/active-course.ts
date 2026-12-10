import "server-only";
import { prisma } from "@/lib/prisma";
import { LABS } from "@/lib/netsim/labs";

/**
 * The course a student is studying now. Labs, exams and the daily review show
 * this course only, so a CCNA student never sees Security+ or Linux material.
 * It is the course they last opened (or picked), falling back to their first
 * enrolled course.
 */

export type ActiveCourse = { id: string; slug: string; name: string; fullName: string; isFree: boolean };

export async function studentCourses(studentId: string): Promise<ActiveCourse[]> {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId, course: { isPublished: true } },
    orderBy: { createdAt: "asc" },
    select: { course: { select: { id: true, slug: true, name: true, fullName: true, isFree: true } } },
  });
  return enrollments.map((e) => e.course);
}

export async function getActiveCourse(studentId: string): Promise<{ active: ActiveCourse | null; courses: ActiveCourse[] }> {
  const [student, courses] = await Promise.all([
    prisma.student.findUnique({ where: { id: studentId }, select: { activeCourseId: true } }),
    studentCourses(studentId),
  ]);
  const active = courses.find((c) => c.id === student?.activeCourseId) ?? courses[0] ?? null;
  return { active, courses };
}

export async function setActiveCourse(studentId: string, courseId: string) {
  const enrolled = await prisma.enrollment.findFirst({ where: { studentId, courseId, course: { isPublished: true } }, select: { id: true } });
  if (!enrolled) return false;
  // (A plain "NOT equal" filter would skip students whose value is still empty.)
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { activeCourseId: true } });
  if (student?.activeCourseId !== courseId) await prisma.student.update({ where: { id: studentId }, data: { activeCourseId: courseId } });
  return true;
}

/**
 * Labs that belong to a course: every lab used by one of its lessons, plus the
 * stand-alone labs for its certification (a lab's level, such as "CCNA",
 * appearing in the course's name).
 */
export async function labIdsForCourse(course: ActiveCourse) {
  const lessons = await prisma.lesson.findMany({
    where: { labId: { not: null }, isPublished: true, module: { courseId: course.id } },
    select: { labId: true },
  });
  const ids = new Set(lessons.map((l) => l.labId!));
  const words = new Set(`${course.name} ${course.fullName} ${course.slug}`.toUpperCase().split(/[^A-Z0-9+]+/));
  for (const lab of LABS) if (words.has(lab.level.toUpperCase())) ids.add(lab.id);
  return LABS.filter((lab) => ids.has(lab.id)).map((lab) => lab.id);
}

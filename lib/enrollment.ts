import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Every student is enrolled in every published course (there are no paid
 * courses yet). Registration enrolls students in the courses published at that
 * moment; this also enrolls them in courses published later, so their
 * dashboard, exams and saved progress include them.
 */
export async function ensureEnrollments(studentId: string) {
  const [courses, enrolled] = await Promise.all([
    prisma.course.findMany({ where: { isPublished: true }, select: { id: true } }),
    prisma.enrollment.findMany({ where: { studentId }, select: { courseId: true } }),
  ]);
  const have = new Set(enrolled.map((row) => row.courseId));
  const missing = courses.filter((course) => !have.has(course.id));
  if (!missing.length) return;
  try {
    await prisma.enrollment.createMany({ data: missing.map((course) => ({ studentId, courseId: course.id })) });
  } catch {
    // Two requests at once can race on the unique (student, course) pair; the enrollment exists either way.
  }
}

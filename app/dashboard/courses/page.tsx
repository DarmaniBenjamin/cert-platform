export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";

export default async function StudentCoursesPage() {
  const student = await getStudent();
  if (!student) return null;
  const courses = await prisma.course.findMany({
    where: { isPublished: true, enrollments: { some: { studentId: student.id } } },
    include: {
      modules: {
        include: {
          lessons: {
            where: { isPublished: true },
            select: { id: true },
          },
        },
      },
      learningProgress: {
        where: { studentId: student.id },
        select: { lastLessonId: true },
      },
    },
    orderBy: { name: "asc" },
  });
  const progress = await prisma.lessonProgress.findMany({ where: { studentId: student.id }, select: { lessonId: true } });
  const done = new Set(progress.map((p) => p.lessonId));

  return <div className="mx-auto max-w-6xl"><h1 className="text-3xl font-semibold">My courses</h1><p className="mt-2 text-muted">Your enrolled certification learning paths.</p>
    <div className="mt-8 grid gap-5 md:grid-cols-2">{courses.map((course) => {
      const lessons = course.modules.flatMap((m) => m.lessons);
      const complete = lessons.filter((l) => done.has(l.id)).length;
      const percent = lessons.length ? Math.round(complete / lessons.length * 100) : 0;
      const savedLessonId = course.learningProgress[0]?.lastLessonId;
      return <article key={course.id} className="rounded-2xl border border-border bg-surface p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-500">{course.category}</p>
        <h2 className="mt-2 text-xl font-semibold">{course.name}</h2><p className="mt-1 text-sm text-muted">{course.fullName}</p>
        <p className="mt-5 text-sm text-muted">{complete} / {lessons.length} lessons complete · {percent}%</p>
        <div className="mt-2 h-2 rounded-full bg-surface-secondary"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${percent}%` }} /></div>
        <Link href={`/courses/${course.slug}/learn`} className="mt-5 inline-block rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">{savedLessonId ? "Resume last lesson" : "Start course"}</Link>
      </article>;
    })}{!courses.length && <p className="text-muted">No courses are available yet.</p>}</div>
  </div>;
}

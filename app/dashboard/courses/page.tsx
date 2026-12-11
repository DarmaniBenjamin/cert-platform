export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { CourseIcon, courseTone } from "@/components/ui/course-icon";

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
  const certificates = new Map(
    (await prisma.certificate.findMany({ where: { studentId: student.id }, select: { id: true, courseId: true } })).map((c) => [c.courseId, c.id])
  );

  return (
    <div className="mx-auto max-w-6xl">
      <p className="rise rise-1 kicker">Courses</p>
      <h1 className="rise rise-2 mt-4 text-4xl sm:text-5xl">My courses</h1>
      <p className="mt-3 text-[0.9375rem] text-muted">Every course you&apos;re enrolled in, with where you left off.</p>

      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {courses.map((course) => {
          const lessons = course.modules.flatMap((m) => m.lessons);
          const complete = lessons.filter((l) => done.has(l.id)).length;
          const percent = lessons.length ? Math.round((complete / lessons.length) * 100) : 0;
          const savedLessonId = course.learningProgress[0]?.lastLessonId;
          const certificate = certificates.get(course.id);
          return (
            <article key={course.id} style={{ "--glow-a": courseTone(course.name, course.category, course.provider) } as React.CSSProperties} className="spot spot-lift tone flex flex-col p-6">
              <div className="flex items-start gap-4">
                <CourseIcon name={course.name} category={course.category} provider={course.provider} imageUrl={course.imageUrl} size={64} />
                <div className="min-w-0">
                  <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-muted">
                    {course.category} <span className="mx-1 text-border">/</span> {course.level}
                  </p>
                  <h2 className="mt-1.5 text-2xl leading-tight">{course.name}</h2>
                  <p className="mt-1 text-sm text-muted">{course.fullName}</p>
                </div>
              </div>
              <div className="mt-6 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-surface-secondary">
                  <div className="grow-bar h-full bg-emerald-500" style={{ width: `${percent}%` }} />
                </div>
                <span className="shrink-0 font-mono text-xs text-muted">
                  {complete}/{lessons.length} · {percent}%
                </span>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link
                  href={`/courses/${course.slug}/learn`}
                  className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                >
                  {savedLessonId ? "Resume last lesson →" : "Start course →"}
                </Link>
                {/* Every lesson done: the certificate page issues it, or lists the quizzes still to pass. */}
                {(certificate || (lessons.length > 0 && complete === lessons.length)) && (
                  <Link href={certificate ? `/certificates/${certificate}` : `/courses/${course.slug}/certificate`} className="text-link text-sm font-medium">
                    {certificate ? "View your certificate" : "Get your certificate"}
                  </Link>
                )}
              </div>
            </article>
          );
        })}
        {!courses.length && <p className="text-muted">No courses are available yet.</p>}
      </div>
    </div>
  );
}

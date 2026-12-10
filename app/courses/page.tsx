import Link from "next/link";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { SiteHeader } from "@/components/ui/site-header";
import { CourseCard } from "@/components/ui/course-card";
import { SiteFooter } from "@/components/ui/site-footer";

export const instant = false;

export default async function CoursesPage() {
  // Database reads happen per request (Prisma reads the clock), not at build time.
  await io();
  const courses = await prisma.course.findMany({
    where: { isPublished: true },
    // Free courses first, then the newest.
    orderBy: [{ isFree: "desc" }, { createdAt: "desc" }],
    select: {
      slug: true, name: true, fullName: true, isFree: true,
      category: true, level: true, description: true,
      modules: { select: { _count: { select: { lessons: { where: { isPublished: true } } } } } },
    },
  });

  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader position="sticky" />
      <section className="px-5 pb-10 pt-10 sm:px-8 sm:pb-14 sm:pt-14">
        <div className="mx-auto max-w-6xl border-b border-border pb-10">
          <Link href="/" className="text-sm text-muted transition hover:text-emerald-500">← Back to home</Link>
          <p className="mt-8 kicker">Find your learning path</p>
          <h1 className="mt-4 text-4xl sm:text-5xl">Courses</h1>
          <p className="mt-5 max-w-2xl text-[0.9375rem] leading-7 text-muted">
            Each course follows the official exam topics, in order. Lessons are short and every one ends in a lab, with practice exams along the way.
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-24 sm:px-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl">Available now</h2>
          <span className="font-mono text-xs text-muted">{courses.length} course{courses.length === 1 ? "" : "s"}</span>
        </div>
        {courses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-12 text-center">
            <h3 className="text-lg font-semibold">No courses available yet</h3>
            <p className="mt-2 text-sm text-muted">Published certification programs will appear here.</p>
          </div>
        ) : (
          <div className="grid gap-x-10 gap-y-2 lg:grid-cols-2">
            {courses.map(({ modules, isFree, ...course }) => (
              <CourseCard
                key={course.slug}
                {...course}
                free={isFree}
                modules={modules.length}
                lessons={modules.reduce((sum, module) => sum + module._count.lessons, 0)}
                href={`/courses/${course.slug}`}
              />
            ))}
          </div>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}

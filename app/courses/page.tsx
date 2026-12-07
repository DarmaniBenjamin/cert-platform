import Link from "next/link";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { SiteHeader } from "@/components/ui/site-header";
import { CourseCard } from "@/components/ui/course-card";

export const instant = false;

export default async function CoursesPage() {
  // Database reads happen per request (Prisma reads the clock), not at build time.
  await io();
  const courses = await prisma.course.findMany({
    where: { isPublished: true },
    orderBy: { createdAt: "desc" },
    select: {
      slug: true, name: true, fullName: true,
      category: true, level: true, description: true,
    },
  });

  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader position="sticky" />
      <section className="relative isolate overflow-hidden px-6 pb-12 pt-10 sm:pb-16 sm:pt-14">
        <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-80 w-[700px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[120px]" />
        <div className="mx-auto max-w-7xl">
          <Link href="/" className="text-sm text-muted transition hover:text-emerald-500">← Back to home</Link>
          <p className="mt-8 text-xs font-semibold tracking-[0.2em] text-emerald-500">FIND YOUR LEARNING PATH</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Explore certification programs</h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-muted sm:text-base">
            Choose a certification and build your knowledge through structured lessons, practical exercises, interactive labs and assessments.
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="mb-8 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Available programs</h2>
          <span className="text-sm text-muted">{courses.length} programs</span>
        </div>
        {courses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-12 text-center">
            <h3 className="text-lg font-semibold">No courses available yet</h3>
            <p className="mt-2 text-sm text-muted">Published certification programs will appear here.</p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {courses.map((course) => (
              <CourseCard key={course.slug} {...course} href={`/courses/${course.slug}`} />
            ))}
          </div>
        )}
      </section>
      <footer className="border-t border-border px-6 py-8">
        <div className="mx-auto max-w-7xl text-xs text-muted">© Packetwise. All rights reserved.</div>
      </footer>
    </main>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CourseCard } from "@/components/ui/course-card";
import { SiteHeader } from "@/components/ui/site-header";
import { ScrollReveal } from "@/components/ui/scroll-reveal";


const features = [
  { number: "01", title: "Learn with purpose", description: "Structured lessons built around certification objectives, with clear explanations and practical examples.", icon: "◈" },
  { number: "02", title: "Practice as you learn", description: "Test your knowledge with interactive exercises, networking labs and realistic scenarios.", icon: "⌘" },
  { number: "03", title: "Know when you're ready", description: "Track your progress, identify weak areas and challenge yourself with randomized mock exams.", icon: "↗" },
];

/** Published courses come from the database, so new courses appear here without code changes. */
async function PublishedCourses() {
  await io();
  const courses = await prisma.course.findMany({
    where: { isPublished: true },
    orderBy: { createdAt: "asc" },
    select: { slug: true, name: true, fullName: true, category: true, level: true, description: true },
  });

  if (!courses.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted">
        New certification programs are being prepared. Check back soon.
      </div>
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {courses.map((course, index) => (
        <ScrollReveal key={course.slug} delay={(index % 3) * 100}>
          <CourseCard {...course} href={`/courses/${course.slug}`} />
        </ScrollReveal>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-background pt-[72px] text-foreground sm:pt-[76px]">
      <SiteHeader />

      <section className="landing-hero relative isolate px-4 pb-16 pt-24 text-center sm:px-6 sm:pb-28 lg:pb-36 lg:pt-32">
        <div className="hero-orb hero-orb-one" />
        <div className="hero-orb hero-orb-two" />
        <div className="hero-grid" />

        <div className="relative mx-auto max-w-5xl">
          <div className="hero-enter mb-6 inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-[10px] font-semibold tracking-[0.12em] text-emerald-500 sm:mb-8 sm:px-4 sm:text-xs sm:tracking-[0.2em]">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="sm:hidden">YOUR CERTIFICATION JOURNEY</span>
            <span className="hidden sm:inline">YOUR JOURNEY TO CERTIFICATION STARTS HERE</span>
          </div>

          <h1 className="hero-enter hero-delay-one text-[2.5rem] font-semibold leading-[1.06] tracking-[-0.05em] min-[400px]:text-5xl sm:text-6xl lg:text-8xl">
            Build your skills.
            <br />
            <span className="animated-gradient-text">Earn your certification.</span>
          </h1>

          <p className="hero-enter hero-delay-two mx-auto mt-6 max-w-2xl text-base leading-7 text-muted sm:mt-8 sm:text-lg sm:leading-8">
            Go beyond watching videos. Learn through structured lessons,
            hands-on practice, interactive labs and challenging assessments
            designed to help you prepare with confidence.
          </p>

          <div className="hero-enter hero-delay-three mx-auto mt-8 flex max-w-xs flex-col items-stretch justify-center gap-3 sm:mt-10 sm:max-w-none sm:flex-row sm:items-center sm:gap-4">
            <Link href="#courses" className="hero-primary-button rounded-full bg-primary px-8 py-4 text-center text-sm font-semibold text-primary-foreground">
              Explore courses <span className="ml-2">↘</span>
            </Link>
            <Link href="#features" className="rounded-full border border-border bg-surface/50 px-8 py-4 text-center text-sm font-medium transition duration-300 hover:-translate-y-1 hover:border-emerald-400/50 hover:bg-surface">
              Discover how it works
            </Link>
          </div>

          <div className="hero-enter hero-delay-four mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted sm:mt-16 sm:gap-x-8 sm:gap-y-3">
            <span>✓ Learn at your own pace</span>
            <span>✓ Practical exercises</span>
            <span>✓ Track your progress</span>
          </div>

          <div className="hero-scroll-cue mt-20 hidden flex-col items-center gap-2 sm:flex text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">
            <span>Scroll to explore</span>
            <span className="text-lg text-emerald-500">↓</span>
          </div>
        </div>
      </section>

      <section id="courses" className="relative mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
        <ScrollReveal>
          <div className="mb-8 flex flex-col justify-between gap-3 sm:mb-10 sm:flex-row sm:items-end sm:gap-4">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">EXPLORE YOUR PATH</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Certification programs</h2>
              <p className="mt-3 text-sm text-muted">Build real knowledge with focused learning paths.</p>
            </div>
            <span className="text-sm text-muted">More programs coming soon</span>
          </div>
        </ScrollReveal>

        <Suspense fallback={<p className="text-sm text-muted">Loading programs…</p>}>
          <PublishedCourses />
        </Suspense>
      </section>

      <section id="features" className="scroll-mt-20 border-y border-border bg-surface-secondary/70">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-24 lg:px-10">
          <ScrollReveal>
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">A BETTER WAY TO PREPARE</p>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
                Don&apos;t just study.<span className="text-muted"> Understand.</span>
              </h2>
            </div>
          </ScrollReveal>

          <div className="mt-8 grid gap-4 sm:mt-14 sm:gap-5 md:grid-cols-3">
            {features.map((feature, index) => (
              <ScrollReveal key={feature.number} delay={index * 120}>
                <article className="feature-card group h-full rounded-3xl border border-border bg-surface p-6 sm:p-8 transition duration-300 hover:-translate-y-2 hover:border-emerald-400/40 hover:shadow-2xl hover:shadow-emerald-950/10">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-emerald-500">{feature.number}</span>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-xl text-emerald-500 transition duration-300 group-hover:rotate-6 group-hover:scale-110">{feature.icon}</span>
                  </div>
                  <h3 className="mt-6 text-xl font-semibold sm:mt-8">{feature.title}</h3>
                  <p className="mt-4 text-sm leading-7 text-muted">{feature.description}</p>
                  <div className="mt-7 h-1 w-10 rounded-full bg-emerald-500/40 transition-all duration-500 group-hover:w-20 group-hover:bg-emerald-500" />
                </article>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <section id="about" className="scroll-mt-20 px-4 py-14 text-center sm:px-6 sm:py-24">
        <ScrollReveal>
          <div className="relative mx-auto max-w-4xl overflow-hidden rounded-[2rem] border border-emerald-400/20 bg-gradient-to-br from-emerald-500/10 via-surface to-cyan-500/10 px-5 py-12 sm:px-12 sm:py-16">
            <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
            <p className="relative text-xs font-semibold tracking-[0.2em] text-emerald-500">YOUR NEXT STEP STARTS TODAY</p>
            <h2 className="relative mx-auto mt-5 max-w-2xl text-3xl font-semibold tracking-tight sm:text-5xl">
              Turn your ambition into practical skills.
            </h2>
            <p className="relative mx-auto mt-5 max-w-xl text-sm leading-7 text-muted">
              Learn, practice and measure your progress on the path to your next IT certification.
            </p>
            <Link href="/register" className="hero-primary-button relative mt-8 inline-flex rounded-full bg-primary px-8 py-4 text-sm font-semibold text-primary-foreground">
              Get started <span className="ml-2">→</span>
            </Link>
          </div>
        </ScrollReveal>
      </section>

      <footer className="border-t border-border px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 text-xs text-muted sm:flex-row lg:px-4">
          <span>© 2026 Packetwise. All rights reserved.</span>
          <span>Learn with purpose. Prepare with confidence.</span>
        </div>
      </footer>
    </main>
  );
}


import Link from "next/link";
import { CourseCard } from "@/components/ui/course-card";
import { SiteHeader } from "@/components/ui/site-header";

const courses = [
  {
    name: "CCNA",
    fullName: "Cisco Certified Network Associate",
    category: "NETWORKING",
    level: "Beginner to Intermediate",
    description:
      "Build practical networking knowledge, configure networks and prepare for your CCNA certification.",
  },
  {
    name: "CompTIA Security+",
    fullName: "CompTIA Security+ Certification",
    category: "CYBERSECURITY",
    level: "Beginner to Intermediate",
    description:
      "Learn security fundamentals, threats, vulnerabilities and defensive security practices.",
  },
  {
    name: "CompTIA A+",
    fullName: "CompTIA A+ Certification",
    category: "IT SUPPORT",
    level: "Beginner",
    description:
      "Develop the technical knowledge needed for hardware, operating systems and IT support.",
  },
  {
    name: "CompTIA Network+",
    fullName: "CompTIA Network+ Certification",
    category: "NETWORKING",
    level: "Beginner to Intermediate",
    description:
      "Understand networking concepts, infrastructure, troubleshooting and network operations.",
  },
  {
    name: "CCNP",
    fullName: "Cisco Certified Network Professional",
    category: "NETWORKING",
    level: "Advanced",
    description:
      "Develop advanced networking skills, routing, infrastructure design and troubleshooting.",
  },
];

const features = [
  {
    number: "01",
    title: "Learn with purpose",
    description:
      "Structured lessons built around certification objectives, with clear explanations and practical examples.",
  },
  {
    number: "02",
    title: "Practice as you learn",
    description:
      "Test your knowledge with interactive exercises, networking labs and realistic scenarios.",
  },
  {
    number: "03",
    title: "Know when you're ready",
    description:
      "Track your progress, identify weak areas and challenge yourself with randomized mock exams.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-background text-foreground">
      <SiteHeader />

      {/* Hero */}
      <section className="relative isolate px-6 pb-28 pt-24 text-center lg:pb-36 lg:pt-32">
        <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[550px] w-[850px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[130px]" />

        <div className="mx-auto max-w-4xl">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/5 px-4 py-2 text-xs font-medium tracking-wide text-emerald-500">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            YOUR JOURNEY TO CERTIFICATION STARTS HERE
          </div>

          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight sm:text-6xl lg:text-7xl">
            Build your skills.
            <br />
            <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
              Earn your certification.
            </span>
          </h1>

          <p className="mx-auto mt-8 max-w-2xl text-base leading-8 text-muted sm:text-lg">
            Go beyond watching videos. Learn through structured lessons,
            hands-on practice, interactive labs and challenging assessments
            designed to help you prepare with confidence.
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              href="#courses"
              className="rounded-full bg-primary px-8 py-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            >
              Explore courses <span className="ml-2">→</span>
            </Link>

            <a
              href="#features"
              className="rounded-full border border-border px-8 py-4 text-sm font-medium text-foreground transition hover:border-emerald-400/40"
            >
              Discover how it works
            </a>
          </div>

          <div className="mt-16 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs text-muted">
            <span>✓ Learn at your own pace</span>
            <span>✓ Practical exercises</span>
            <span>✓ Track your progress</span>
          </div>
        </div>
      </section>

      {/* Courses */}
      <section id="courses" className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">
              EXPLORE YOUR PATH
            </p>

            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Certification programs
            </h2>

            <p className="mt-3 text-sm text-muted">
              Build real knowledge with focused learning paths.
            </p>
          </div>

          <span className="text-sm text-muted">
            More programs coming soon
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <CourseCard
              key={course.name}
              name={course.name}
              fullName={course.fullName}
              category={course.category}
              level={course.level}
              description={course.description}
              href="/courses"
            />
          ))}
        </div>
      </section>

      {/* Features */}
      <section
        id="features"
        className="border-y border-border bg-surface-secondary"
      >
        <div className="mx-auto max-w-7xl px-6 py-24 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">
              A BETTER WAY TO PREPARE
            </p>

            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Don&apos;t just study.
              <span className="text-muted"> Understand.</span>
            </h2>
          </div>

          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {features.map((feature) => (
              <article key={feature.number}>
                <span className="text-sm font-medium text-emerald-500">
                  {feature.number}
                </span>

                <h3 className="mt-5 text-xl font-semibold">
                  {feature.title}
                </h3>

                <p className="mt-4 text-sm leading-7 text-muted">
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section id="about" className="px-6 py-24 text-center">
        <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">
          YOUR NEXT STEP STARTS TODAY
        </p>

        <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Turn your ambition into practical skills.
        </h2>

        <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-muted">
          Learn, practice and measure your progress on the path to your next
          IT certification.
        </p>

        <Link
          href="/register"
          className="mt-8 inline-block rounded-full bg-primary px-8 py-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
        >
          Get started
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t border-border px-6 py-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 text-xs text-muted sm:flex-row lg:px-4">
          <span>
            © 2026 CERTPATH. All rights reserved.
          </span>

          <span>Learn with purpose. Prepare with confidence.</span>
        </div>
      </footer>
    </main>
  );
}

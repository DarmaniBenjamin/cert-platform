
import Link from "next/link";
import { CourseCard } from "@/components/ui/course-card";
import { SiteHeader } from "@/components/ui/site-header";

const courses = [
  {
    slug: "ccna",
    name: "CCNA",
    fullName: "Cisco Certified Network Associate",
    category: "NETWORKING",
    level: "Beginner to Intermediate",
    description:
      "Learn network fundamentals, IP connectivity, network access, security fundamentals and automation.",
  },
  {
    slug: "ccnp",
    name: "CCNP",
    fullName: "Cisco Certified Network Professional",
    category: "NETWORKING",
    level: "Advanced",
    description:
      "Develop advanced networking knowledge covering enterprise infrastructure, routing and troubleshooting.",
  },
  {
    slug: "security-plus",
    name: "Security+",
    fullName: "CompTIA Security+",
    category: "CYBERSECURITY",
    level: "Beginner to Intermediate",
    description:
      "Study security concepts, threats, vulnerabilities, security operations and risk management.",
  },
  {
    slug: "a-plus",
    name: "A+",
    fullName: "CompTIA A+",
    category: "IT SUPPORT",
    level: "Beginner",
    description:
      "Build practical skills in computer hardware, operating systems, troubleshooting and IT support.",
  },
  {
    slug: "network-plus",
    name: "Network+",
    fullName: "CompTIA Network+",
    category: "NETWORKING",
    level: "Beginner to Intermediate",
    description:
      "Understand network infrastructure, connectivity, operations, security and troubleshooting.",
  },
];

export default function CoursesPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      <section className="relative isolate overflow-hidden px-6 pb-16 pt-20">
        <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-80 w-[700px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[120px]" />

        <div className="mx-auto max-w-7xl">
          <Link
            href="/"
            className="text-sm text-muted transition hover:text-emerald-500"
          >
            ← Back to home
          </Link>

          <p className="mt-10 text-xs font-semibold tracking-[0.2em] text-emerald-500">
            FIND YOUR LEARNING PATH
          </p>

          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            Explore certification programs
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-muted sm:text-base">
            Choose a certification and build your knowledge through structured
            lessons, practical exercises, interactive labs and assessments.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-600 dark:text-emerald-300">
              All programs
            </span>
            <span className="rounded-full border border-border px-4 py-2 text-xs text-muted">
              Networking
            </span>
            <span className="rounded-full border border-border px-4 py-2 text-xs text-muted">
              Cybersecurity
            </span>
            <span className="rounded-full border border-border px-4 py-2 text-xs text-muted">
              IT Support
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="mb-8 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Available programs</h2>
          <span className="text-sm text-muted">
            {courses.length} programs
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <CourseCard
              key={course.slug}
              name={course.name}
              fullName={course.fullName}
              category={course.category}
              level={course.level}
              description={course.description}
              href={`/courses/${course.slug}`}
            />
          ))}
        </div>
      </section>

      <footer className="border-t border-border px-6 py-8">
        <div className="mx-auto max-w-7xl text-xs text-muted">
          © {new Date().getFullYear()} CERTPATH. All rights reserved.
        </div>
      </footer>
    </main>
  );
}

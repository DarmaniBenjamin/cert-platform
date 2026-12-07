import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { SiteHeader } from "@/components/ui/site-header";
import { getBillingSettings } from "@/lib/billing/config";
import { formatMoney, yearlyPrice } from "@/lib/billing/money";
import { SiteFooter } from "@/components/ui/site-footer";

export const instant = false;

export default async function CoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // Course data is read per request (Prisma reads the clock), not at build time.
  await io();
  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      name: true, fullName: true, category: true,
      level: true, description: true, isPublished: true,
      objectives: {
        orderBy: { position: "asc" },
        select: { id: true, code: true, title: true, description: true },
      },
      modules: {
        orderBy: { position: "asc" },
        select: {
          id: true, title: true, description: true, freeInTrial: true,
          lessons: {
            where: { isPublished: true },
            select: { id: true },
          },
        },
      },
    },
  });

  if (!course || !course.isPublished) notFound();
  const billing = await getBillingSettings();
  const billingOn = billing.mode !== "off";

  const lessonCount = course.modules.reduce(
    (total, module) => total + module.lessons.length, 0
  );

  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader position="sticky" />
      <section className="relative isolate overflow-hidden border-b border-border px-6 py-12 sm:py-16">
        <div className="pointer-events-none absolute right-0 top-0 -z-10 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />
        <div className="mx-auto max-w-7xl">
          <Link href="/courses" className="text-sm text-muted transition hover:text-emerald-500">← All certification programs</Link>
          <div className="mt-8 max-w-3xl sm:mt-10">
            <span className="inline-flex rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs font-semibold tracking-wider text-emerald-600 dark:text-emerald-300">{course.category}</span>
            <h1 className="mt-6 text-5xl font-semibold tracking-tight sm:text-6xl">{course.name}</h1>
            <p className="mt-3 text-lg text-muted">{course.fullName}</p>
            <p className="mt-7 max-w-2xl text-sm leading-8 text-muted sm:text-base">{course.description}</p>
            <div className="mt-8 flex flex-wrap gap-4">
              <span className="rounded-full border border-border bg-surface px-4 py-2 text-xs text-muted">{course.level}</span>
              <span className="rounded-full border border-border bg-surface px-4 py-2 text-xs text-muted">{course.modules.length} modules</span>
              <span className="rounded-full border border-border bg-surface px-4 py-2 text-xs text-muted">{lessonCount} published lessons</span>
            </div>
            {billingOn && (
              <p className="mt-6 text-sm text-muted">
                {billing.trialDays > 0 ? (
                  <>
                    <strong className="text-foreground">{billing.trialDays}-day free trial</strong>, then {formatMoney(billing.priceCents)} a month for every course. Cancel any time.
                  </>
                ) : (
                  <>{formatMoney(billing.priceCents)} a month for every course. Cancel any time.</>
                )}
                {billing.yearlyEnabled && (
                  <>
                    {" "}Or {formatMoney(yearlyPrice(billing.priceCents, billing.yearlyDiscountPercent))} a year
                    {billing.yearlyDiscountPercent > 0 ? ` (save ${billing.yearlyDiscountPercent}%)` : ""}.
                  </>
                )}
              </p>
            )}
            <div className="mt-10 flex flex-wrap gap-4">
              <Link href={`/courses/${slug}/learn`} className="rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90">Start learning →</Link>
              <Link href={`/courses/${slug}/assessments`} className="rounded-full border border-border px-7 py-3.5 text-sm font-medium transition hover:border-emerald-400/40">Assessments & Practice →</Link>
              <a href="#curriculum" className="rounded-full border border-border px-7 py-3.5 text-sm font-medium transition hover:border-emerald-400/40">View curriculum</a>
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-7xl gap-12 px-6 py-20 lg:grid-cols-[1fr_320px] lg:px-10">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">COURSE OVERVIEW</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight">What you&apos;ll learn</h2>
          <p className="mt-6 max-w-3xl whitespace-pre-wrap text-sm leading-8 text-muted">{course.description}</p>

          {course.objectives.length > 0 && (
            <div className="mt-12">
              <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">CERTIFICATION OBJECTIVES</p>
              <h3 className="mt-4 text-2xl font-semibold tracking-tight">What this certification covers</h3>
              <p className="mt-3 text-sm leading-7 text-muted">
                Review the official exam objectives covered by this certification.
              </p>
              <ol className="mt-6 space-y-4">
                {course.objectives.map((objective) => (
                  <li key={objective.id} className="rounded-xl border border-border bg-surface p-5">
                    <p className="text-xs font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">{objective.code}</p>
                    <h4 className="mt-2 font-semibold">{objective.title}</h4>
                    {objective.description && (
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted">{objective.description}</p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
        <aside className="h-fit rounded-2xl border border-border bg-surface p-6">
          <p className="text-xs font-semibold tracking-wider text-muted">YOUR LEARNING PATH</p>
          <div className="mt-6 space-y-5 text-sm">
            <p><strong>Structured lessons</strong><span className="mt-1 block text-xs leading-6 text-muted">Learn concepts step by step.</span></p>
            <p><strong>Interactive practice</strong><span className="mt-1 block text-xs leading-6 text-muted">Apply your knowledge through exercises and labs.</span></p>
            <p><strong>Assessments</strong><span className="mt-1 block text-xs leading-6 text-muted">Check your understanding as you progress.</span></p>
          </div>
        </aside>
      </section>
      <section id="curriculum" className="border-y border-border bg-surface-secondary">
        <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">COURSE CURRICULUM</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight">Your learning roadmap</h2>
          <div className="mt-10 space-y-4">
            {course.modules.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border p-8 text-sm text-muted">Course modules are being prepared.</p>
            ) : course.modules.map((module, index) => (
              <article key={module.id} className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6 sm:flex-row sm:items-start">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-sm font-semibold text-emerald-600 dark:text-emerald-300">{String(index + 1).padStart(2, "0")}</span>
                <div className="min-w-0">
                  <h3 className="font-semibold">
                    {module.title}
                    {billingOn && module.freeInTrial && (
                      <span className="ml-2 inline-block rounded bg-emerald-500/10 px-1.5 py-0.5 align-middle text-[10px] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
                        FREE TRIAL
                      </span>
                    )}
                  </h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{module.description || "Explore the topics covered in this module."}</p>
                  <p className="mt-2 text-xs text-muted">{module.lessons.length} published {module.lessons.length === 1 ? "lesson" : "lessons"}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="px-6 py-24 text-center">
        <h2 className="text-3xl font-semibold">Ready to start learning?</h2>
        <p className="mt-4 text-sm text-muted">Your certification journey starts here.</p>
        <Link href={`/courses/${slug}/learn`} className="mt-8 inline-block rounded-full bg-primary px-8 py-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90">Start learning →</Link>
      </section>
      <SiteFooter />
    </main>
  );
}

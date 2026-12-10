import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CourseCard } from "@/components/ui/course-card";
import { SiteHeader } from "@/components/ui/site-header";
import { SiteFooter } from "@/components/ui/site-footer";
import { ScrollReveal } from "@/components/ui/scroll-reveal";

/** How one lesson goes, start to finish. */
const steps = [
  {
    title: "Read a short lesson",
    text: "A few screens on one topic, with diagrams and the commands you'll need. No hour-long videos to sit through.",
  },
  {
    title: "Configure it yourself",
    text: "Open the lab and type the commands into a simulated Cisco CLI: routers, switches, show commands, the lot. Tab completion and ? help work like the real thing.",
  },
  {
    title: "Get it checked",
    text: "The lab reads your running config and tells you which tasks pass and which don't, so you know it works rather than hoping it does.",
  },
  {
    title: "Sit a timed exam",
    text: "When a block of topics feels solid, take a practice exam under time pressure. Your scores show you what to go back to.",
  },
];

const questions = [
  {
    q: "Do I need my own routers, switches or Packet Tracer?",
    a: "No. The labs run in your browser on any laptop. A phone works for lessons and quick labs; a keyboard is nicer for the longer ones.",
  },
  {
    q: "Is it only for the CCNA?",
    a: "The CCNA course is the one that's ready now. More Cisco and IT certifications are being written, and anyone with an account gets them when they're published.",
  },
  {
    q: "What does it cost, and can I cancel?",
    a: "You can try it free first. After that it's one plan that covers every course, lab and exam. You can cancel any time from your Billing page, and the Refund Policy explains the rest.",
  },
  {
    q: "Is PassPath part of Cisco?",
    a: "No. It's an independent study site. Cisco, CCNA and CCNP are Cisco's trademarks; the exams themselves are booked through Cisco and Pearson VUE.",
  },
];

/** Published courses come from the database, so new courses appear here without code changes. */
async function PublishedCourses() {
  await io();
  const courses = await prisma.course.findMany({
    where: { isPublished: true },
    // Free courses first: the easiest place to start.
    orderBy: [{ isFree: "desc" }, { createdAt: "asc" }],
    select: {
      slug: true,
      isFree: true,
      name: true,
      fullName: true,
      category: true,
      level: true,
      description: true,
      modules: { select: { _count: { select: { lessons: { where: { isPublished: true } } } } } },
    },
  });

  if (!courses.length) {
    return <p className="border-y border-border py-10 text-sm text-muted">The first course is still being written. Check back soon.</p>;
  }

  return (
    <div className="grid gap-x-10 gap-y-2 lg:grid-cols-2">
      {courses.map(({ modules, isFree, ...course }, index) => (
        <ScrollReveal key={course.slug} delay={(index % 2) * 120}>
          <CourseCard
            {...course}
            free={isFree}
            modules={modules.length}
            lessons={modules.reduce((sum, module) => sum + module._count.lessons, 0)}
            href={`/courses/${course.slug}`}
          />
        </ScrollReveal>
      ))}
    </div>
  );
}

/** The first published free course, if there is one: the landing page leads with it. */
async function freeCourse() {
  await io();
  return prisma.course.findFirst({ where: { isPublished: true, isFree: true }, orderBy: { createdAt: "asc" }, select: { slug: true } });
}

const heroPrimary =
  "rounded-md bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-[3px_3px_0_0_rgba(4,120,87,0.35)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0_0_rgba(4,120,87,0.35)]";

/** The intro's buttons as they were before free courses: shown while loading and when there's no free course. */
function TrialButtons() {
  return (
    <div className="rise rise-4 mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
      <Link href="/register" className={heroPrimary}>
        Start with a free trial
      </Link>
      <Link href="/courses" className="text-link text-sm font-medium">
        See what&apos;s in the CCNA course
      </Link>
    </div>
  );
}

/** The intro's buttons: with a free course, it is the first thing offered. */
async function HeroButtons() {
  const free = await freeCourse();
  if (!free) return <TrialButtons />;
  return (
    <div className="rise rise-4 mt-9 flex flex-wrap items-start gap-x-6 gap-y-4">
      <div>
        <Link href={`/courses/${free.slug}`} className={`${heroPrimary} inline-block`}>
          Start free: build your first network
        </Link>
        <p className="mt-2.5 font-mono text-[0.6875rem] text-muted">Free course · no card needed</p>
      </div>
      <Link href="/register" className="text-link mt-3.5 text-sm font-medium">
        Or start the full CCNA free trial
      </Link>
    </div>
  );
}

const lastCallButton =
  "shrink-0 rounded-md bg-emerald-400 px-6 py-3.5 text-sm font-semibold text-[#062018] shadow-[3px_3px_0_0_rgba(255,255,255,0.18)] transition hover:bg-emerald-300";

/** The closing call to action: the free course when there is one. */
async function LastCallButton() {
  const free = await freeCourse();
  return free ? (
    <Link href={`/courses/${free.slug}`} className={lastCallButton}>
      Start the free course
    </Link>
  ) : (
    <Link href="/register" className={lastCallButton}>
      Create your account
    </Link>
  );
}

/** The sample lab session typed out on the landing page: [prompt, typed text, style]. */
const SESSION: [string, string, "cmd" | "log" | "ok" | "out"][] = [
  ["R1#", "configure terminal", "cmd"],
  ["R1(config)#", "interface g0/0", "cmd"],
  ["R1(config-if)#", "ip address 10.0.12.1 255.255.255.252", "cmd"],
  ["R1(config-if)#", "no shutdown", "cmd"],
  ["", "%LINK-3-UPDOWN: Interface GigabitEthernet0/0, changed state to up", "log"],
  ["R1(config-if)#", "end", "cmd"],
  ["R1#", "ping 10.0.12.2", "cmd"],
  ["", "!!!!!", "ok"],
  ["", "Success rate is 100 percent (5/5)", "out"],
];
const LINE_GAP = 0.55; // seconds between lines

/**
 * A real-looking lab session, so visitors see what "hands-on" means here. It types itself out once.
 * Its console text is 13px at the normal 18px page size and grows with the page on big screens, so the lines always fit the box.
 */
function LabSnippet() {
  const tasksAt = 0.9 + SESSION.length * LINE_GAP;
  return (
    <figure className="rise rise-3 relative min-w-0">
      <div className="overflow-hidden rounded-lg border border-border bg-[#0b100e] text-[length:max(13px,0.7222rem)] leading-6 text-emerald-50/90 shadow-[6px_6px_0_0_rgba(16,185,129,0.25)]">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 font-mono text-[0.6875rem] text-emerald-50/50">
          <span>Example lab · point-to-point link</span>
          <span>R1 console</span>
        </div>
        <pre className="overflow-x-auto px-4 py-3 font-mono">
          {SESSION.map(([prompt, text, kind], index) => (
            <span key={index} className="type-line whitespace-pre" style={{ animationDelay: `${0.9 + index * LINE_GAP}s` }}>
              {prompt && <span className="text-emerald-50/50">{prompt} </span>}
              <span className={kind === "log" ? "text-emerald-50/40" : kind === "ok" ? "text-emerald-300" : ""}>{text}</span>
            </span>
          ))}
          <span className="type-line caret text-emerald-50/50" style={{ animationDelay: `${tasksAt}s` }}>
            R1#
          </span>
        </pre>
        <div className="space-y-1 border-t border-white/10 bg-white/[0.03] px-4 py-3 font-mono text-[0.75rem]">
          <p className="pop-in text-emerald-300" style={{ animationDelay: `${0.9 + 4 * LINE_GAP}s` }}>✓ Task 1 · G0/0 addressed and up</p>
          <p className="pop-in text-emerald-300" style={{ animationDelay: `${tasksAt}s` }}>✓ Task 2 · R1 can reach R2</p>
          <p className="pop-in text-emerald-50/50" style={{ animationDelay: `${tasksAt + 0.2}s` }}>○ Task 3 · Add a description to the link</p>
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-muted">What a lab looks like: you type, the site checks.</figcaption>
    </figure>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen bg-background pt-[3.8125rem] text-foreground sm:pt-[4.0625rem]">
      <SiteHeader />

      {/* Intro on notebook paper */}
      <section className="ruled border-b border-border [--margin:0px] lg:[--margin:3.5rem]">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-14 sm:px-8 sm:pb-20 sm:pt-20 lg:grid-cols-[1.35fr_1fr] lg:items-center lg:gap-14 lg:pl-24">
          <div className="min-w-0">
            <p className="rise rise-1 kicker">CCNA 200-301 · more certifications on the way</p>
            <h1 className="rise rise-2 mt-6 text-[2.6rem] leading-[1.05] sm:text-6xl lg:text-[3.2rem] xl:text-[3.5rem]">
              Learn networking by <span className="marker">typing the commands</span>, not watching someone else type them.
            </h1>
            <p className="rise rise-3 mt-6 max-w-xl text-[1.0625rem] leading-8 text-muted">
              PassPath is a study site for IT certifications. Each lesson ends in a lab where you configure routers and switches in a simulated
              Cisco CLI, and the site checks your work. When the topics stick, take a timed practice exam.
            </p>
            <Suspense fallback={<TrialButtons />}>
              <HeroButtons />
            </Suspense>
            <ul className="rise rise-5 mt-10 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-muted">
              <li><span className="text-emerald-600 dark:text-emerald-400">✓</span> Cisco CLI labs in the browser</li>
              <li><span className="text-emerald-600 dark:text-emerald-400">✓</span> Your config is checked for you</li>
              <li><span className="text-emerald-600 dark:text-emerald-400">✓</span> Timed practice exams</li>
            </ul>
          </div>
          <LabSnippet />
        </div>
      </section>

      {/* How a lesson goes */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24">
        <div className="grid gap-10 lg:grid-cols-[18rem_1fr] lg:gap-16">
          <ScrollReveal>
            <p className="kicker">How it works</p>
            <h2 className="mt-4 text-3xl leading-tight sm:text-4xl">Every topic, the same four steps.</h2>
            <p className="mt-4 text-sm leading-7 text-muted">
              It&apos;s how most people actually learn this stuff on the job: read a bit, try it, break it, fix it.
            </p>
          </ScrollReveal>
          <ol className="border-t border-foreground/80">
            {steps.map((step, index) => (
              <li key={step.title} className="border-b border-border">
                <ScrollReveal delay={index * 110} className="group grid grid-cols-[3rem_1fr] gap-x-4 py-6 transition-colors sm:grid-cols-[4.5rem_1fr] sm:py-7">
                <span className="font-mono text-2xl font-medium leading-none text-emerald-600 dark:text-emerald-400 sm:text-3xl">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-lg font-semibold">{step.title}</h3>
                  <p className="mt-2 max-w-2xl text-[0.9375rem] leading-7 text-muted">{step.text}</p>
                </div>
                </ScrollReveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Courses */}
      <section id="courses" className="scroll-mt-24 border-y border-border bg-surface-secondary/50">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <ScrollReveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="kicker">Courses</p>
              <h2 className="mt-4 text-3xl sm:text-4xl">What you can study now</h2>
            </div>
            <Link href="/courses" className="text-link text-sm">
              All courses
            </Link>
          </ScrollReveal>
          <div className="mt-10">
            <Suspense fallback={<p className="text-sm text-muted">Loading courses…</p>}>
              <PublishedCourses />
            </Suspense>
          </div>
        </div>
      </section>

      {/* A note from the person behind it. Edit the wording in app/page.tsx. */}
      <section id="about" className="mx-auto max-w-3xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24">
        <ScrollReveal>
        <p className="kicker">Why this exists</p>
        <div className="mt-6 space-y-5 text-xl leading-9 sm:text-[1.35rem] sm:leading-10">
          <p>
            I set up and look after networks for businesses in Grenada, and I&apos;m working through the Cisco track myself. Most of the prep I tried was
            video after video. I&apos;d nod along, then freeze the first time I had to configure something from a blank prompt.
          </p>
          <p>
            PassPath is the site I wanted: short reading, then straight into a lab that tells you whether you got it right. If something is wrong or
            unclear, <Link href="/contact" className="text-link">tell me</Link>. I read every message.
          </p>
        </div>
        <p className="mt-8 text-sm text-muted">
          <span className="text-lg font-semibold text-foreground">Darmani Benjamin</span>
          <span className="mx-2">·</span>
          built PassPath
        </p>
        </ScrollReveal>
      </section>

      {/* Questions */}
      <section id="faq" className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[18rem_1fr] lg:gap-16">
          <ScrollReveal>
            <p className="kicker">Questions</p>
            <h2 className="mt-4 text-3xl sm:text-4xl">Before you sign up</h2>
          </ScrollReveal>
          <div className="border-t border-foreground/80">
            {questions.map((item, index) => (
              <ScrollReveal key={item.q} delay={index * 90}>
              <details className="group border-b border-border">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[1.0625rem] font-medium [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden className="font-mono text-lg text-emerald-600 transition group-open:rotate-45 dark:text-emerald-400">
                    +
                  </span>
                </summary>
                <p className="max-w-2xl pb-6 text-[0.9375rem] leading-7 text-muted">{item.a}</p>
              </details>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Last call */}
      <section className="border-t border-border bg-[#071b16] text-emerald-50">
        <ScrollReveal className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 py-14 sm:px-8 sm:py-16 md:flex-row md:items-center">
          <div>
            <h2 className="text-3xl text-white sm:text-4xl">Your first lab takes about ten minutes.</h2>
            <p className="mt-3 text-sm text-emerald-50/70">Make an account, open lesson one, and see if this way of studying suits you.</p>
          </div>
          <Suspense
            fallback={
              <Link href="/register" className={lastCallButton}>
                Create your account
              </Link>
            }
          >
            <LastCallButton />
          </Suspense>
        </ScrollReveal>
      </section>

      <SiteFooter />
    </main>
  );
}

import { CountUp } from "@/components/ui/count-up";
import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CourseCard } from "@/components/ui/course-card";
import { SiteHeader } from "@/components/ui/site-header";
import { SiteFooter } from "@/components/ui/site-footer";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { Backdrop } from "@/components/ui/backdrop";
import { NetworkCanvas } from "@/components/ui/network-canvas";
import { LABS } from "@/lib/netsim/labs";
import { HeroVideo } from "@/components/ui/hero-video";
import { heroVideo } from "@/lib/hero-video";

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
    a: "No. There's a free course for anyone who has never set up a network, the full CCNA, and more Cisco and IT certifications are being added. One plan covers every course, and new ones appear in your account as they're published.",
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
    return <p className="glass rounded-2xl px-6 py-10 text-sm text-muted">The first course is still being written. Check back soon.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {courses.map(({ modules, isFree, ...course }, index) => (
        <ScrollReveal key={course.slug} delay={(index % 3) * 110} fx="blur" className="h-full min-w-0">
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

/** The intro's tag line: the published courses by short name ("Networking Starter · CCNA 200-301 · …"). */
async function CourseLine() {
  await io();
  const courses = await prisma.course.findMany({ where: { isPublished: true }, orderBy: [{ isFree: "desc" }, { createdAt: "asc" }], select: { name: true } });
  // A certification course shows by its certification ("CCNA 200-301 v1.1" → "CCNA"), so versions show once.
  const short = (name: string) => {
    const first = name.trim().split(/\s+/)[0];
    return /^[A-Z][A-Z0-9+]{1,}\+?$/.test(first) || /\+$/.test(first) ? first : name.trim();
  };
  const names = [...new Set(courses.map((course) => short(course.name)))];
  if (!names.length) return "Networking & IT certifications";
  return (
    <>
      {names.slice(0, 3).join(" · ")}
      <span className="max-sm:hidden"> · more on the way</span>
    </>
  );
}

/** The first published free course, if there is one: the landing page leads with it. */
async function freeCourse() {
  await io();
  return prisma.course.findFirst({ where: { isPublished: true, isFree: true }, orderBy: { createdAt: "asc" }, select: { slug: true } });
}

/** What the site holds right now, counted from the database and the lab library. */
async function Stats() {
  await io();
  const [lessons, questions] = await Promise.all([
    prisma.lesson.count({ where: { isPublished: true, module: { course: { isPublished: true } } } }),
    prisma.question.count({ where: { course: { isPublished: true } } }),
  ]);
  return <StatRow items={[[lessons, "lessons"], [LABS.length, "hands-on labs"], [questions, "practice questions"]]} />;
}

const STAT_TONES = ["tone-emerald", "tone-sky", "tone-violet"];

function StatRow({ items }: { items: [number | null, string][] }) {
  return (
    <dl className="glass grid grid-cols-2 gap-y-6 rounded-2xl px-4 py-6 sm:grid-cols-4 sm:divide-x sm:divide-border sm:px-2">
      {items.map(([count, label], index) => (
        <div key={label} className={`text-center ${STAT_TONES[index]}`}>
          <dd className="tone-text font-mono text-3xl font-semibold tracking-tight sm:text-4xl">
            {count === null ? "…" : <CountUp value={count} />}
          </dd>
          <dt className="mt-1 text-xs text-muted">{label}</dt>
        </div>
      ))}
      <div className="tone-rose text-center">
        <dd className="tone-text font-mono text-3xl font-semibold tracking-tight sm:text-4xl">0</dd>
        <dt className="mt-1 text-xs text-muted">routers to buy</dt>
      </div>
    </dl>
  );
}

const TOPICS = ["VLANs", "Trunking", "Subnetting", "OSPF", "Spanning Tree", "EtherChannel", "IPv6", "ACLs", "NAT", "DHCP", "SSH", "HSRP", "Port security", "Wireless", "Static routes", "Syslog"];

/** The intro's buttons as they were before free courses: shown while loading and when there's no free course. */
function TrialButtons() {
  return (
    <div className="rise rise-4 mt-9 flex flex-wrap items-center gap-3">
      <Link href="/register" className="btn btn-glow">
        Start with a free trial <span aria-hidden className="arrow">→</span>
      </Link>
      <Link href="/courses" className="btn btn-glass">
        Browse the courses
      </Link>
    </div>
  );
}

/** The intro's buttons: with a free course, it is the first thing offered. */
async function HeroButtons() {
  const free = await freeCourse();
  if (!free) return <TrialButtons />;
  return (
    <div className="rise rise-4 mt-9">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/courses/${free.slug}`} className="btn btn-glow">
          Start free: build your first network <span aria-hidden className="arrow">→</span>
        </Link>
        <Link href="/register" className="btn btn-glass">
          Try every course free
        </Link>
      </div>
      <p className="mt-3 pl-1 font-mono text-[0.6875rem] text-muted">Free course · no card needed</p>
    </div>
  );
}

/** The closing call to action: the free course when there is one. */
async function LastCallButton() {
  const free = await freeCourse();
  return free ? (
    <Link href={`/courses/${free.slug}`} className="btn btn-glow">
      Start the free course <span aria-hidden className="arrow">→</span>
    </Link>
  ) : (
    <Link href="/register" className="btn btn-glow">
      Create your account <span aria-hidden className="arrow">→</span>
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
 * A real-looking lab session, so visitors see what "hands-on" means here. It types itself out once,
 * inside a console that leans towards the pointer with a light travelling round its edge.
 * Its console text is 13px at the normal 18px page size and grows with the page on big screens, so the lines always fit the box.
 */
function LabSnippet() {
  const tasksAt = 0.9 + SESSION.length * LINE_GAP;
  return (
    <figure className="rise rise-3 tilt-stage relative min-w-0">
      <div data-tilt className="tilt relative">
        <div className="halo">
          <div className="overflow-hidden rounded-[1.05rem] bg-[#070c0a] text-[length:max(13px,0.7222rem)] leading-6 text-emerald-50/90">
            <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.03] px-4 py-2.5 font-mono text-[0.6875rem] text-emerald-50/50">
              <span aria-hidden className="flex gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/80" />
                <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/80" />
                <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]/80" />
              </span>
              <span className="ml-2">Example lab · point-to-point link</span>
              <span className="ml-auto">R1 console</span>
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
        </div>
        {/* Two notes that hover in front of the console on wide screens. */}
        <p aria-hidden className="float glass absolute -bottom-5 -left-8 hidden rounded-xl px-3.5 py-2 font-mono text-[0.6875rem] xl:block">
          <span className="text-emerald-500">✓</span> Config checked · 2 of 3 tasks
        </p>
        <p aria-hidden className="float float-b glass absolute -right-6 -top-5 hidden rounded-xl px-3.5 py-2 font-mono text-[0.6875rem] xl:block">
          <span className="text-sky-400">●</span> Link up · 1 ms
        </p>
      </div>
      <figcaption className="mt-8 text-center text-sm text-muted">What a lab looks like: you type, the site checks.</figcaption>
    </figure>
  );
}

/** The feature tiles: each has a small moving picture of the thing it describes. */
function Tile({ title, text, tone, className = "", children, delay = 0 }: { title: string; text: string; tone: string; className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <ScrollReveal fx="blur" delay={delay} className={`min-w-0 ${className}`}>
      <article className={`spot ${tone} flex h-full min-w-0 flex-col overflow-hidden p-5 sm:p-7`}>
        <div className="mb-6 flex min-h-[7.5rem] min-w-0 flex-1 items-end">{children}</div>
        <h3 className="flex items-center gap-2.5 text-lg font-semibold">
          <i aria-hidden className="tone-dot" />
          {title}
        </h3>
        <p className="mt-2 text-[0.9375rem] leading-7 text-muted">{text}</p>
      </article>
    </ScrollReveal>
  );
}

/** The founder's note, split into words that light up one after another as the page scrolls. */
const NOTE = [
  "I set up and look after networks for businesses in Grenada, and I'm working through the Cisco track myself. Most of the prep I tried was video after video. I'd nod along, then freeze the first time I had to configure something from a blank prompt.",
  "PassPath is the site I wanted: short reading, then straight into a lab that tells you whether you got it right.",
];
const NOTE_WORDS = NOTE.map((text) => text.split(" "));

/** The four steps each have their own colour, used for the step number and its progress bar. */
const STEP_TONES = ["tone-emerald", "tone-sky", "tone-violet", "tone-amber"];

export default function Home() {
  const video = heroVideo();
  return (
    <main className="relative isolate min-h-screen overflow-x-clip bg-background pt-[4.75rem] text-foreground sm:pt-[5rem]">
      <Backdrop />
      <SiteHeader />

      {/* Intro: over the server-room video when there is one (see lib/hero-video.ts), otherwise over the drawn network. */}
      <section className="relative">
        {video ? (
          <div aria-hidden className="absolute inset-x-0 -top-[4.75rem] bottom-0 -z-10 overflow-hidden sm:-top-20">
            <HeroVideo {...video} className="h-full w-full object-cover" />
            <div className="hero-shade absolute inset-0" />
          </div>
        ) : (
          <NetworkCanvas className="absolute inset-0 -z-10 h-full w-full" />
        )}
        <div className={`${video ? "dark text-foreground " : ""}mx-auto grid max-w-6xl gap-12 px-5 pb-14 pt-12 sm:px-8 sm:pt-20 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-14`}>
          <div className="min-w-0">
            <p className="rise rise-1 chip">
              <span className="chip-dot" />
              <Suspense fallback="Networking & IT certifications">
                <CourseLine />
              </Suspense>
            </p>
            <h1 className="rise rise-2 mt-6 text-[2.6rem] font-semibold leading-[1.04] sm:text-6xl lg:text-[3.35rem] xl:text-[3.75rem]">
              Learn networking by <span className="shimmer">typing the commands</span>, not watching someone else type them.
            </h1>
            <p className="rise rise-3 mt-6 max-w-xl text-[1.0625rem] leading-8 text-muted">
              PassPath is a study site for IT certifications, from your very first network to the CCNA and beyond. Each lesson ends in a lab where you configure routers and switches in a simulated
              Cisco CLI, and the site checks your work. When the topics stick, take a timed practice exam.
            </p>
            <Suspense fallback={<TrialButtons />}>
              <HeroButtons />
            </Suspense>
            <ul className="rise rise-5 mt-9 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-muted">
              <li><span className="text-emerald-600 dark:text-emerald-400">✓</span> Cisco CLI labs in the browser</li>
              <li><span className="text-emerald-600 dark:text-emerald-400">✓</span> Your config is checked for you</li>
              <li><span className="text-emerald-600 dark:text-emerald-400">✓</span> Timed practice exams</li>
            </ul>
          </div>
          <LabSnippet />
        </div>

        <div className="mx-auto max-w-6xl px-5 pb-10 sm:px-8">
          <ScrollReveal fx="zoom">
            <Suspense fallback={<StatRow items={[[null, "lessons"], [LABS.length, "hands-on labs"], [null, "practice questions"]]} />}>
              <Stats />
            </Suspense>
          </ScrollReveal>
        </div>
        <div aria-hidden className="marquee border-y border-border py-4 font-mono text-xs uppercase tracking-[0.2em] text-muted">
          {[0, 1].map((copy) => (
            <div key={copy}>
              {TOPICS.map((topic) => (
                <span key={topic} className="flex items-center gap-10">
                  {topic}
                  <i className="h-1 w-1 rounded-full bg-emerald-500" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* How a lesson goes: the screen stays put while the page scrolls through the four steps. */}
      <section id="how" data-scrub="pin" className="story relative scroll-mt-0" style={{ "--n": steps.length } as React.CSSProperties}>
        <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 px-5 pt-[4.5rem] sm:gap-6 sm:px-8 sm:pt-20 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-14 lg:pt-16">
            <div className="relative min-w-0">
              <p className="kicker">How it works</p>
              {/* On phones the heading gives its room to the screen below: the step titles say the same thing. */}
              <h2 className="mt-3 text-2xl leading-tight max-sm:hidden sm:text-[2.6rem]">
                Every topic, the same <span className="shimmer">four steps</span>.
              </h2>
              <div className="relative mt-3 h-[9.25rem] sm:mt-8 sm:h-[13rem]">
                {steps.map((step, index) => (
                  <div key={step.title} className={`story-step absolute inset-0 ${STEP_TONES[index]}`} style={{ "--i": index } as React.CSSProperties}>
                    <p className="tone-text font-mono text-sm">
                      {String(index + 1).padStart(2, "0")} <span className="text-muted">/ 04</span>
                    </p>
                    <h3 className="mt-1 text-2xl font-semibold sm:mt-2 sm:text-4xl">{step.title}</h3>
                    <p className="mt-1.5 max-w-md text-[0.8125rem] leading-[1.35rem] text-muted sm:mt-4 sm:text-[1.0625rem] sm:leading-8">{step.text}</p>
                  </div>
                ))}
              </div>
              <div aria-hidden className="mt-2 flex gap-2 sm:mt-6">
                {steps.map((step, index) => (
                  <i key={step.title} className={`story-dot h-1 flex-1 overflow-hidden rounded-full bg-border ${STEP_TONES[index]}`} style={{ "--i": index } as React.CSSProperties}>
                    <b className="tone-fill block h-full origin-left rounded-full" />
                  </i>
                ))}
              </div>
            </div>

            <div aria-hidden className="story-screen halo min-w-0">
              <div className="relative h-[16.25rem] overflow-hidden rounded-[1.05rem] bg-[#070c0a] font-mono text-[0.75rem] leading-6 text-emerald-50/85 sm:h-[26rem] sm:text-[0.8125rem] sm:leading-7">
                <div className="flex items-center gap-1.5 border-b border-white/10 bg-white/[0.03] px-4 py-2.5">
                  <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/80" />
                  <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/80" />
                  <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]/80" />
                  <span className="ml-3 text-[0.6875rem] text-emerald-50/45">passpath.org · VLANs and trunks</span>
                </div>

                {/* 1: the lesson */}
                <div className="story-scene absolute inset-x-0 bottom-0 top-10 p-4 font-sans sm:p-8" style={{ "--i": 0 } as React.CSSProperties}>
                  <p className="font-mono text-[0.6875rem] text-emerald-400">LESSON · 6 MIN READ</p>
                  <p className="mt-2 text-xl font-semibold text-white sm:text-2xl">What a VLAN does</p>
                  <p className="mt-3 text-sm leading-6 text-emerald-50/65 max-sm:hidden">A VLAN splits one switch into separate networks. Ports in VLAN 10 can&apos;t hear ports in VLAN 20, even on the same switch.</p>
                  <div className="mt-4 flex items-center gap-2 font-mono text-[0.6875rem] sm:mt-5 sm:gap-3">
                    {["VLAN 10", "VLAN 10", "VLAN 20", "VLAN 20"].map((vlan, index) => (
                      <span key={index} className={`story-line flex-1 rounded-lg border px-2 py-3 text-center ${index < 2 ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300" : "border-sky-400/40 bg-sky-400/10 text-sky-300"}`} style={{ "--j": index, "--lines": 4 } as React.CSSProperties}>
                        {vlan}
                      </span>
                    ))}
                  </div>
                  <p className="mt-4 rounded-lg bg-white/[0.05] px-3 py-2 font-mono text-[0.75rem] text-emerald-50/80 sm:mt-5">S1(config)# vlan 10</p>
                </div>

                {/* 2: typing it */}
                <div className="story-scene absolute inset-x-0 bottom-0 top-10 p-4 text-[0.6875rem] sm:p-8 sm:text-[0.8125rem]" style={{ "--i": 1 } as React.CSSProperties}>
                  {[
                    ["S1(config)#", "vlan 10"],
                    ["S1(config-vlan)#", "name SALES"],
                    ["S1(config-vlan)#", "interface range fa0/1 - 12"],
                    ["S1(config-if-range)#", "switchport mode access"],
                    ["S1(config-if-range)#", "switchport access vlan 10"],
                    ["S1(config-if-range)#", "end"],
                    ["S1#", "show vlan brief"],
                    ["", "10   SALES    active    Fa0/1, Fa0/2, Fa0/3 ..."],
                  ].map(([prompt, text], index) => (
                    <p key={index} className="story-line truncate" style={{ "--j": index, "--lines": 8 } as React.CSSProperties}>
                      {prompt && <span className="text-emerald-50/45">{prompt} </span>}
                      <span className={prompt ? "" : "text-emerald-300"}>{text}</span>
                    </p>
                  ))}
                </div>

                {/* 3: checked */}
                <div className="story-scene absolute inset-x-0 bottom-0 top-10 flex flex-col justify-center gap-1.5 p-3 text-[0.6875rem] sm:gap-3 sm:p-8 sm:text-[0.8125rem]" style={{ "--i": 2 } as React.CSSProperties}>
                  {["Task 1 · VLAN 10 exists and is named SALES", "Task 2 · Fa0/1 to Fa0/12 are access ports in VLAN 10", "Task 3 · PC1 can ping PC2"].map((task, index) => (
                    <p key={task} className="story-line flex items-center gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.08] px-3 py-1.5 leading-5 text-emerald-200 sm:px-4 sm:py-3 sm:leading-7" style={{ "--j": index, "--lines": 3.4 } as React.CSSProperties}>
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-[#04140e] sm:h-6 sm:w-6">✓</span>
                      {task}
                    </p>
                  ))}
                  <p className="story-line text-center text-emerald-300 sm:mt-2" style={{ "--j": 3, "--lines": 3.4 } as React.CSSProperties}>Lab complete · 3 of 3 tasks</p>
                </div>

                {/* 4: the exam */}
                <div className="story-scene absolute inset-x-0 bottom-0 top-10 flex items-center gap-4 p-4 sm:gap-10 sm:p-8" style={{ "--i": 3 } as React.CSSProperties}>
                  <div className="relative shrink-0">
                    <svg viewBox="0 0 36 36" className="story-dial h-24 w-24 sm:h-36 sm:w-36">
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="2.6" />
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#34d399" strokeWidth="2.6" strokeLinecap="round" pathLength="100" />
                    </svg>
                    <p className="absolute inset-0 flex flex-col items-center justify-center font-sans">
                      <span className="text-2xl font-semibold text-white sm:text-4xl">86%</span>
                      <span className="text-[0.625rem] text-emerald-50/50">PASS</span>
                    </p>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5 text-[0.6875rem] leading-5 sm:space-y-2.5 sm:leading-7">
                    <p className="truncate text-emerald-50/50">Practice exam · 120 minutes</p>
                    {[["Network access", 0.92], ["IP connectivity", 0.84], ["IP services", 0.7], ["Security", 0.88]].map(([domain, score]) => (
                      <p key={domain}>
                        <span className="flex justify-between text-emerald-50/70">
                          <span>{domain}</span>
                          <span>{Math.round(Number(score) * 100)}%</span>
                        </span>
                        <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-white/10 sm:mt-1">
                          <b className="story-bar block h-full origin-left rounded-full bg-gradient-to-r from-emerald-400 to-sky-400" style={{ width: `${Number(score) * 100}%` }} />
                        </span>
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What's inside */}
      <section id="inside" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20">
        <ScrollReveal className="max-w-2xl">
          <p className="kicker">What&apos;s inside</p>
          <h2 className="mt-4 text-3xl leading-tight sm:text-[2.6rem]">Built for practice, not for watching.</h2>
        </ScrollReveal>
        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-6">
          <Tile tone="tone-emerald" className="lg:col-span-4" title="A Cisco CLI that behaves like the real one" text="Routers and switches with config modes, show commands, tab completion and ? help. Nothing to install, nothing to buy.">
            <pre className="w-full min-w-0 overflow-x-auto rounded-xl bg-[#070c0a] px-4 py-3 font-mono text-[0.6875rem] leading-6 text-emerald-50/85 sm:text-[0.75rem]">
              <span className="block"><span className="text-emerald-50/45">S1(config)# </span>interface range fa0/1 - 12</span>
              <span className="block"><span className="text-emerald-50/45">S1(config-if-range)# </span>switchport mode ?</span>
              <span className="tick block text-sky-300/90" style={{ "--i": 0 } as React.CSSProperties}>  access   Set trunking mode to ACCESS unconditionally</span>
              <span className="tick block text-sky-300/90" style={{ "--i": 0.3 } as React.CSSProperties}>  trunk    Set trunking mode to TRUNK unconditionally</span>
              <span className="caret block"><span className="text-emerald-50/45">S1(config-if-range)# </span>switchport mode acc</span>
            </pre>
          </Tile>
          <Tile tone="tone-sky" className="lg:col-span-2" delay={110} title="Checked, task by task" text="The lab reads your running config and the live network, so any correct answer counts.">
            <ul className="w-full space-y-2 font-mono text-[0.75rem]">
              {["VLAN 10 created", "Ports assigned", "Trunk carries VLAN 10"].map((task, index) => (
                <li key={task} className="tick flex items-center gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2" style={{ "--i": index } as React.CSSProperties}>
                  <span className="text-emerald-500">✓</span> {task}
                </li>
              ))}
            </ul>
          </Tile>
          <Tile tone="tone-rose" className="lg:col-span-2" title="Troubleshooting labs" text="Networks that start broken. Find the fault with show commands, then fix it, like a real ticket.">
            <div className="w-full space-y-2 font-mono text-[0.75rem]">
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/[0.08] px-3 py-2 text-rose-500 dark:text-rose-300">Gi0/1 · wrong subnet mask</p>
              <p className="pl-3 text-muted">↓ show ip interface brief</p>
              <p className="tick rounded-lg border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2 text-emerald-700 dark:text-emerald-300" style={{ "--i": 1 } as React.CSSProperties}>✓ PC1 reaches PC3</p>
            </div>
          </Tile>
          <Tile tone="tone-violet" className="lg:col-span-2" delay={110} title="Timed exams and a readiness score" text="Practice exams under the clock, then a score for each exam domain so you know what to go back to.">
            <div className="flex w-full items-end gap-5">
              <svg viewBox="0 0 36 36" className="dial h-20 w-20 shrink-0" aria-hidden>
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="3" />
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="#34d399" strokeWidth="3" strokeLinecap="round" pathLength="100" />
              </svg>
              <div className="bars flex h-20 min-w-0 flex-1 items-end gap-1.5">
                {[0.85, 0.6, 0.95, 0.7, 0.5].map((height, index) => (
                  <i key={index} style={{ height: `${height * 100}%`, "--i": index } as React.CSSProperties} />
                ))}
              </div>
            </div>
          </Tile>
          <Tile tone="tone-amber" className="lg:col-span-2" delay={220} title="Subnetting drills" text="Quick-fire subnet questions until /27 boundaries are something you just see.">
            <div className="w-full font-mono text-[0.75rem]">
              <p className="text-muted">192.168.10.77 /27</p>
              <p className="mt-2 flex gap-1">
                {"01001101".split("").map((bit, index) => (
                  <span key={index} className={`flex h-8 flex-1 items-center justify-center rounded-md border border-border ${index < 3 ? "bit" : "text-muted"}`} style={{ "--i": index } as React.CSSProperties}>
                    {bit}
                  </span>
                ))}
              </p>
              <p className="mt-2 text-emerald-700 dark:text-emerald-300">network .64 · broadcast .95</p>
            </div>
          </Tile>
        </div>
      </section>

      {/* Courses */}
      <section id="courses" className="scroll-mt-24 border-y border-border bg-surface-secondary/40">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
          <ScrollReveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="kicker">Courses</p>
              <h2 className="mt-4 text-3xl sm:text-[2.6rem]">What you can study now</h2>
            </div>
            <Link href="/courses" className="btn btn-glass btn-sm">
              All courses <span aria-hidden className="arrow">→</span>
            </Link>
          </ScrollReveal>
          <div className="mt-10">
            <Suspense fallback={<p className="text-sm text-muted">Loading courses…</p>}>
              <PublishedCourses />
            </Suspense>
          </div>
        </div>
      </section>

      {/* A note from the person behind it. Edit the wording in NOTE above. */}
      <section id="about" className="mx-auto max-w-3xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-20">
        <p className="kicker">Why this exists</p>
        <div data-scrub className="scrub-words mt-6 space-y-5 text-xl font-medium leading-9 sm:text-[1.5rem] sm:leading-[2.6rem]" style={{ "--n": NOTE_WORDS.flat().length + 12 } as React.CSSProperties}>
          {NOTE_WORDS.map((words, paragraph) => (
            <p key={paragraph} className="scrub-words">
              {words.map((word, index) => (
                <span key={index} style={{ "--i": (paragraph ? NOTE_WORDS[0].length : 0) + index } as React.CSSProperties}>
                  {word}{" "}
                </span>
              ))}
              {paragraph === 1 && (
                <span style={{ "--i": NOTE_WORDS.flat().length } as React.CSSProperties}>
                  If something is wrong or unclear, <Link href="/contact" className="text-link">tell me</Link>. I read every message.
                </span>
              )}
            </p>
          ))}
        </div>
        <ScrollReveal>
          <p className="mt-8 flex items-center gap-3 text-sm text-muted">
            <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-sky-400 font-semibold text-[#04140e]">DB</span>
            <span>
              <span className="block text-base font-semibold text-foreground">Darmani Benjamin</span>
              built PassPath
            </span>
          </p>
        </ScrollReveal>
      </section>

      {/* Questions */}
      <section id="faq" className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[18rem_1fr] lg:gap-16">
          <ScrollReveal fx="left">
            <p className="kicker">Questions</p>
            <h2 className="mt-4 text-3xl sm:text-[2.6rem] sm:leading-tight">Before you sign up</h2>
          </ScrollReveal>
          <div className="min-w-0 space-y-3">
            {questions.map((item, index) => (
              <ScrollReveal key={item.q} delay={index * 90} fx="right">
                <details className="faq spot group px-5 sm:px-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[1.0625rem] font-medium [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/40 font-mono text-emerald-600 transition duration-300 group-open:rotate-45 group-open:bg-emerald-500 group-open:text-[#04140e] dark:text-emerald-400">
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
      <section className="mx-auto max-w-6xl px-5 pb-14 sm:px-8 sm:pb-20">
        <ScrollReveal fx="zoom">
          <div className="halo">
            <div className="relative overflow-hidden rounded-[1.05rem] bg-[#061511] px-6 py-14 text-center text-emerald-50 sm:px-12 sm:py-20">
              <div aria-hidden className="absolute inset-0 opacity-60 [background-image:linear-gradient(rgba(110,231,183,.07)_1px,transparent_1px),linear-gradient(90deg,rgba(110,231,183,.07)_1px,transparent_1px)] [background-size:3.25rem_3.25rem] [mask-image:radial-gradient(ellipse_at_center,#000_30%,transparent_75%)]">
                {[12, 31, 52, 71, 88].map((left, index) => (
                  <i key={left} className="beam" style={{ left: `${left}%`, "--i": index } as React.CSSProperties} />
                ))}
              </div>
              <div aria-hidden className="absolute left-1/2 top-0 h-64 w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/30 blur-[90px]" />
              <div className="relative">
                <h2 className="mx-auto max-w-3xl text-3xl font-semibold text-white sm:text-5xl sm:leading-[1.1]">
                  Your first lab takes about <span className="shimmer">ten minutes</span>.
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-[0.9375rem] leading-7 text-emerald-50/70">Make an account, open lesson one, and see if this way of studying suits you.</p>
                <div className="mt-8 flex justify-center">
                  <Suspense
                    fallback={
                      <Link href="/register" className="btn btn-glow">
                        Create your account
                      </Link>
                    }
                  >
                    <LastCallButton />
                  </Suspense>
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      <SiteFooter />
    </main>
  );
}


import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/ui/site-header";

export const instant = false;

const courseData = {
  ccna: {
    name: "CCNA",
    fullName: "Cisco Certified Network Associate",
    category: "NETWORKING",
    level: "Beginner to Intermediate",
    description:
      "Develop the knowledge and practical skills needed to understand, configure and troubleshoot modern computer networks.",
    overview:
      "Build a strong foundation in networking, from understanding how devices communicate to configuring and troubleshooting network infrastructure.",
    modules: [
      {
        number: "01",
        title: "Networking Fundamentals",
        description:
          "Understand network devices, network types, topologies, protocols and communication models.",
      },
      {
        number: "02",
        title: "IP Addressing and Subnetting",
        description:
          "Learn IPv4, IPv6, subnet masks, subnet calculations and address planning.",
      },
      {
        number: "03",
        title: "Network Access",
        description:
          "Explore Ethernet, switching, VLANs, trunking and spanning tree concepts.",
      },
      {
        number: "04",
        title: "IP Connectivity",
        description:
          "Study routing fundamentals, static routes, routing tables and OSPF concepts.",
      },
      {
        number: "05",
        title: "IP Services",
        description:
          "Understand DHCP, DNS, NAT, NTP and other common network services.",
      },
      {
        number: "06",
        title: "Security Fundamentals",
        description:
          "Explore access control, device security, common threats and network protection.",
      },
      {
        number: "07",
        title: "Automation and Programmability",
        description:
          "Introduction to network automation, APIs, controllers and configuration management.",
      },
      {
        number: "08",
        title: "Practical Labs and Exam Preparation",
        description:
          "Apply your knowledge through practical exercises, troubleshooting and mock assessments.",
      },
    ],
  },

  "security-plus": {
    name: "Security+",
    fullName: "CompTIA Security+",
    category: "CYBERSECURITY",
    level: "Beginner to Intermediate",
    description:
      "Develop practical cybersecurity knowledge covering threats, vulnerabilities, security operations and risk management.",
    overview:
      "Build an understanding of how organizations identify threats, protect systems, manage security risks and respond to incidents.",
    modules: [
      {
        number: "01",
        title: "General Security Concepts",
        description:
          "Learn security principles, controls, authentication and fundamental terminology.",
      },
      {
        number: "02",
        title: "Threats and Vulnerabilities",
        description:
          "Explore attack types, vulnerabilities, indicators and threat analysis.",
      },
      {
        number: "03",
        title: "Security Architecture",
        description:
          "Understand secure network design, infrastructure and system architecture.",
      },
      {
        number: "04",
        title: "Security Operations",
        description:
          "Study monitoring, incident response, endpoint security and security procedures.",
      },
      {
        number: "05",
        title: "Security Program Management",
        description:
          "Explore governance, risk management, policies and compliance concepts.",
      },
      {
        number: "06",
        title: "Practical Security Exercises",
        description:
          "Apply security concepts through scenarios, exercises and practice assessments.",
      },
    ],
  },

  "a-plus": {
    name: "A+",
    fullName: "CompTIA A+",
    category: "IT SUPPORT",
    level: "Beginner",
    description:
      "Build the foundational technical skills needed to troubleshoot computers, operating systems and everyday IT problems.",
    overview:
      "Develop practical IT support knowledge, including computer hardware, operating systems, troubleshooting and technical support.",
    modules: [
      {
        number: "01",
        title: "Computer Hardware",
        description:
          "Understand processors, memory, storage, motherboards and computer components.",
      },
      {
        number: "02",
        title: "Networking Basics",
        description:
          "Learn network devices, connectivity, wireless technologies and basic troubleshooting.",
      },
      {
        number: "03",
        title: "Operating Systems",
        description:
          "Explore operating system installation, configuration and administration.",
      },
      {
        number: "04",
        title: "Troubleshooting",
        description:
          "Develop a structured approach to diagnosing and resolving technical problems.",
      },
      {
        number: "05",
        title: "Security and Support",
        description:
          "Understand endpoint security, safe computing and professional IT support practices.",
      },
      {
        number: "06",
        title: "Practical IT Exercises",
        description:
          "Apply your knowledge to common hardware, software and support scenarios.",
      },
    ],
  },

  "network-plus": {
    name: "Network+",
    fullName: "CompTIA Network+",
    category: "NETWORKING",
    level: "Beginner to Intermediate",
    description:
      "Understand network technologies, infrastructure, operations, security and troubleshooting.",
    overview:
      "Build the skills to understand, maintain and troubleshoot networks across different environments.",
    modules: [
      {
        number: "01",
        title: "Networking Concepts",
        description:
          "Explore network models, protocols, ports, topologies and network architecture.",
      },
      {
        number: "02",
        title: "Network Implementation",
        description:
          "Understand switching, routing, wireless technologies and network configuration.",
      },
      {
        number: "03",
        title: "Network Operations",
        description:
          "Learn monitoring, documentation, availability and network management.",
      },
      {
        number: "04",
        title: "Network Security",
        description:
          "Explore common threats, network hardening and security controls.",
      },
      {
        number: "05",
        title: "Network Troubleshooting",
        description:
          "Develop systematic approaches to diagnosing network connectivity problems.",
      },
      {
        number: "06",
        title: "Practical Labs and Exam Preparation",
        description:
          "Reinforce your knowledge with practical scenarios and practice assessments.",
      },
    ],
  },

  ccnp: {
    name: "CCNP",
    fullName: "Cisco Certified Network Professional",
    category: "NETWORKING",
    level: "Advanced",
    description:
      "Develop advanced networking skills in enterprise infrastructure, routing, network services and troubleshooting.",
    overview:
      "Build on networking fundamentals and explore the advanced concepts involved in designing, implementing and troubleshooting enterprise networks.",
    modules: [
      {
        number: "01",
        title: "Advanced Routing",
        description:
          "Explore advanced routing concepts, route selection and routing protocol behavior.",
      },
      {
        number: "02",
        title: "Enterprise Infrastructure",
        description:
          "Understand enterprise network architecture and infrastructure design.",
      },
      {
        number: "03",
        title: "Advanced Network Services",
        description:
          "Study network services, availability and infrastructure operations.",
      },
      {
        number: "04",
        title: "Network Security",
        description:
          "Explore enterprise security architecture and network protection.",
      },
      {
        number: "05",
        title: "Automation",
        description:
          "Develop knowledge of APIs, automation tools and programmable infrastructure.",
      },
      {
        number: "06",
        title: "Advanced Troubleshooting",
        description:
          "Apply structured troubleshooting to complex enterprise network scenarios.",
      },
    ],
  },
};

type CourseSlug = keyof typeof courseData;

export default async function CoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (!Object.prototype.hasOwnProperty.call(courseData, slug)) {
    notFound();
  }

  const course = courseData[slug as CourseSlug];

  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      {/* Course introduction */}
      <section className="relative isolate overflow-hidden border-b border-border px-6 py-20">
        <div className="pointer-events-none absolute right-0 top-0 -z-10 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />

        <div className="mx-auto max-w-7xl">
          <Link
            href="/courses"
            className="text-sm text-muted transition hover:text-emerald-500"
          >
            ← All certification programs
          </Link>

          <div className="mt-12 max-w-3xl">
            <span className="inline-flex rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs font-semibold tracking-wider text-emerald-600 dark:text-emerald-300">
              {course.category}
            </span>

            <h1 className="mt-6 text-5xl font-semibold tracking-tight sm:text-6xl">
              {course.name}
            </h1>

            <p className="mt-3 text-lg text-muted">
              {course.fullName}
            </p>

            <p className="mt-7 max-w-2xl text-sm leading-8 text-muted sm:text-base">
              {course.description}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <span className="rounded-full border border-border bg-surface px-4 py-2 text-xs text-muted">
                {course.level}
              </span>

              <span className="rounded-full border border-border bg-surface px-4 py-2 text-xs text-muted">
                {course.modules.length} learning modules
              </span>
            </div>

            <div className="mt-10 flex flex-wrap gap-4">
              <Link
                href={`/courses/${slug}/learn`}
                className="rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                Start learning →
              </Link>

              <a
                href="#curriculum"
                className="rounded-full border border-border px-7 py-3.5 text-sm font-medium transition hover:border-emerald-400/40"
              >
                View curriculum
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Course overview */}
      <section className="mx-auto grid max-w-7xl gap-12 px-6 py-20 lg:grid-cols-[1fr_320px] lg:px-10">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">
            COURSE OVERVIEW
          </p>

          <h2 className="mt-4 text-3xl font-semibold tracking-tight">
            What you'll learn
          </h2>

          <p className="mt-6 max-w-3xl text-sm leading-8 text-muted">
            {course.overview}
          </p>

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {[
              "Understand key certification concepts",
              "Practice with structured exercises",
              "Apply knowledge to real-world scenarios",
              "Prepare through assessments and mock exams",
            ].map((item) => (
              <div
                key={item}
                className="flex gap-3 rounded-xl border border-border bg-surface p-4"
              >
                <span className="text-emerald-500">✓</span>
                <span className="text-sm text-muted">{item}</span>
              </div>
            ))}
          </div>
        </div>

        <aside className="h-fit rounded-2xl border border-border bg-surface p-6">
          <p className="text-xs font-semibold tracking-wider text-muted">
            YOUR LEARNING PATH
          </p>

          <div className="mt-6 space-y-5">
            <div>
              <p className="font-medium">Structured lessons</p>
              <p className="mt-1 text-xs leading-6 text-muted">
                Learn concepts step by step.
              </p>
            </div>

            <div>
              <p className="font-medium">Interactive practice</p>
              <p className="mt-1 text-xs leading-6 text-muted">
                Apply your knowledge through exercises and labs.
              </p>
            </div>

            <div>
              <p className="font-medium">Module assessments</p>
              <p className="mt-1 text-xs leading-6 text-muted">
                Test your understanding as you progress.
              </p>
            </div>

            <div>
              <p className="font-medium">Final mock exam</p>
              <p className="mt-1 text-xs leading-6 text-muted">
                Measure your readiness before the certification exam.
              </p>
            </div>
          </div>
        </aside>
      </section>

      {/* Curriculum */}
      <section
        id="curriculum"
        className="border-y border-border bg-surface-secondary"
      >
        <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-500">
            COURSE CURRICULUM
          </p>

          <h2 className="mt-4 text-3xl font-semibold tracking-tight">
            Your learning roadmap
          </h2>

          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
            Each module will contain lessons, practical activities and
            assessments. This is our initial curriculum outline; we'll refine
            it against the applicable official certification objectives before
            publishing the course.
          </p>

          <div className="mt-10 space-y-4">
            {course.modules.map((module) => (
              <article
                key={module.number}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6 sm:flex-row sm:items-start"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-sm font-semibold text-emerald-600 dark:text-emerald-300">
                  {module.number}
                </span>

                <div>
                  <h3 className="font-semibold">{module.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">
                    {module.description}
                  </p>
                </div>

                <span className="shrink-0 text-xs text-muted sm:ml-auto">
                  Coming soon
                </span>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Final call to action */}
      <section className="px-6 py-24 text-center">
        <h2 className="text-3xl font-semibold tracking-tight">
          Ready to begin?
        </h2>

        <p className="mt-4 text-sm text-muted">
          Your certification journey starts with building the right foundation.
        </p>

        <Link
          href={`/courses/${slug}/learn`}
          className="mt-8 inline-block rounded-full bg-primary px-8 py-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
        >
          Start learning →
        </Link>
      </section>

      <footer className="border-t border-border px-6 py-8">
        <div className="mx-auto max-w-7xl text-xs text-muted">
          © CERTPATH. All rights reserved.
        </div>
      </footer>
    </main>
  );
}

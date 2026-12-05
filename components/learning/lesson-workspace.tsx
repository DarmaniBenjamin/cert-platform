
"use client";

import Link from "next/link";
import { useState } from "react";
import { SiteHeader } from "@/components/ui/site-header";

type Lesson = {
  title: string;
  duration: string;
  content: string[];
  keyPoints: string[];
};

type Module = {
  title: string;
  lessons: Lesson[];
};

const courseNames: Record<string, string> = {
  ccna: "CCNA",
  ccnp: "CCNP",
  "security-plus": "Security+",
  "a-plus": "A+",
  "network-plus": "Network+",
};

const ccnaModules: Module[] = [
  {
    title: "Networking Fundamentals",
    lessons: [
      {
        title: "Introduction to Computer Networks",
        duration: "10 min",
        content: [
          "A computer network is a group of interconnected devices that communicate and share information. These devices can include computers, servers, printers, switches and routers.",
          "Networks allow users and systems to share resources, access services and communicate with devices locally or across different geographical locations.",
          "A network can be as small as two connected computers or as large as the global internet.",
        ],
        keyPoints: [
          "Networks connect devices so they can communicate.",
          "Devices can share data and resources.",
          "The internet is a large interconnected network of networks.",
        ],
      },
      {
        title: "Types of Networks",
        duration: "12 min",
        content: [
          "Networks are commonly classified according to their geographical coverage and purpose.",
          "A Local Area Network (LAN) connects devices within a limited area, such as a home, office or school.",
          "A Wide Area Network (WAN) connects networks across larger geographical distances. Organizations often use WAN connections to connect multiple offices.",
          "A Wireless LAN (WLAN) provides network access through wireless technologies such as Wi-Fi.",
        ],
        keyPoints: [
          "LAN: Covers a limited geographical area.",
          "WAN: Connects networks across larger distances.",
          "WLAN: Provides wireless local network connectivity.",
        ],
      },
      {
        title: "Network Devices",
        duration: "15 min",
        content: [
          "Network devices perform different roles in allowing information to travel between connected systems.",
          "A switch connects devices within a local network and forwards Ethernet frames using MAC addresses.",
          "A router connects different networks and forwards packets using IP addresses.",
          "An access point allows wireless devices to connect to a network.",
          "A firewall controls network traffic according to configured security rules.",
        ],
        keyPoints: [
          "Switches forward frames within a LAN.",
          "Routers forward packets between networks.",
          "Access points provide wireless connectivity.",
          "Firewalls enforce traffic security policies.",
        ],
      },
    ],
  },
  {
    title: "IP Addressing and Subnetting",
    lessons: [
      {
        title: "Understanding IPv4 Addresses",
        duration: "12 min",
        content: [
          "An IPv4 address is a 32-bit logical address used to identify an interface on an IP network.",
          "IPv4 addresses are normally written as four decimal numbers separated by periods. Each number represents eight bits and ranges from 0 to 255.",
          "For example, 192.168.1.10 is an IPv4 address.",
          "An IP address works together with a subnet mask or prefix length to identify the network portion and host portion of an address.",
        ],
        keyPoints: [
          "IPv4 addresses contain 32 bits.",
          "They are represented using four decimal octets.",
          "Subnet masks identify network and host portions.",
        ],
      },
      {
        title: "Subnet Masks and Prefix Lengths",
        duration: "15 min",
        content: [
          "A subnet mask identifies which bits of an IPv4 address represent the network and which represent the host.",
          "The prefix length is another way to express the number of network bits.",
          "For example, 192.168.1.10/24 uses a 24-bit network prefix.",
          "A /24 prefix corresponds to the subnet mask 255.255.255.0.",
        ],
        keyPoints: [
          "/24 means 24 network bits.",
          "255.255.255.0 is a common /24 subnet mask.",
          "The prefix length helps determine network boundaries.",
        ],
      },
    ],
  },
  {
    title: "Network Access",
    lessons: [
      {
        title: "Introduction to Ethernet Switching",
        duration: "12 min",
        content: [
          "Ethernet is widely used for wired local area networks.",
          "Ethernet switches learn the source MAC addresses of incoming frames and associate those addresses with switch ports.",
          "When a switch receives a frame, it uses its MAC address table to decide where to forward it.",
          "If the destination MAC address is unknown, the switch floods the frame within the relevant VLAN, except through the port on which it arrived.",
        ],
        keyPoints: [
          "Ethernet is a common wired LAN technology.",
          "Switches learn source MAC addresses.",
          "MAC address tables help switches forward frames.",
        ],
      },
      {
        title: "Understanding VLANs",
        duration: "15 min",
        content: [
          "A Virtual Local Area Network (VLAN) logically separates a switched network into different broadcast domains.",
          "Devices can belong to different VLANs even when they connect to the same physical switch.",
          "VLANs help organize networks, separate traffic and improve network administration.",
          "Communication between different VLANs requires Layer 3 routing.",
        ],
        keyPoints: [
          "VLANs create separate Layer 2 broadcast domains.",
          "A switch can support multiple VLANs.",
          "Inter-VLAN communication requires Layer 3 routing.",
        ],
      },
    ],
  },
  {
    title: "IP Connectivity",
    lessons: [
      {
        title: "Introduction to Routing",
        duration: "15 min",
        content: [
          "Routing is the process of selecting paths for packets to travel between different IP networks.",
          "Routers examine destination IP addresses and consult their routing tables when deciding where to forward packets.",
          "A routing table contains information about reachable networks and the paths used to reach them.",
          "Routes can be configured manually or learned through routing protocols.",
        ],
        keyPoints: [
          "Routers connect different IP networks.",
          "Routing tables guide packet forwarding.",
          "Routes can be static or dynamically learned.",
        ],
      },
      {
        title: "Static Routes",
        duration: "15 min",
        content: [
          "A static route is a route manually configured by a network administrator.",
          "Static routes can be useful in small networks or for specific routing requirements.",
          "A static route generally identifies a destination network and a next-hop address or exit interface.",
          "Unlike dynamic routing protocols, static routes do not automatically learn network paths from other routers.",
        ],
        keyPoints: [
          "Static routes are manually configured.",
          "They specify how to reach a destination network.",
          "They do not automatically learn new routes.",
        ],
      },
    ],
  },
];

const otherCourseModules: Record<string, Module[]> = {
  ccnp: [
    {
      title: "Advanced Routing",
      lessons: [
        {
          title: "Advanced Routing Concepts",
          duration: "15 min",
          content: [
            "Advanced routing builds on the fundamentals of IP routing and focuses on how larger networks select and maintain paths.",
            "Network engineers must understand route selection, routing information sources and how changes affect network reachability.",
          ],
          keyPoints: [
            "Routing decisions determine packet forwarding paths.",
            "Route selection depends on routing information and protocol rules.",
          ],
        },
      ],
    },
  ],
  "security-plus": [
    {
      title: "General Security Concepts",
      lessons: [
        {
          title: "Introduction to Cybersecurity",
          duration: "12 min",
          content: [
            "Cybersecurity involves protecting systems, networks, applications and information against unauthorized access, disruption and misuse.",
            "Security professionals use technical controls, policies and operational processes to reduce risk.",
          ],
          keyPoints: [
            "Cybersecurity protects systems and information.",
            "Security requires people, processes and technology.",
          ],
        },
      ],
    },
  ],
  "a-plus": [
    {
      title: "Computer Hardware",
      lessons: [
        {
          title: "Introduction to Computer Hardware",
          duration: "12 min",
          content: [
            "Computer hardware refers to the physical components that make up a computer system.",
            "Examples include the motherboard, processor, memory, storage devices, power supply and cooling components.",
          ],
          keyPoints: [
            "Hardware consists of physical computer components.",
            "Each component performs a specific role.",
          ],
        },
      ],
    },
  ],
  "network-plus": [
    {
      title: "Networking Concepts",
      lessons: [
        {
          title: "Introduction to Networking",
          duration: "12 min",
          content: [
            "Networking enables devices to communicate and exchange information.",
            "Understanding network protocols, addressing, infrastructure and connectivity is essential for maintaining reliable networks.",
          ],
          keyPoints: [
            "Networks allow devices to communicate.",
            "Protocols define communication rules.",
          ],
        },
      ],
    },
  ],
};

export function LessonWorkspace({
  courseSlug,
}: {
  courseSlug: string;
}) {
  const courseName = courseNames[courseSlug] ?? "Course";

  const modules =
    courseSlug === "ccna"
      ? ccnaModules
      : otherCourseModules[courseSlug] ?? [];

  const [selectedModule, setSelectedModule] = useState(0);
  const [selectedLesson, setSelectedLesson] = useState(0);
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const currentModule = modules[selectedModule];
  const currentLesson = currentModule?.lessons[selectedLesson];

  const totalLessons = modules.reduce(
    (total, module) => total + module.lessons.length,
    0
  );

  const progress =
    totalLessons === 0
      ? 0
      : Math.round((completedLessons.length / totalLessons) * 100);

  const lessonId = `${selectedModule}-${selectedLesson}`;

  function selectLesson(moduleIndex: number, lessonIndex: number) {
    setSelectedModule(moduleIndex);
    setSelectedLesson(lessonIndex);
    setSidebarOpen(false);
  }

  function markComplete() {
    setCompletedLessons((previous) =>
      previous.includes(lessonId)
        ? previous
        : [...previous, lessonId]
    );
  }

  function goToNextLesson() {
    if (!currentModule) return;

    if (selectedLesson < currentModule.lessons.length - 1) {
      selectLesson(selectedModule, selectedLesson + 1);
      return;
    }

    if (selectedModule < modules.length - 1) {
      selectLesson(selectedModule + 1, 0);
    }
  }

  const isCompleted = completedLessons.includes(lessonId);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      <div className="border-b border-border bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div>
            <Link
              href={`/courses/${courseSlug}`}
              className="text-xs text-muted transition hover:text-primary"
            >
              ← Back to {courseName} overview
            </Link>

            <p className="mt-2 text-sm font-semibold">
              {courseName} Learning Workspace
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="rounded-full border border-border px-4 py-2 text-xs font-medium lg:hidden"
          >
            {sidebarOpen ? "Hide lessons" : "Show lessons"}
          </button>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl lg:grid-cols-[300px_1fr]">
        <aside
          className={`${
            sidebarOpen ? "block" : "hidden"
          } border-b border-border bg-surface p-5 lg:block lg:min-h-[calc(100vh-150px)] lg:border-b-0 lg:border-r`}
        >
          <div className="mb-6">
            <p className="text-xs font-semibold tracking-wider text-muted">
              COURSE PROGRESS
            </p>

            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="text-muted">Completed</span>
              <span className="font-semibold">{progress}%</span>
            </div>

            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>

            <p className="mt-2 text-xs text-muted">
              {completedLessons.length} of {totalLessons} lessons completed
            </p>
          </div>

          <div className="space-y-6">
            {modules.map((module, moduleIndex) => (
              <div key={module.title}>
                <p className="mb-3 text-xs font-semibold text-muted">
                  MODULE {String(moduleIndex + 1).padStart(2, "0")}
                </p>

                <h3 className="mb-3 text-sm font-semibold">
                  {module.title}
                </h3>

                <div className="space-y-1">
                  {module.lessons.map((lesson, lessonIndex) => {
                    const id = `${moduleIndex}-${lessonIndex}`;
                    const completed = completedLessons.includes(id);
                    const active =
                      selectedModule === moduleIndex &&
                      selectedLesson === lessonIndex;

                    return (
                      <button
                        key={lesson.title}
                        type="button"
                        onClick={() =>
                          selectLesson(moduleIndex, lessonIndex)
                        }
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-xs transition ${
                          active
                            ? "bg-emerald-500/10 text-primary"
                            : "text-muted hover:bg-surface-secondary hover:text-foreground"
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                            completed
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : active
                                ? "border-emerald-500 text-emerald-500"
                                : "border-border"
                          }`}
                        >
                          {completed ? "✓" : lessonIndex + 1}
                        </span>

                        <span className="flex-1 leading-5">
                          {lesson.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        <section className="min-w-0 px-6 py-10 sm:px-10 lg:px-14">
          {currentLesson ? (
            <div className="mx-auto max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>Module {selectedModule + 1}</span>
                <span>/</span>
                <span>{currentModule.title}</span>
                <span>/</span>
                <span>{currentLesson.duration}</span>
              </div>

              <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">
                {currentLesson.title}
              </h1>

              <div className="mt-8 space-y-6">
                {currentLesson.content.map((paragraph, index) => (
                  <p
                    key={index}
                    className="text-sm leading-8 text-muted sm:text-base"
                  >
                    {paragraph}
                  </p>
                ))}
              </div>

              <div className="mt-12 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6">
                <h2 className="text-lg font-semibold">
                  Key takeaways
                </h2>

                <ul className="mt-5 space-y-4">
                  {currentLesson.keyPoints.map((point) => (
                    <li
                      key={point}
                      className="flex gap-3 text-sm leading-6 text-muted"
                    >
                      <span className="text-emerald-500">✓</span>
                      {point}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-10 flex flex-col gap-4 border-t border-border pt-7 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold">
                    {isCompleted ? "Lesson completed" : "Finished this lesson?"}
                  </p>

                  <p className="mt-1 text-xs text-muted">
                    {isCompleted
                      ? "You can revisit this lesson whenever you want."
                      : "Mark this lesson complete when you're ready."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={markComplete}
                  disabled={isCompleted}
                  className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-default disabled:opacity-60"
                >
                  {isCompleted ? "Completed ✓" : "Mark as complete"}
                </button>
              </div>

              <div className="mt-8 flex justify-end">
                <button
                  type="button"
                  onClick={goToNextLesson}
                  disabled={
                    selectedModule === modules.length - 1 &&
                    selectedLesson === currentModule.lessons.length - 1
                  }
                  className="rounded-full border border-border px-6 py-3 text-sm font-medium transition hover:border-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next lesson →
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">
              No lessons are available yet.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

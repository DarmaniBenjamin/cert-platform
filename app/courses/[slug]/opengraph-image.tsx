import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";
import { OG_SIZE, OG_TYPE, OgCard } from "@/lib/og/card";

/** The link preview for a course page: the course's own name and what's in it. */
export const alt = "PassPath course";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      fullName: true,
      level: true,
      isPublished: true,
      modules: { select: { lessons: { where: { isPublished: true }, select: { id: true } } } },
      assessments: { where: { isPublished: true, type: "MOCK" }, select: { id: true } },
    },
  });
  const ready = course?.isPublished ? course : null;
  const lessons = ready ? ready.modules.reduce((total, module) => total + module.lessons.length, 0) : 0;
  const exams = ready?.assessments.length ?? 0;
  // "CCNA Networking Fundamentals – Complete Beginner to CCNA 200-301": the name, then the rest as the subtitle.
  const [name, ...rest] = (ready?.fullName ?? "PassPath").split(/\s+[–—-]\s+/);

  return new ImageResponse(
    (
      <OgCard
        kicker={ready ? `Course · ${ready.level}` : "IT certification training"}
        title={name}
        subtitle={rest.length ? `${rest.join(" – ")}. Lessons, hands-on labs and timed mock exams.` : "Short lessons, hands-on Cisco CLI labs in your browser and timed mock exams."}
        chips={
          ready
            ? [ready.modules.length ? `${ready.modules.length} modules` : "", lessons ? `${lessons} lessons` : "", exams ? `${exams} mock exams` : ""].filter(Boolean)
            : ["Hands-on labs", "Mock exams"]
        }
        terminal={[
          { text: "SW1# show interfaces trunk" },
          { text: "Gi0/1  on  802.1q  trunking  99", tone: "muted" },
          { text: "SW1(config)# interface fa0/1" },
          { text: "SW1(config-if)# switchport" },
          { text: "port-security maximum 2", tone: "muted" },
          { text: "All tasks complete", tone: "ok", check: true },
        ]}
      />
    ),
    size
  );
}

import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";
import { OG_SIZE, OG_TYPE, OgCard } from "@/lib/og/card";

/** The link preview when a certificate is shared (on LinkedIn, for example): who earned it and for what. */
export const alt = "PassPath certificate of completion";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const certificate = /^PP-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(id)
    ? await prisma.certificate.findUnique({ where: { id }, select: { name: true, issuedAt: true, course: { select: { fullName: true } } } })
    : null;
  const month = certificate?.issuedAt.toLocaleDateString("en-US", { year: "numeric", month: "long", timeZone: "UTC" });

  return new ImageResponse(
    (
      <OgCard
        kicker="Certificate of completion"
        title={certificate?.name ?? "PassPath certificate"}
        subtitle={certificate ? `Completed ${certificate.course.fullName}.` : "Hands-on networking courses with graded Cisco CLI labs."}
        chips={certificate ? [month ?? "", id].filter(Boolean) : ["Hands-on labs"]}
        terminal={[
          { text: "OFFICE-R1# show ip route" },
          { text: "S*  0.0.0.0/0 via 203.0.113.1", tone: "muted" },
          { text: "C:\\> ping 198.51.100.10" },
          { text: "Reply from 198.51.100.10", tone: "muted" },
          { text: "Every lab complete", tone: "ok", check: true },
        ]}
      />
    ),
    size
  );
}

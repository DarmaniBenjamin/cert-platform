import { ImageResponse } from "next/og";
import { OG_SIZE, OG_TYPE, OgCard } from "@/lib/og/card";

/** The link preview for the home page and every page without its own. */
export const alt = "PassPath: pass the CCNA with short lessons, Cisco CLI labs in your browser and timed mock exams";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default function Image() {
  return new ImageResponse(
    (
      <OgCard
        kicker="CCNA 200-301 training"
        title="Pass the CCNA by doing it."
        subtitle="Short lessons, real Cisco commands in your browser, and timed mock exams with labs."
        chips={["Hands-on labs", "Troubleshooting", "Mock exams"]}
        terminal={[
          { text: "R1(config)# router ospf 1" },
          { text: "R1(config-router)# network 10.0.12.0" },
          { text: "0.0.0.3 area 0", tone: "muted" },
          { text: "%OSPF-5-ADJCHG: Nbr 2.2.2.2 FULL", tone: "log" },
          { text: "R1# ping 8.8.8.8" },
          { text: "!!!!! Success rate is 100 percent", tone: "ok" },
          { text: "Task 3 of 5 complete", tone: "ok", check: true },
        ]}
      />
    ),
    size
  );
}

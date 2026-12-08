/* eslint-disable @next/next/no-img-element -- course images can be any https:// address or an uploaded /media/… file */

type Kind = "network" | "security" | "cloud" | "server" | "general";

/** Picks the drawing from the course's category, provider and name. */
function kindOf(text: string): Kind {
  const t = text.toLowerCase();
  if (/secur|cyber|ethical|pentest|defen/.test(t)) return "security";
  if (/cloud|aws|azure|gcp/.test(t)) return "cloud";
  if (/server|linux|windows|system|admin/.test(t)) return "server";
  if (/network|cisco|ccna|ccnp|rout|switch|juniper|comptia network/.test(t)) return "network";
  return "general";
}

/** "CCNA Fundamentals" → "CCNA"; "Network Plus" → "NP". */
function badgeText(name: string) {
  const first = name.trim().split(/\s+/)[0] ?? "";
  if (first.length >= 2 && first.length <= 5 && first === first.toUpperCase()) return first;
  return name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 4)
    .toUpperCase();
}

function Glyph({ kind }: { kind: Kind }) {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "network":
      // The classic router symbol: a disc with two arrows in and two arrows out.
      return (
        <g {...stroke}>
          <ellipse cx="24" cy="20" rx="14" ry="6.5" />
          <path d="M10 20v7c0 3.6 6.3 6.5 14 6.5s14-2.9 14-6.5v-7" />
          <g strokeWidth="1.9">
            <path d="M14.5 17.5h6M18.5 15.6l2 1.9-2 1.9" />
            <path d="M33.5 22.5h-6M29.5 20.6l-2 1.9 2 1.9" />
            <path d="M27.5 17.5h6M31.5 15.6l2 1.9-2 1.9" />
            <path d="M20.5 22.5h-6M16.5 20.6l-2 1.9 2 1.9" />
          </g>
        </g>
      );
    case "security":
      return (
        <g {...stroke}>
          <path d="M24 10l11 4v7c0 7-4.8 11.5-11 14-6.2-2.5-11-7-11-14v-7z" />
          <path d="M19 22.5l3.5 3.5 6.5-7" />
        </g>
      );
    case "cloud":
      return (
        <g {...stroke}>
          <path d="M16 31h17a6 6 0 0 0 .8-11.95A8.5 8.5 0 0 0 17.3 21 5 5 0 0 0 16 31z" />
        </g>
      );
    case "server":
      return (
        <g {...stroke}>
          <rect x="12" y="12" width="24" height="9" rx="2" />
          <rect x="12" y="24" width="24" height="9" rx="2" />
          <path d="M17 16.5h.01M17 28.5h.01M22 16.5h9M22 28.5h9" />
        </g>
      );
    default:
      return (
        <g {...stroke}>
          <path d="M14 13h14a6 6 0 0 1 6 6v14H20a6 6 0 0 1-6-6z" />
          <path d="M20 20h8M20 25h6" />
        </g>
      );
  }
}

/**
 * A course's icon: its own image when one is set in Admin → Courses,
 * otherwise a badge drawn from the course's subject with its short name (e.g. CCNA).
 */
export function CourseIcon({
  name,
  category = "",
  provider = "",
  imageUrl = null,
  size = 56,
}: {
  name: string;
  category?: string;
  provider?: string;
  imageUrl?: string | null;
  size?: number;
}) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-lg border border-border bg-surface object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  const kind = kindOf(`${category} ${provider} ${name}`);
  const label = badgeText(name);
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role="img"
      aria-label={`${name} icon`}
      className="shrink-0 rounded-lg text-emerald-300 shadow-[3px_3px_0_0_rgba(16,185,129,0.25)]"
    >
      <rect width="48" height="48" rx="10" fill="#0b1411" />
      <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="9.25" fill="none" stroke="rgba(52,211,153,0.35)" strokeWidth="1.5" />
      <g transform="translate(0 -3) scale(1)">
        <Glyph kind={kind} />
      </g>
      <text
        x="24"
        y="43"
        textAnchor="middle"
        fontFamily="var(--font-code), ui-monospace, monospace"
        fontSize={label.length > 4 ? 6.2 : 7.4}
        fontWeight="700"
        letterSpacing="0.6"
        fill="#6ee7b7"
      >
        {label}
      </text>
    </svg>
  );
}

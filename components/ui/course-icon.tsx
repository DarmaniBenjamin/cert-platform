/* eslint-disable @next/next/no-img-element -- course images can be any https:// address or an uploaded /media/… file */

import { useId } from "react";

type Kind = "starter" | "routing" | "mesh" | "security" | "cloud" | "server" | "general";

/** Picks the drawing from the course's category, provider and name. */
function kindOf(text: string): Kind {
  const t = text.toLowerCase();
  if (/secur|cyber|ethical|pentest|defen/.test(t)) return "security";
  if (/cloud|aws|azure|gcp/.test(t)) return "cloud";
  if (/server|linux|windows|system|admin/.test(t)) return "server";
  // Networking courses get a drawing for how far along the track they are.
  if (/ccnp|ccie|encor|enarsi|professional|enterprise/.test(t)) return "mesh";
  if (/starter|first network|intro|essentials/.test(t)) return "starter";
  if (/network|cisco|ccna|rout|switch|juniper/.test(t)) return "routing";
  return "general";
}

/** Each kind has its own pair of colours, so courses are easy to tell apart at a glance. */
const TILE: Record<Kind, [string, string]> = {
  starter: ["#bef264", "#16a34a"],
  routing: ["#6ee7b7", "#059669"],
  mesh: ["#7dd3fc", "#4f46e5"],
  security: ["#fda4af", "#e11d48"],
  cloud: ["#a5f3fc", "#0284c7"],
  server: ["#c4b5fd", "#7c3aed"],
  general: ["#99f6e4", "#0f766e"],
};

function Glyph({ kind }: { kind: Kind }) {
  const stroke = { fill: "none", stroke: "#fff", strokeWidth: 2.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "starter":
      // A network socket: where every first network starts.
      return (
        <g {...stroke}>
          <path d="M13 15.5h22v15h-5.5v4h-11v-4H13z" />
          <path d="M19 15.5v5M24 15.5v5M29 15.5v5" />
        </g>
      );
    case "routing":
      // Traffic going out four ways from one device: routing.
      return (
        <g {...stroke}>
          <path d="M24 12.5v23M12.5 24h23" />
          <path d="M20.2 16.3L24 12.5l3.8 3.8M20.2 31.7L24 35.5l3.8-3.8M16.3 20.2L12.5 24l3.8 3.8M31.7 20.2L35.5 24l-3.8 3.8" />
          <circle cx="24" cy="24" r="3.4" fill="#fff" stroke="none" />
        </g>
      );
    case "mesh":
      // A core with three sites joined to it and to each other: an enterprise network.
      return (
        <g {...stroke}>
          <path d="M24 13.5L13 33h22zM24 13.5v12.8M13 33l11-6.7M35 33l-11-6.7" strokeWidth="2.2" />
          <g fill="#fff" stroke="none">
            <circle cx="24" cy="13.5" r="3.6" />
            <circle cx="13" cy="33" r="3.6" />
            <circle cx="35" cy="33" r="3.6" />
            <circle cx="24" cy="26.3" r="3" />
          </g>
        </g>
      );
    case "security":
      return (
        <g {...stroke}>
          <path d="M24 11l11 4v7c0 7-4.8 11.5-11 14-6.2-2.5-11-7-11-14v-7z" />
          <path d="M19 23l3.5 3.5 6.5-7" />
        </g>
      );
    case "cloud":
      return (
        <g {...stroke}>
          <path d="M16 32h17a6 6 0 0 0 .8-11.95A8.5 8.5 0 0 0 17.3 22 5 5 0 0 0 16 32z" />
        </g>
      );
    case "server":
      return (
        <g {...stroke}>
          <rect x="12" y="13" width="24" height="9" rx="2.5" />
          <rect x="12" y="26" width="24" height="9" rx="2.5" />
          <path d="M17 17.5h.01M17 30.5h.01M22 17.5h9M22 30.5h9" />
        </g>
      );
    default:
      return (
        <g {...stroke}>
          <path d="M14 14h14a6 6 0 0 1 6 6v14H20a6 6 0 0 1-6-6z" />
          <path d="M20 21h8M20 26h6" />
        </g>
      );
  }
}

/**
 * A course's icon: its own image when one is set in Admin → Courses, otherwise a glossy tile
 * with a drawing for the course's subject, in that subject's colours.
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
  const id = useId();
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-[28%] border border-border bg-surface object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  const kind = kindOf(`${category} ${provider} ${name}`);
  const [light, deep] = TILE[kind];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} role="img" aria-label={`${name} icon`} className="shrink-0" style={{ filter: `drop-shadow(0 6px 10px ${deep}55)` }}>
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="13.5" fill={`url(#${id}-fill)`} />
      {/* The gloss: a soft highlight over the top half and a thin bright rim. */}
      <path d="M13.5 0h21A13.5 13.5 0 0 1 48 13.5V20C36 25 12 25 0 20v-6.5A13.5 13.5 0 0 1 13.5 0z" fill={`url(#${id}-shine)`} />
      <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="12.75" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.5" />
      <Glyph kind={kind} />
    </svg>
  );
}

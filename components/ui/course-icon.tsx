/* eslint-disable @next/next/no-img-element -- course images can be any https:// address or an uploaded /media/… file */

import { useId } from "react";

type Kind = "starter" | "routing" | "switching" | "mesh" | "security" | "cloud" | "server" | "general";
type Look = { kind: Kind; light: string; deep: string };

/** Spare colour pairs for courses that match none of the rules below, picked by the course's name so each keeps its own. */
const SPARE: [string, string][] = [
  ["#99f6e4", "#0f766e"],
  ["#fbcfe8", "#db2777"],
  ["#bfdbfe", "#2563eb"],
  ["#d9f99d", "#65a30d"],
  ["#fecaca", "#dc2626"],
  ["#e9d5ff", "#7e22ce"],
];

/** Every course gets its own drawing and colours, worked out from its name, category and provider. */
function lookOf(text: string): Look {
  const t = text.toLowerCase();
  if (/secur|cyber|ethical|pentest|defen/.test(t)) return { kind: "security", light: "#fda4af", deep: "#e11d48" };
  if (/cloud|aws|azure|gcp/.test(t)) return { kind: "cloud", light: "#a5f3fc", deep: "#0284c7" };
  if (/server|linux|windows|system|admin/.test(t)) return { kind: "server", light: "#fdba74", deep: "#ea580c" };
  if (/ccnp|ccie|encor|enarsi|professional|enterprise/.test(t)) return { kind: "mesh", light: "#7dd3fc", deep: "#4f46e5" };
  if (/starter|first network|intro|essentials/.test(t)) return { kind: "starter", light: "#fde68a", deep: "#f59e0b" };
  // The CCNA courses: the newer exam version gets the switch, the current one the routing arrows.
  if (/ccna/.test(t) && /v2|2\.0/.test(t)) return { kind: "switching", light: "#f0abfc", deep: "#9333ea" };
  if (/fundamental|rout|v1/.test(t)) return { kind: "routing", light: "#6ee7b7", deep: "#059669" };
  let sum = 0;
  for (const letter of t) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  const [light, deep] = SPARE[sum % SPARE.length];
  return { kind: "general", light, deep };
}

/** A course's main colour as "r g b", for tinting the card it sits on to match its icon. */
export function courseTone(name: string, category = "", provider = "") {
  const { deep } = lookOf(`${category} ${provider} ${name}`);
  return [1, 3, 5].map((at) => parseInt(deep.slice(at, at + 2), 16)).join(" ");
}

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
    case "switching":
      // The front of a switch: a row of ports with traffic crossing above it.
      return (
        <g {...stroke}>
          <rect x="10.5" y="22" width="27" height="13" rx="3" />
          <path d="M15.5 27.5v2.5M20 27.5v2.5M24.5 27.5v2.5M29 27.5v2.5" />
          <circle cx="33.3" cy="28.7" r="1.3" fill="#fff" stroke="none" />
          <path d="M15 16.5h17M28.5 13l3.5 3.5-3.5 3.5" strokeWidth="2.3" />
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
 * with the course's own drawing and colours.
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
  const { kind, light, deep } = lookOf(`${category} ${provider} ${name}`);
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

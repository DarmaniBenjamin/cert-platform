"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Echo, Lab } from "@/lib/netsim/lab";
import { cableStates, type CableState } from "@/lib/netsim/trace";

/**
 * A drawing of a lab's network, made from the lab itself: every device with an
 * icon and its name, every cable with the interface at each end. Routers sit on
 * top, then multilayer switches, switches, and the PCs at the bottom; within a
 * row, devices are ordered by what they connect to so cables cross as little as
 * possible. Two cables between the same pair (an EtherChannel) are drawn side by side.
 *
 * It's live: cables show whether they're up, blocked by spanning tree or down, and every
 * ping the student runs travels across the drawing, there and back, or stops with a cross
 * where it was dropped.
 */

/** Colours and dashes for each cable state. */
const CABLE: Record<CableState, { stroke: string; dash?: string; opacity: number; label: string }> = {
  up: { stroke: "#10b981", opacity: 0.75, label: "Up" },
  blocked: { stroke: "#f59e0b", dash: "7 5", opacity: 0.85, label: "Blocked by spanning tree" },
  down: { stroke: "#ef4444", dash: "3 6", opacity: 0.6, label: "Down" },
};

const STEP_MS = 420;
/** A dropped echo's packet still moves at this pace before it waits for the timeout. */
const OUT_STEP_MS = 260;

/** Where the packet is along a list of points, from 0 (first point) to 1 (last), easing in and out of each device. */
function along(route: { x: number; y: number }[], progress: number) {
  if (route.length < 2) return route[0];
  const position = Math.min(Math.max(progress, 0), 1) * (route.length - 1);
  const index = Math.min(Math.floor(position), route.length - 2);
  const t = position - index;
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const a = route[index];
  const b = route[index + 1];
  return { x: a.x + (b.x - a.x) * eased, y: a.y + (b.y - a.y) * eased };
}

/**
 * The dot that carries a ping across the drawing. When the console sends the echo timings it
 * follows the terminal exactly: one packet per echo, each answered packet getting back just
 * as its ! (or "Reply from") is printed, and each lost one waiting at the far end until its
 * "." (or "Request timed out.") appears. Without timings (a ping that isn't animated) one
 * packet goes there and back on its own. It moves with requestAnimationFrame (one small
 * element, so it stays cheap), and visitors who ask for less motion see only the result.
 */
function PingDot({ points, ok, echoes, stoppedAt }: { points: { x: number; y: number }[]; ok: boolean; echoes?: Echo[]; stoppedAt?: number }) {
  const dot = useRef<SVGGElement>(null);
  const miss = useRef<SVGGElement>(null);
  const counter = useRef<SVGTextElement>(null);
  const [phase, setPhase] = useState<"moving" | "done">("moving");
  const there = points;
  const roundTrip = [...points, ...points.slice(0, -1).reverse()];
  const finish = echoes?.length ? Math.min(echoes[echoes.length - 1].end, stoppedAt ?? Infinity) : 0;
  const end = points[points.length - 1];

  useEffect(() => {
    const node = dot.current;
    if (!node) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // No timings: one packet on its own clock.
    if (!echoes?.length) {
      const route = ok ? roundTrip : there;
      if (route.length < 2 || reduced) {
        const timer = window.setTimeout(() => setPhase("done"), 0);
        return () => window.clearTimeout(timer);
      }
      const total = (route.length - 1) * STEP_MS;
      let start = 0;
      let frame = 0;
      const step = (now: number) => {
        if (!start) start = now;
        const progress = (now - start) / total;
        const at = along(route, progress);
        node.setAttribute("transform", `translate(${at.x} ${at.y})`);
        if (progress < 1) frame = requestAnimationFrame(step);
        else setPhase("done");
      };
      frame = requestAnimationFrame(step);
      return () => cancelAnimationFrame(frame);
    }
    // With timings: stay in step with the terminal.
    if (reduced || there.length < 2) {
      const timer = window.setTimeout(() => setPhase("done"), Math.max(finish - performance.now(), 0));
      return () => window.clearTimeout(timer);
    }
    let frame = 0;
    const step = (now: number) => {
      if (now >= finish) {
        setPhase("done");
        return;
      }
      // The echo being sent now; between echoes the packet waits at the sender.
      const index = echoes.findIndex((echo) => now < echo.end);
      const echo = echoes[index];
      let at = there[0];
      let missing = false;
      if (echo && now >= echo.start) {
        const span = Math.max(echo.end - echo.start, 1);
        if (echo.ok) {
          at = along(roundTrip, (now - echo.start) / span);
        } else {
          // A lost packet travels out at normal speed, then the sender waits for the timeout.
          const out = Math.min((there.length - 1) * OUT_STEP_MS, span * 0.6);
          const progress = (now - echo.start) / out;
          at = along(there, progress);
          missing = progress >= 1;
        }
      }
      node.setAttribute("transform", `translate(${at.x} ${at.y})`);
      node.style.opacity = missing ? String(0.35 + 0.35 * Math.sin(now / 120)) : "1";
      miss.current?.setAttribute("opacity", missing ? "1" : "0");
      if (counter.current) counter.current.textContent = echo ? `echo ${index + 1} of ${echoes.length}` : "";
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // The route and timings are fixed for each ping (the component is keyed by it); only a stop changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finish]);

  const colour = ok ? "#10b981" : "#ef4444";
  // The final mark: where the last packet ended up.
  const answered = echoes?.length ? echoes.filter((echo) => echo.end <= finish).some((echo) => echo.ok) || (!stoppedAt && ok) : ok;
  return (
    <g aria-hidden pointerEvents="none">
      <polyline
        points={points.map((point) => `${point.x},${point.y}`).join(" ")}
        fill="none"
        stroke={colour}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={phase === "done" ? 0 : 0.22}
        style={{ transition: "opacity 1.2s ease 0.6s" }}
      />
      {phase !== "done" && (
        <>
          <g ref={miss} opacity="0" transform={`translate(${end.x} ${end.y - 30})`}>
            <circle r="11" fill="#f59e0b" />
            <text textAnchor="middle" y="4.5" fontSize="13" fontWeight="700" fill="#fff">?</text>
          </g>
          <g ref={dot} transform={`translate(${points[0].x} ${points[0].y})`}>
            <circle r="11" fill={colour} opacity="0.25" />
            <circle r="6" fill={colour} stroke="#fff" strokeWidth="2" />
          </g>
          {!!echoes?.length && (
            <text ref={counter} x="14" y="26" fontSize="20" fontWeight="700" fill={colour} />
          )}
        </>
      )}
      {phase === "done" && !answered && (
        <g transform={`translate(${end.x} ${end.y - 30})`} className="ping-cross">
          <circle r="11" fill="#ef4444" />
          <path d="M-4.5 -4.5 L4.5 4.5 M4.5 -4.5 L-4.5 4.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {phase === "done" && answered && (
        <g transform={`translate(${end.x} ${end.y - 30})`} className="ping-cross">
          <circle r="11" fill="#10b981" />
          <path d="M-5 0.5 L-1.5 4 L5 -3.5" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </g>
  );
}

type Tier = 0 | 1 | 2 | 3 | 4 | 5;
type Node = { id: string; name: string; kind: "cloud" | "router" | "l3switch" | "switch" | "server" | "pc" | "wlc" | "ap" | "laptop" | "phone"; tier: Tier; x: number; y: number; note: string };

/** A line on the drawing: a cable, or the radio link between a Wi-Fi client and its AP. */
type DrawLink = { a: { device: string; iface: string }; b: { device: string; iface: string }; radio?: boolean };

/**
 * What the drawing shows: the cables, plus a radio link from each Wi-Fi client to the AP it
 * sits next to (the simulator itself joins associated clients straight to the controller).
 */
function drawLinks(lab: Lab, live: boolean): { links: DrawLink[]; states: CableState[] } {
  const wired = lab.links.map((link, index) => ({ link, index })).filter(({ link }) => !link.wireless);
  const allStates = live ? cableStates(lab) : lab.links.map(() => "up" as CableState);
  const links: DrawLink[] = wired.map(({ link }) => link);
  const states = wired.map(({ index }) => allStates[index]);
  for (const id of lab.order) {
    const pc = lab.device(id).pc;
    if (pc?.role !== "wifi" || !pc.near || !lab.devices[pc.near]) continue;
    const state = lab.device(id).wireless;
    links.push({ a: { device: id, iface: "Wi-Fi" }, b: { device: pc.near, iface: "radio" }, radio: true });
    states.push(!live || (state?.kind === "client" && state.associated) ? "up" : "down");
  }
  return { links, states };
}

const WIDTH = 760;
const ROW = 156;
const TOP = 58;

function classify(lab: Lab, id: string): Pick<Node, "kind" | "tier" | "note"> {
  const dev = lab.device(id);
  const name = lab.displayName(id);
  if (dev.pc?.role === "ap") {
    const state = dev.wireless;
    return { kind: "ap", tier: 4, note: state?.kind === "ap" && state.joined ? "joined" : dev.pc.ip && !dev.pc.ip.startsWith("169.254.") ? dev.pc.ip : "" };
  }
  if (dev.pc?.role === "wifi") return { kind: /PHONE|MOBILE|IPHONE|ANDROID/i.test(name) ? "phone" : "laptop", tier: 5, note: dev.pc.ip && !dev.pc.ip.startsWith("169.254.") ? dev.pc.ip : "Wi-Fi" };
  if (dev.ios?.modelId === "9800") return { kind: "wlc", tier: 2, note: "" };
  if (dev.kind === "pc") {
    const pc = dev.pc!;
    const server = /SRV|SERVER|WEB|FILE|DNS|SYSLOG/i.test(name);
    return { kind: server ? "server" : "pc", tier: 4, note: pc.ip || (pc.dhcp ? "DHCP" : "") };
  }
  if (dev.kind === "router") return /ISP|INTERNET/i.test(name) ? { kind: "cloud", tier: 0, note: "" } : { kind: "router", tier: 1, note: "" };
  return dev.ios?.modelId === "3650" ? { kind: "l3switch", tier: 2, note: "" } : { kind: "switch", tier: 3, note: "" };
}

function layout(lab: Lab, links: DrawLink[]) {
  const nodes = new Map<string, Node>();
  for (const id of lab.order) nodes.set(id, { id, name: lab.displayName(id), x: 0, y: 0, ...classify(lab, id) });
  const neighbours = (id: string) => links.flatMap((link) => (link.a.device === id ? [link.b.device] : link.b.device === id ? [link.a.device] : []));

  const tiers = [...new Set([...nodes.values()].map((node) => node.tier))].sort();
  const rows = tiers.map((tier) => [...nodes.values()].filter((node) => node.tier === tier));

  // Order each row by the average position of what it connects to in the rows above (then below), twice.
  const place = (row: Node[], y: number) => {
    const step = WIDTH / row.length;
    row.forEach((node, index) => {
      node.x = step * index + step / 2;
      node.y = y;
    });
  };
  rows.forEach((row, index) => place(row, TOP + index * ROW));
  for (let pass = 0; pass < 3; pass++) {
    for (const [index, row] of rows.entries()) {
      const weight = (node: Node) => {
        const linked = neighbours(node.id)
          .map((id) => nodes.get(id)!)
          .filter((other) => other.tier !== node.tier && (pass % 2 === 0 ? other.y < node.y : other.y > node.y));
        return linked.length ? linked.reduce((sum, other) => sum + other.x, 0) / linked.length : node.x;
      };
      row.sort((a, b) => weight(a) - weight(b));
      place(row, TOP + index * ROW);
    }
  }
  const height = TOP + (rows.length - 1) * ROW + 70;
  return { nodes, height };
}

const short = (name: string) =>
  name === "FastEthernet0"
    ? "Fa0"
    : name.replace(/^GigabitEthernet/, "G").replace(/^FastEthernet/, "Fa").replace(/^Port-channel/, "Po").replace(/^Serial/, "S");

export type DeviceKind = Node["kind"];

/** A Wi-Fi client's traffic reaches the controller through its AP: draw the packet that way. */
function viaAps(lab: Lab, path: string[]) {
  const out: string[] = [];
  path.forEach((id, index) => {
    out.push(id);
    const next = path[index + 1];
    if (!next) return;
    const here = lab.device(id).pc;
    const there = lab.device(next).pc;
    if (here?.role === "wifi" && here.near && lab.device(next).ios?.modelId === "9800") out.push(here.near);
    else if (there?.role === "wifi" && there.near && lab.device(id).ios?.modelId === "9800") out.push(there.near);
  });
  return out;
}

/** The device drawings, centred on 0,0 (about 56 by 36). Set --icon-fill and --icon-stroke around them. */
export function DeviceIcon({ kind }: { kind: DeviceKind }) {
  const stroke = "var(--icon-stroke)";
  switch (kind) {
    case "cloud":
      return <path d="M-26 10 a12 12 0 0 1 4-23 a16 16 0 0 1 30-4 a12 12 0 0 1 18 13 a10 10 0 0 1-2 14 z" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />;
    case "router":
      return (
        <g>
          <ellipse cx="0" cy="0" rx="26" ry="16" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-13 -4 l8 0 m-3 -3 l3 3 -3 3 M13 4 l-8 0 m3 -3 l-3 3 3 3 M-4 -11 v7 M4 11 v-7" stroke={stroke} strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </g>
      );
    case "l3switch":
      return (
        <g>
          <rect x="-26" y="-15" width="52" height="30" rx="5" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <circle cx="0" cy="0" r="7" fill="none" stroke={stroke} strokeWidth="1.6" />
          <path d="M-20 -6 h8 M20 6 h-8 M-20 6 h8 M20 -6 h-8" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case "switch":
      return (
        <g>
          <rect x="-28" y="-13" width="56" height="26" rx="4" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-16 -5 h22 m-4 -3 l4 3 -4 3 M16 5 h-22 m4 -3 l-4 3 4 3" stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case "server":
      return (
        <g>
          <rect x="-13" y="-18" width="26" height="36" rx="3" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-7 -10 h14 M-7 -4 h14 M-7 2 h14" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="0" cy="11" r="1.8" fill={stroke} />
        </g>
      );
    case "wlc":
      return (
        <g>
          <rect x="-28" y="-13" width="56" height="26" rx="4" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-8 4 a10 10 0 0 1 16 0 M-13 -1 a17 17 0 0 1 26 0" stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="7" r="2" fill={stroke} />
        </g>
      );
    case "ap":
      return (
        <g>
          <ellipse cx="0" cy="4" rx="20" ry="9" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-9 -6 a12 12 0 0 1 18 0 M-15 -11 a20 20 0 0 1 30 0" stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="4" r="2" fill={stroke} />
        </g>
      );
    case "laptop":
      return (
        <g>
          <rect x="-15" y="-15" width="30" height="20" rx="2" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-21 9 h42 l-4 5 h-34 z" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        </g>
      );
    case "phone":
      return (
        <g>
          <rect x="-9" y="-17" width="18" height="32" rx="4" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-3 11 h6" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    default:
      return (
        <g>
          <rect x="-18" y="-16" width="36" height="24" rx="3" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-6 8 v6 M6 8 v6 M-11 15 h22" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
  }
}

export function TopologyDiagram({ lab, className = "", live = true }: { lab: Lab; className?: string; live?: boolean }) {
  // Redraw after every command the student runs.
  useSyncExternalStore(lab.subscribe, () => lab.version, () => lab.version);
  const { links, states } = drawLinks(lab, live);
  const { nodes, height } = layout(lab, links);
  const ping = live ? lab.lastPing : null;
  const shown = new Set(states);
  // Cables between the same two devices are spread apart.
  const pairCount = new Map<string, number>();
  const pairIndex = new Map<string, number>();
  const pairKey = (a: string, b: string) => [a, b].sort().join("|");
  // Each device's interfaces on that pair of devices, so parallel cables share one label per end ("G1/0/1,2").
  const pairIfaces = new Map<string, Map<string, string[]>>();
  for (const link of links) {
    const key = pairKey(link.a.device, link.b.device);
    pairCount.set(key, (pairCount.get(key) ?? 0) + 1);
    const ends = pairIfaces.get(key) ?? new Map<string, string[]>();
    ends.set(link.a.device, [...(ends.get(link.a.device) ?? []), short(link.a.iface)]);
    ends.set(link.b.device, [...(ends.get(link.b.device) ?? []), short(link.b.iface)]);
    pairIfaces.set(key, ends);
  }
  const joined = (names: string[]) => {
    const cut = names[0].lastIndexOf("/") + 1;
    const stem = names[0].slice(0, cut);
    return names.every((name) => name.startsWith(stem) && name.lastIndexOf("/") + 1 === cut) ? stem + names.map((name) => name.slice(cut)).join(",") : names.join(" ");
  };

  return (
    <figure className={className}>
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={`Network diagram: ${lab.cabling().map((c) => `${c.a} ${c.aIf} to ${c.b} ${c.bIf}`).join("; ")}`}
        className="h-auto w-full text-foreground [--icon-fill:var(--surface)] [--icon-stroke:#059669] dark:[--icon-stroke:#34d399]"
      >
        {links.map((link, index) => {
          const a = nodes.get(link.a.device)!;
          const b = nodes.get(link.b.device)!;
          const key = pairKey(a.id, b.id);
          const count = pairCount.get(key) ?? 1;
          const nth = pairIndex.get(key) ?? 0;
          pairIndex.set(key, nth + 1);
          const offset = (nth - (count - 1) / 2) * 14;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const length = Math.hypot(dx, dy) || 1;
          const ox = (-dy / length) * offset;
          const oy = (dx / length) * offset;
          const ax = a.x + ox;
          const ay = a.y + oy;
          const bx = b.x + ox;
          const by = b.y + oy;
          // A cable between two devices in the same row with another device between them would be
          // drawn straight through that device, so it arcs over the row instead.
          const skips = Math.abs(ay - by) < 1 && [...nodes.values()].some((node) => node.id !== a.id && node.id !== b.id && Math.abs(node.y - ay) < 1 && node.x > Math.min(ax, bx) && node.x < Math.max(ax, bx));
          const cx = (ax + bx) / 2;
          const cy = ay - Math.min(110, Math.abs(bx - ax) * 0.32);
          const at = (t: number) =>
            skips
              ? { x: (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bx, y: (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * by }
              : { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
          // Interface names sit about 62px out from each device, clear of its icon and name.
          const t = Math.min(0.42, (skips ? 48 : 62) / length);
          const pa = at(t);
          const pb = at(1 - t);
          // Parallel cables: one combined label per end, on the middle of the bundle, drawn with the last cable.
          const grouped = count > 1;
          const look = live ? CABLE[states[index]] : null;
          // Radio links are drawn as dotted "air" without interface names.
          if (link.radio) {
            return (
              <path
                key={index}
                d={`M${ax} ${ay} L${bx} ${by}`}
                fill="none"
                stroke={look && states[index] === "up" ? look.stroke : "currentColor"}
                strokeOpacity={states[index] === "up" ? 0.9 : 0.3}
                strokeWidth="2"
                strokeDasharray="1 6"
                strokeLinecap="round"
                style={{ transition: "stroke 0.4s ease, stroke-opacity 0.4s ease" }}
              />
            );
          }
          const cable = (
            <path
              d={skips ? `M${ax} ${ay} Q${cx} ${cy} ${bx} ${by}` : `M${ax} ${ay} L${bx} ${by}`}
              fill="none"
              stroke={look ? look.stroke : "currentColor"}
              strokeOpacity={look ? look.opacity : 0.35}
              strokeWidth="2"
              strokeDasharray={look?.dash}
              style={{ transition: "stroke 0.4s ease, stroke-opacity 0.4s ease" }}
            />
          );
          if (grouped && nth < count - 1) return <g key={index}>{cable}</g>;
          // The last cable is offset by (ox, oy) from the centre line; its labels move back onto the centre.
          const middle = (point: { x: number; y: number }) => (grouped ? { x: point.x - ox, y: point.y - oy } : point);
          const labelA = grouped ? joined(pairIfaces.get(key)!.get(a.id)!) : short(link.a.iface);
          const labelB = grouped ? joined(pairIfaces.get(key)!.get(b.id)!) : short(link.b.iface);
          return (
            <g key={index}>
              {cable}
              {[
                [middle(pa), labelA],
                [middle(pb), labelB],
              ].map(([point, label], end) => (
                <g key={end}>
                  <rect
                    x={(point as { x: number }).x - (label as string).length * 3.4 - 4}
                    y={(point as { y: number }).y - 8}
                    width={(label as string).length * 6.8 + 8}
                    height="16"
                    rx="3"
                    fill="var(--background)"
                    stroke="currentColor"
                    strokeOpacity="0.15"
                  />
                  <text x={(point as { x: number }).x} y={(point as { y: number }).y + 4} textAnchor="middle" className="fill-current font-mono" fontSize="10.5" opacity="0.8">
                    {label as string}
                  </text>
                </g>
              ))}
            </g>
          );
        })}
        {[...nodes.values()].map((node) => (
          <g key={node.id} transform={`translate(${node.x} ${node.y})`}>
            <DeviceIcon kind={node.kind} />
            <text y={node.kind === "pc" || node.kind === "server" || node.kind === "phone" ? 34 : 32} textAnchor="middle" className="fill-current" fontSize="12.5" fontWeight="600">
              {node.name}
            </text>
            {node.note && (
              <text y={48} textAnchor="middle" className="fill-current font-mono" fontSize="10" opacity="0.6">
                {node.note}
              </text>
            )}
          </g>
        ))}
        {ping && ping.path.length > 0 && <PingDot key={ping.seq} ok={ping.ok} echoes={ping.echoes} stoppedAt={ping.stoppedAt} points={viaAps(lab, ping.path).map((id) => nodes.get(id)).filter((node) => !!node).map((node) => ({ x: node!.x, y: node!.y }))} />}
      </svg>
      {live && (
        <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 pb-1 pt-2 text-[0.6875rem] text-muted">
          {(["up", "blocked", "down"] as CableState[])
            .filter((state) => shown.has(state) || state === "up")
            .map((state) => (
              <span key={state} className="inline-flex items-center gap-1.5">
                <svg width="22" height="6" aria-hidden>
                  <line x1="1" y1="3" x2="21" y2="3" stroke={CABLE[state].stroke} strokeWidth="2" strokeDasharray={CABLE[state].dash} />
                </svg>
                {CABLE[state].label}
              </span>
            ))}
          <span className="ml-auto">Run a ping to watch it cross the network.</span>
        </figcaption>
      )}
    </figure>
  );
}

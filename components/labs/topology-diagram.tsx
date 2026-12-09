"use client";

import type { Lab } from "@/lib/netsim/lab";

/**
 * A drawing of a lab's network, made from the lab itself: every device with an
 * icon and its name, every cable with the interface at each end. Routers sit on
 * top, then multilayer switches, switches, and the PCs at the bottom; within a
 * row, devices are ordered by what they connect to so cables cross as little as
 * possible. Two cables between the same pair (an EtherChannel) are drawn side by side.
 */

type Tier = 0 | 1 | 2 | 3 | 4;
type Node = { id: string; name: string; kind: "cloud" | "router" | "l3switch" | "switch" | "server" | "pc"; tier: Tier; x: number; y: number; note: string };

const WIDTH = 760;
const ROW = 156;
const TOP = 58;

function classify(lab: Lab, id: string): Pick<Node, "kind" | "tier" | "note"> {
  const dev = lab.device(id);
  const name = lab.displayName(id);
  if (dev.kind === "pc") {
    const pc = dev.pc!;
    const server = /SRV|SERVER|WEB|FILE|DNS|SYSLOG/i.test(name);
    return { kind: server ? "server" : "pc", tier: 4, note: pc.ip || (pc.dhcp ? "DHCP" : "") };
  }
  if (dev.kind === "router") return /ISP|INTERNET/i.test(name) ? { kind: "cloud", tier: 0, note: "" } : { kind: "router", tier: 1, note: "" };
  return dev.ios?.modelId === "3650" ? { kind: "l3switch", tier: 2, note: "" } : { kind: "switch", tier: 3, note: "" };
}

function layout(lab: Lab) {
  const nodes = new Map<string, Node>();
  for (const id of lab.order) nodes.set(id, { id, name: lab.displayName(id), x: 0, y: 0, ...classify(lab, id) });
  const neighbours = (id: string) => lab.links.flatMap((link) => (link.a.device === id ? [link.b.device] : link.b.device === id ? [link.a.device] : []));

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

function Icon({ kind }: { kind: Node["kind"] }) {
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
    default:
      return (
        <g>
          <rect x="-18" y="-16" width="36" height="24" rx="3" fill="var(--icon-fill)" stroke={stroke} strokeWidth="2" />
          <path d="M-6 8 v6 M6 8 v6 M-11 15 h22" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
  }
}

export function TopologyDiagram({ lab, className = "" }: { lab: Lab; className?: string }) {
  const { nodes, height } = layout(lab);
  // Cables between the same two devices are spread apart.
  const pairCount = new Map<string, number>();
  const pairIndex = new Map<string, number>();
  const pairKey = (a: string, b: string) => [a, b].sort().join("|");
  // Each device's interfaces on that pair of devices, so parallel cables share one label per end ("G1/0/1,2").
  const pairIfaces = new Map<string, Map<string, string[]>>();
  for (const link of lab.links) {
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
        {lab.links.map((link, index) => {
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
          const at = (t: number) => ({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
          // Interface names sit about 62px out from each device, clear of its icon and name.
          const t = Math.min(0.42, 62 / length);
          const pa = at(t);
          const pb = at(1 - t);
          // Parallel cables: one combined label per end, on the middle of the bundle, drawn with the last cable.
          const grouped = count > 1;
          if (grouped && nth < count - 1) return <line key={index} x1={ax} y1={ay} x2={bx} y2={by} stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" />;
          // The last cable is offset by (ox, oy) from the centre line; its labels move back onto the centre.
          const middle = (point: { x: number; y: number }) => (grouped ? { x: point.x - ox, y: point.y - oy } : point);
          const labelA = grouped ? joined(pairIfaces.get(key)!.get(a.id)!) : short(link.a.iface);
          const labelB = grouped ? joined(pairIfaces.get(key)!.get(b.id)!) : short(link.b.iface);
          return (
            <g key={index}>
              <line x1={ax} y1={ay} x2={bx} y2={by} stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" />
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
            <Icon kind={node.kind} />
            <text y={node.kind === "pc" || node.kind === "server" ? 34 : 32} textAnchor="middle" className="fill-current" fontSize="12.5" fontWeight="600">
              {node.name}
            </text>
            {node.note && (
              <text y={48} textAnchor="middle" className="fill-current font-mono" fontSize="10" opacity="0.6">
                {node.note}
              </text>
            )}
          </g>
        ))}
      </svg>
    </figure>
  );
}

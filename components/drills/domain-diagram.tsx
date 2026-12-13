import type {
  DomainDiagram as Diagram,
  DomainNode,
} from "@/lib/drills/domains";

/**
 * Draws a "count the domains" topology with the same icons as the course diagrams. PCs in a
 * VLAN get a coloured tag, and trunks are drawn thicker and labelled.
 */

const G = "#059669";
const FILL = "#ecfdf5";
const INK = "#171d1a";
const VLAN_COLOURS: Record<number, string> = {
  1: "#64748b",
  10: "#2563eb",
  20: "#d97706",
  30: "#9333ea",
};
const colour = (vlan: number) => VLAN_COLOURS[vlan] ?? "#0f766e";

function Icon({ node }: { node: DomainNode }) {
  switch (node.kind) {
    case "router":
      return (
        <g>
          <ellipse rx="30" ry="18" fill={FILL} stroke={G} strokeWidth="2.5" />
          <path
            d="M-15 -5 h9 m-3.5 -3.5 l3.5 3.5 -3.5 3.5 M15 5 h-9 m3.5 -3.5 l-3.5 3.5 3.5 3.5 M-5 -13 v8 M5 13 v-8"
            stroke={G}
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    case "switch":
      return (
        <g>
          <rect
            x="-32"
            y="-15"
            width="64"
            height="30"
            rx="5"
            fill={FILL}
            stroke={G}
            strokeWidth="2.5"
          />
          <path
            d="M-19 -6 h26 m-5 -4 l5 4 -5 4 M19 6 h-26 m5 -4 l-5 4 5 4"
            stroke={G}
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    case "hub":
      return (
        <g>
          <rect
            x="-30"
            y="-13"
            width="60"
            height="26"
            rx="4"
            fill="#fff7ed"
            stroke="#c2410c"
            strokeWidth="2.5"
          />
          <text
            y="5"
            fontSize="12"
            fontWeight="700"
            fill="#c2410c"
            textAnchor="middle"
          >
            HUB
          </text>
        </g>
      );
    default:
      return (
        <g transform="scale(0.72)">
          <rect
            x="-22"
            y="-20"
            width="44"
            height="30"
            rx="3"
            fill={FILL}
            stroke={G}
            strokeWidth="2.5"
          />
          <path
            d="M-7 10 v7 M7 10 v7 M-14 18 h28"
            stroke={G}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );
  }
}

export function DomainDiagram({
  diagram,
  className = "",
}: {
  diagram: Diagram;
  className?: string;
}) {
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]));
  const used = [
    ...new Set(
      diagram.nodes
        .filter((node) => node.vlan !== undefined)
        .map((node) => node.vlan!),
    ),
  ].sort((a, b) => a - b);
  return (
    // Kept at a readable size on phones; the frame scrolls sideways instead of shrinking the labels.
    <div
      className={`overflow-x-auto rounded-xl border border-border bg-white ${className}`}
    >
      <svg
        viewBox={`0 0 ${diagram.width} ${diagram.height}`}
        role="img"
        aria-label="Network topology to count collision and broadcast domains"
        className="block h-auto w-full min-w-[36rem]"
        fontFamily="Inter, 'Segoe UI', Arial, sans-serif"
      >
        {diagram.links.map((link, index) => {
          const a = byId.get(link.a)!;
          const b = byId.get(link.b)!;
          return (
            <g key={index}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={link.trunk ? "#0f766e" : G}
                strokeWidth={link.trunk ? 4.5 : 2.2}
                strokeLinecap="round"
              />
              {link.trunk && (
                <text
                  x={(a.x + b.x) / 2 + 8}
                  y={(a.y + b.y) / 2 - 8}
                  fontSize="12"
                  fontWeight="600"
                  fill="#0f766e"
                >
                  trunk
                </text>
              )}
            </g>
          );
        })}
        {diagram.nodes.map((node) => (
          <g key={node.id} transform={`translate(${node.x} ${node.y})`}>
            <Icon node={node} />
            <text
              x={0}
              y={node.kind === "pc" ? 30 : node.kind === "router" ? -26 : 32}
              fontSize="12.5"
              fontWeight="600"
              fill={INK}
              textAnchor={
                node.kind === "switch" || node.kind === "hub"
                  ? "start"
                  : "middle"
              }
              stroke="#ffffff"
              strokeWidth="4"
              paintOrder="stroke"
            >
              {node.label}
            </text>
            {node.vlan !== undefined && (
              <g transform="translate(0 44)">
                <rect
                  x="-27"
                  y="-10"
                  width="54"
                  height="18"
                  rx="9"
                  fill={colour(node.vlan)}
                />
                <text
                  y="3.5"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#fff"
                  textAnchor="middle"
                >
                  VLAN {node.vlan}
                </text>
              </g>
            )}
          </g>
        ))}
        {diagram.vlans && used.length > 0 && (
          <text
            x={diagram.width - 12}
            y={20}
            fontSize="11.5"
            fill="#66716b"
            textAnchor="end"
          >
            Switch ports are in the VLAN shown under each PC; trunks carry every
            VLAN.
          </text>
        )}
      </svg>
    <p className="px-3 pb-2 text-xs text-slate-500 sm:hidden">Swipe sideways to see the whole network.</p>
    </div>
  );
}

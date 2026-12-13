/**
 * "Count the collision and broadcast domains" questions. Each question is a random topology of
 * routers, switches, hubs, PCs and VLANs; the answer is worked out from the topology itself:
 *
 * - Collision domains: every Ethernet link is its own collision domain (switch and router ports
 *   each give one), except that a hub repeats every frame to all its ports, so all the links on a
 *   hub (and hubs cabled to it) share one.
 * - Broadcast domains: switches and hubs flood broadcasts within a VLAN, routers stop them. So
 *   each router interface (or subinterface) starts a separate one, and each VLAN in use is its own.
 */

export type DomainKind = "router" | "switch" | "hub" | "pc";

export interface DomainNode {
  id: string;
  kind: DomainKind;
  label: string;
  x: number;
  y: number;
  /** A PC's VLAN, shown as a coloured tag (only in topologies with VLANs). */
  vlan?: number;
}

export interface DomainLink {
  a: string;
  b: string;
  /** Switch-to-switch or switch-to-router link carrying every VLAN. */
  trunk?: boolean;
  /** VLAN of the switch access port on this link, when the switch end is an access port. */
  vlan?: number;
}

export interface DomainDiagram {
  width: number;
  height: number;
  nodes: DomainNode[];
  links: DomainLink[];
  /** True when the topology uses VLANs (a legend is drawn). */
  vlans: boolean;
}

export interface DomainAnswer {
  collision: number;
  broadcast: number;
  explanation: string[];
}

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = <T,>(items: T[]) => items[rand(0, items.length - 1)];
const chance = (p: number) => Math.random() < p;

class Sets {
  private parent = new Map<string, string>();
  add(key: string) {
    if (!this.parent.has(key)) this.parent.set(key, key);
  }
  find(key: string): string {
    this.add(key);
    const up = this.parent.get(key)!;
    if (up === key) return key;
    const root = this.find(up);
    this.parent.set(key, root);
    return root;
  }
  union(a: string, b: string) {
    this.parent.set(this.find(a), this.find(b));
  }
  groups() {
    const out = new Map<string, string[]>();
    for (const key of this.parent.keys()) out.set(this.find(key), [...(out.get(this.find(key)) ?? []), key]);
    return [...out.values()];
  }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Works out both counts, with the reasoning, from the topology. */
export function countDomains(diagram: DomainDiagram): DomainAnswer {
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]));
  const kind = (id: string) => byId.get(id)!.kind;
  const label = (id: string) => byId.get(id)!.label;

  // Collision domains: links joined through hubs.
  const collisions = new Sets();
  diagram.links.forEach((link, index) => {
    collisions.add(`L${index}`);
    for (const end of [link.a, link.b]) if (kind(end) === "hub") collisions.union(`L${index}`, `hub:${end}`);
  });
  const collisionGroups = collisions.groups().filter((group) => group.some((key) => key.startsWith("L")));
  const hubGroups = collisionGroups.filter((group) => group.some((key) => key.startsWith("hub:")));
  const plainLinks = collisionGroups.length - hubGroups.length;

  // Broadcast domains: flooding points joined by the VLANs each link carries.
  const used = [...new Set(diagram.links.filter((link) => link.vlan !== undefined).map((link) => link.vlan!))].sort((a, b) => a - b);
  const vlansOf = (link: DomainLink) => (link.trunk ? (used.length ? used : [1]) : [link.vlan ?? 1]);
  const broadcasts = new Sets();
  const point = (id: string, vlan: number, linkIndex: number) => {
    const k = kind(id);
    if (k === "switch") return `sw:${id}:${vlan}`;
    if (k === "hub") return `hub:${id}`;
    if (k === "router") return `rt:${id}:${linkIndex}:${vlan}`;
    return `pc:${id}`;
  };
  diagram.links.forEach((link, index) => {
    for (const vlan of vlansOf(link)) broadcasts.union(point(link.a, vlan, index), point(link.b, vlan, index));
  });
  const broadcastGroups = broadcasts.groups();

  const describe = (group: string[]) => {
    const switches = [...new Set(group.filter((key) => key.startsWith("sw:")).map((key) => key.split(":")[1]))];
    const vlan = group.find((key) => key.startsWith("sw:"))?.split(":")[2];
    const hubs = [...new Set(group.filter((key) => key.startsWith("hub:")).map((key) => key.split(":")[1]))];
    const routers = [...new Set(group.filter((key) => key.startsWith("rt:")).map((key) => key.split(":")[1]))];
    if (switches.length) {
      const where = switches.map(label).join(" and ") + (hubs.length ? ` (with ${hubs.map(label).join(", ")})` : "");
      return diagram.vlans ? `VLAN ${vlan} on ${where}` : `the LAN on ${where}`;
    }
    if (hubs.length) return `the LAN on ${hubs.map(label).join(" and ")}`;
    if (routers.length > 1) return `the ${routers.map(label).join("–")} link`;
    const pcs = group.filter((key) => key.startsWith("pc:")).map((key) => label(key.split(":")[1]));
    return `the ${[...routers.map(label), ...pcs].join("–")} link`;
  };

  const explanation: string[] = [];
  const hubText = hubGroups.length
    ? `, plus ${plural(hubGroups.length, "hub group")} (${hubGroups
        .map((group) => {
          const hubs = group.filter((key) => key.startsWith("hub:")).map((key) => label(key.slice(4)));
          return `${hubs.join(" and ")}: ${plural(group.filter((key) => key.startsWith("L")).length, "link")} sharing one`;
        })
        .join("; ")})`
    : "";
  explanation.push(
    `Collision domains: every switch or router port is its own, so each of the ${plural(plainLinks, "link")} not on a hub counts once${hubText}. Total ${collisionGroups.length}.`
  );
  const routerNote = diagram.nodes.some((node) => node.kind === "router") ? "Routers stop broadcasts, so each router interface starts a new one" : "There is no router, so nothing stops broadcasts except VLANs";
  explanation.push(
    `Broadcast domains: ${routerNote}${diagram.vlans ? ", and each VLAN is separate" : ""}. ${broadcastGroups.length === 1 ? "One domain" : `${broadcastGroups.length} domains`}: ${broadcastGroups.map(describe).join("; ")}.`
  );
  if (hubGroups.length) explanation.push("A hub is a Layer 1 device: it repeats everything, so it splits neither collision nor broadcast domains.");
  return { collision: collisionGroups.length, broadcast: broadcastGroups.length, explanation };
}

/* ---------- topology generators ---------- */

const W = 760;

class Builder {
  nodes: DomainNode[] = [];
  links: DomainLink[] = [];
  private counts: Record<DomainKind, number> = { router: 0, switch: 0, hub: 0, pc: 0 };
  add(kind: DomainKind, x: number, y: number, vlan?: number) {
    this.counts[kind]++;
    const prefix = kind === "router" ? "R" : kind === "switch" ? "SW" : kind === "hub" ? "Hub" : "PC";
    const node = { id: `${kind}${this.counts[kind]}`, kind, label: `${prefix}${this.counts[kind]}`, x, y, ...(vlan !== undefined ? { vlan } : {}) };
    this.nodes.push(node);
    return node.id;
  }
  link(a: string, b: string, extra: Partial<DomainLink> = {}) {
    this.links.push({ a, b, ...extra });
  }
  /** PCs spread under a parent between x0 and x1. */
  pcs(parent: string, count: number, x0: number, x1: number, y: number, vlans?: number[]) {
    for (let index = 0; index < count; index++) {
      const x = count === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * index) / (count - 1);
      const vlan = vlans?.[index];
      const pc = this.add("pc", x, y, vlan);
      this.link(parent, pc, vlan !== undefined ? { vlan } : {});
    }
  }
  diagram(height: number, vlans = false): DomainDiagram {
    return { width: W, height, nodes: this.nodes, links: this.links, vlans };
  }
}

/** A router with two or three LANs (switch or hub), sometimes a second switch or a second router. */
function routedLans(): DomainDiagram {
  const b = new Builder();
  const lanCount = rand(2, 3);
  const withSecondRouter = lanCount === 2 && chance(0.45);
  const r1 = b.add("router", withSecondRouter ? 250 : W / 2, 60);
  const slots = withSecondRouter ? [110, 330] : lanCount === 2 ? [190, 570] : [130, 380, 630];
  for (const x of slots) {
    const device = b.add(chance(0.35) ? "hub" : "switch", x, 170);
    b.link(r1, device);
    if (b.nodes.find((node) => node.id === device)!.kind === "switch" && chance(0.3) && !withSecondRouter) {
      const sub = b.add(chance(0.3) ? "hub" : "switch", x + 70, 270);
      b.link(device, sub);
      b.pcs(device, rand(1, 2), x - 80, x - 20, 280);
      b.pcs(sub, 2, x + 40, x + 100, 370);
    } else b.pcs(device, rand(2, 3), x - 80, x + 80, 290);
  }
  if (withSecondRouter) {
    const r2 = b.add("router", 560, 60);
    b.link(r1, r2);
    const device = b.add(chance(0.35) ? "hub" : "switch", 600, 170);
    b.link(r2, device);
    b.pcs(device, rand(2, 3), 520, 680, 290);
  }
  const deepest = Math.max(...b.nodes.map((node) => node.y));
  return b.diagram(deepest + 60);
}

/** One or two switches with VLANs, sometimes a router-on-a-stick or a hub on an access port. */
function vlanSwitches(): DomainDiagram {
  const b = new Builder();
  const vlanSet = pick([[10, 20], [10, 20, 30], [10, 20], [20, 30]]);
  const two = chance(0.6);
  const stick = chance(0.5);
  const top = stick ? 150 : 70;
  const s1 = b.add("switch", two ? 220 : W / 2, top);
  let s2: string | null = null;
  if (two) {
    s2 = b.add("switch", 540, top);
    b.link(s1, s2, { trunk: true });
  }
  if (stick) {
    const r = b.add("router", two ? 220 : W / 2, 50);
    b.link(r, s1, { trunk: true });
  }
  const hosts = (count: number) => Array.from({ length: count }, (_, index) => vlanSet[index % vlanSet.length]).sort(() => Math.random() - 0.5);
  const hubOn = chance(0.35) ? (two && chance(0.5) ? s2 : s1) : null;
  for (const sw of [s1, s2]) {
    if (!sw) continue;
    const x = b.nodes.find((node) => node.id === sw)!.x;
    if (sw === hubOn) {
      const vlan = pick(vlanSet);
      const hub = b.add("hub", x + 90, top + 110);
      b.link(sw, hub, { vlan });
      b.pcs(sw, 2, x - 110, x - 10, top + 120, hosts(2));
      b.pcs(hub, 2, x + 50, x + 130, top + 220, [vlan, vlan]);
    } else b.pcs(sw, two ? 3 : 4, x - 130, x + 130, top + 120, hosts(two ? 3 : 4));
  }
  const deepest = Math.max(...b.nodes.map((node) => node.y));
  return b.diagram(deepest + 60, true);
}

export function domainQuestionData(withVlans: boolean) {
  const diagram = withVlans && chance(0.65) ? vlanSwitches() : routedLans();
  return { diagram, answer: countDomains(diagram) };
}

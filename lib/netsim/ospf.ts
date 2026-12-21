import type { Device, Iface, IosConfig, OspfDb, OspfNeighbor, OspfProcess, OspfRoute, Topology } from "./types";
import { findIface, l2Reach, l3Ifaces, type L3If } from "./net";
import { routesPackets } from "./catalog";
import { ipToInt, maskToPrefix, networkOf, prefixToMask } from "./util";
import { prefixPermits } from "./policy";
import { format6, ifaces6, networkOf6 } from "./ipv6";

/*
 * OSPFv2 and OSPFv3 as one link-state engine. Each area runs its own SPF; area
 * border routers (ABRs: an interface in area 0 and in another area) turn the
 * intra-area routes of one area into summary (type 3) LSAs for the others,
 * applying "area range" summarization and "area filter-list" filtering on the
 * way. Non-backbone areas only learn other areas' routes through the backbone,
 * as in real OSPF.
 */

const short = (name: string) =>
  name.replace(/^GigabitEthernet/, "Gi").replace(/^FastEthernet/, "Fa").replace(/^Port-channel/, "Po").replace(/^Loopback/, "Lo").replace(/^Vlan/, "Vl");

type Version = 2 | 3;

function track(dev: Device, key: string, value: string | undefined, lines: string[], log: boolean) {
  dev.proto ??= {};
  const previous = dev.proto[key];
  if (previous === value) return;
  if (value === undefined) delete dev.proto[key];
  else dev.proto[key] = value;
  if (log && value !== undefined && dev.screen) dev.screen.push(...lines);
}

/* ---------- router IDs ---------- */

function pickRouterId(t: Topology, dev: Device, configured?: string) {
  if (configured) return configured;
  const ifaces = l3Ifaces(t, dev).filter((ifc) => !ifc.virtual);
  const loopbacks = ifaces.filter((ifc) => ifc.name.startsWith("Loopback"));
  const pool = loopbacks.length ? loopbacks : ifaces;
  if (!pool.length) return "0.0.0.0";
  return pool.map((ifc) => ifc.ip).sort((a, b) => ipToInt(b) - ipToInt(a))[0];
}

export function ospfRouterId(t: Topology, dev: Device, pid: number) {
  return pickRouterId(t, dev, dev.ios!.cfg.ospf.find((item) => item.pid === pid)?.routerId);
}

/** OSPFv3 also uses a 32-bit router ID: configured, or taken from an IPv4 address on the router. */
export function ospf6RouterId(t: Topology, dev: Device, pid: number) {
  return pickRouterId(t, dev, dev.ios!.cfg.ospf6?.find((item) => item.pid === pid)?.routerId);
}

/** Cost = reference bandwidth / interface bandwidth (100 Mb/s reference unless auto-cost changes it). */
export function ospfCost(ifc: Iface, refMbps = 100) {
  if (ifc.ospfCost) return ifc.ospfCost;
  if (ifc.kind === "loopback") return 1;
  return Math.max(1, Math.floor((refMbps * 1000) / Math.max(1, ifc.bandwidthCfg ?? ifc.bandwidth)));
}

/* ---------- OSPF interfaces ---------- */

export interface OIf {
  v: Version;
  dev: Device;
  pid: number;
  name: string;
  iface: Iface;
  area: string;
  passive: boolean;
  cost: number;
  priority: number;
  rid: string;
  hello: number;
  dead: number;
  p2p: boolean;
  loopback: boolean;
  /** Address neighbours see: the IPv4 address (v2) or the link-local address (v3). */
  addr: string;
  /** v2: the interface's IPv4 address and mask. */
  ip?: string;
  mask?: string;
  prefixes: { network: string; prefix: number }[];
  link: { dev: Device; ifc: L3If };
  /** Addresses must be in one subnet to form a v2 adjacency; v3 runs per link. */
  subnet: string;
  /** IP MTU: neighbors that disagree get stuck exchanging databases (EXSTART/EXCHANGE). */
  mtu?: number;
}

function wildcardMatch(ip: string, address: string, wildcard: string) {
  const care = ~ipToInt(wildcard) >>> 0;
  return ((ipToInt(ip) & care) >>> 0) === ((ipToInt(address) & care) >>> 0);
}

function isPassive(process: { passive: string[]; passiveDefault?: boolean; nonPassive?: string[] }, name: string) {
  return process.passiveDefault ? !(process.nonPassive ?? []).includes(name) : process.passive.includes(name);
}

const timers = (iface: Iface) => {
  const hello = iface.ospfHello ?? 10;
  return { hello, dead: iface.ospfDead ?? hello * 4 };
};

function interfacesV2(t: Topology): OIf[] {
  const out: OIf[] = [];
  for (const dev of Object.values(t.devices)) {
    if (!dev.ios || !routesPackets(dev)) continue;
    for (const process of dev.ios.cfg.ospf) {
      const rid = ospfRouterId(t, dev, process.pid);
      if (rid === "0.0.0.0") continue;
      for (const ifc of l3Ifaces(t, dev)) {
        if (ifc.virtual) continue;
        const iface = findIface(dev, ifc.name)!;
        let area: string | undefined;
        if (iface.ospfArea?.pid === process.pid) area = iface.ospfArea.area;
        else if (!iface.ospfArea) area = process.networks.find((net) => wildcardMatch(ifc.ip, net.address, net.wildcard))?.area;
        if (area === undefined) continue;
        const loopback = iface.kind === "loopback";
        const p2p = iface.ospfNetwork === "point-to-point";
        const len = maskToPrefix(ifc.mask) ?? 32;
        out.push({
          v: 2,
          dev,
          pid: process.pid,
          name: ifc.name,
          iface,
          area,
          passive: loopback || isPassive(process, ifc.name),
          cost: ospfCost(iface, process.refBw),
          priority: iface.ospfPriority ?? 1,
          rid,
          ...timers(iface),
          p2p,
          loopback,
          addr: ifc.ip,
          ip: ifc.ip,
          mask: ifc.mask,
          // A loopback is advertised as a /32 host route unless it is set to point-to-point.
          prefixes: [loopback && !p2p ? { network: ifc.ip, prefix: 32 } : { network: networkOf(ifc.ip, ifc.mask), prefix: len }],
          link: { dev, ifc },
          mtu: iface.mtu ?? 1500,
          subnet: `${networkOf(ifc.ip, ifc.mask)}/${ifc.mask}`,
        });
      }
    }
  }
  return out;
}

function interfacesV3(t: Topology): OIf[] {
  const out: OIf[] = [];
  for (const dev of Object.values(t.devices)) {
    if (!dev.ios || dev.ios.family === "l2switch" || !dev.ios.cfg.ipv6Routing) continue;
    for (const process of dev.ios.cfg.ospf6 ?? []) {
      const rid = ospf6RouterId(t, dev, process.pid);
      if (rid === "0.0.0.0") continue;
      for (const item of ifaces6(t, dev)) {
        const iface = findIface(dev, item.name)!;
        if (iface.ospf6?.pid !== process.pid) continue;
        const loopback = iface.kind === "loopback";
        out.push({
          v: 3,
          dev,
          pid: process.pid,
          name: item.name,
          iface,
          area: iface.ospf6.area,
          passive: loopback || process.passive.includes(item.name),
          cost: iface.ospf6Cost ?? ospfCost({ ...iface, ospfCost: undefined }),
          priority: iface.ospfPriority ?? 1,
          rid,
          ...timers(iface),
          p2p: iface.ospfNetwork === "point-to-point",
          loopback,
          addr: format6(item.linkLocal),
          prefixes: item.globals.map((global) =>
            loopback ? { network: format6(global.value), prefix: 128 } : { network: format6(networkOf6(global.value, global.prefix)), prefix: global.prefix }
          ),
          link: { dev, ifc: { name: item.name, ip: "", mask: "", mac: item.mac } },
          subnet: "",
        });
      }
    }
  }
  return out;
}

export const ospfInterfaces = (t: Topology, v: Version = 2) => (v === 2 ? interfacesV2(t) : interfacesV3(t));

/* ---------- segments, DR election, neighbours ---------- */

interface Segment {
  key: string;
  area: string;
  members: OIf[];
  dr?: OIf;
  bdr?: OIf;
  p2p?: boolean;
}

const ridCmp = (a: string, b: string) => ipToInt(a) - ipToInt(b);
const sameLink = (t: Topology, a: OIf, b: OIf) => a.dev !== b.dev && a.subnet === b.subnet && l2Reach(t, a.link, b.link);
const roleKey = (item: OIf) => `${item.v === 2 ? "ospfrole" : "ospf6role"}:${item.name}`;

function buildSegments(t: Topology, ifs: OIf[], log: boolean) {
  const active = ifs.filter((item) => !item.passive);

  // Hellos that disagree on area or timers never form an adjacency (and a wrong area is logged).
  for (const item of active) {
    const wrongArea = active.find((other) => other.area !== item.area && sameLink(t, item, other));
    const tag = item.v === 2 ? "OSPF" : "OSPFv3";
    track(
      item.dev,
      `${item.v === 2 ? "ospfmm" : "ospf6mm"}:${item.name}`,
      wrongArea ? wrongArea.area : undefined,
      wrongArea ? [`%${tag}-4-ERRRCV: Received invalid packet: mismatched area ID from ${wrongArea.v === 2 ? wrongArea.addr : wrongArea.addr.toUpperCase()}, ${item.name}`] : [],
      log
    );
  }

  const segments: Segment[] = [];
  stuckPairs.length = 0;
  for (const item of active) {
    const key = `${item.subnet}|${item.area}|${item.hello}|${item.dead}`;
    const onLink = segments.filter((seg) => seg.key === key && seg.members.some((other) => sameLink(t, other, item)));
    // Two routers with the same router ID never become neighbors (and both log it).
    const twin = onLink.flatMap((seg) => seg.members).find((other) => other.rid === item.rid && other.dev !== item.dev);
    const tag = item.v === 2 ? "OSPF" : "OSPFv3";
    track(item.dev, `${item.v === 2 ? "ospfdup" : "ospf6dup"}:${item.name}`, twin ? twin.rid : undefined, twin ? [`%${tag}-4-DUP_RTRID_NBR: ${tag} detected duplicate router-id ${twin.rid} from ${twin.addr} on interface ${item.name}`] : [], log);
    if (twin) {
      track(twin.dev, `${twin.v === 2 ? "ospfdup" : "ospf6dup"}:${twin.name}`, item.rid, [`%${tag}-4-DUP_RTRID_NBR: ${tag} detected duplicate router-id ${item.rid} from ${item.addr} on interface ${twin.name}`], log);
      segments.push({ key: `${key}|dup:${item.dev.id}`, area: item.area, members: [item] });
      continue;
    }
    // Neighbors that disagree on MTU see each other but stall before FULL.
    const misfit = item.v === 2 ? onLink.flatMap((seg) => seg.members).find((other) => (other.mtu ?? 1500) !== (item.mtu ?? 1500)) : undefined;
    if (misfit) {
      stuckPairs.push([item, misfit]);
      segments.push({ key: `${key}|mtu:${item.dev.id}`, area: item.area, members: [item] });
      continue;
    }
    let segment = onLink[0];
    if (!segment) {
      segment = { key, area: item.area, members: [] };
      segments.push(segment);
    }
    segment.members.push(item);
  }

  for (const seg of segments) {
    if (seg.members.length === 2 && seg.members.every((item) => item.p2p)) {
      seg.p2p = true;
      for (const item of seg.members) if (item.dev.proto) delete item.dev.proto[roleKey(item)];
      continue;
    }
    if (seg.members.length < 2) {
      for (const item of seg.members) if (item.dev.proto) delete item.dev.proto[roleKey(item)];
      continue;
    }
    const eligible = seg.members.filter((item) => item.priority > 0);
    const rank = (a: OIf, b: OIf) => b.priority - a.priority || ridCmp(b.rid, a.rid);
    // DR election is not pre-emptive: an existing DR keeps the role.
    const sticky = (role: "DR" | "BDR") => eligible.find((item) => item.dev.proto?.[roleKey(item)] === role);
    seg.dr = sticky("DR") ?? [...eligible].sort(rank)[0];
    seg.bdr = [...eligible.filter((item) => item !== seg.dr)].sort((a, b) => {
      const keep = (item: OIf) => (item.dev.proto?.[roleKey(item)] === "BDR" ? 1 : 0);
      return keep(b) - keep(a) || rank(a, b);
    })[0];
    for (const item of seg.members) {
      item.dev.proto ??= {};
      item.dev.proto[roleKey(item)] = item === seg.dr ? "DR" : item === seg.bdr ? "BDR" : "DROTHER";
    }
  }
  return segments;
}

/** Pairs of interfaces on one link whose MTUs differ (filled while building segments). */
const stuckPairs: [OIf, OIf][] = [];

function buildNeighbors(t: Topology, v: Version, segments: Segment[], log: boolean) {
  const role = (seg: Segment, item: OIf) => (seg.p2p ? "  -" : item === seg.dr ? "DR" : item === seg.bdr ? "BDR" : "DROTHER");
  const tag = v === 2 ? "OSPF" : "OSPFv3";
  for (const dev of Object.values(t.devices)) {
    if (!dev.ios) continue;
    const nbrs: OspfNeighbor[] = [];
    for (const seg of segments) {
      for (const mine of seg.members.filter((item) => item.dev === dev)) {
        for (const other of seg.members.filter((item) => item.dev !== dev)) {
          const full = seg.p2p || seg.dr === mine || seg.bdr === mine || seg.dr === other || seg.bdr === other;
          nbrs.push({ pid: mine.pid, routerId: other.rid, priority: other.priority, state: `${full ? "FULL" : "2WAY"}/${role(seg, other)}`, address: other.addr, iface: mine.name });
        }
      }
    }
    for (const [a, b] of v === 2 ? stuckPairs : []) {
      for (const [mine, other] of [[a, b], [b, a]] as const) {
        if (mine.dev !== dev || nbrs.some((nbr) => nbr.routerId === other.rid && nbr.iface === mine.name)) continue;
        // The router with the lower MTU accepts the DBD but the other one drops it: one sits in EXCHANGE, the other in EXSTART.
        nbrs.push({ pid: mine.pid, routerId: other.rid, priority: other.priority, state: (mine.mtu ?? 1500) < (other.mtu ?? 1500) ? "EXCHANGE/  -" : "EXSTART/  -", address: other.addr, iface: mine.name });
      }
    }
    const previous = v === 2 ? dev.ospfNbrs : dev.ospf6Nbrs;
    const before = new Map((previous ?? []).map((nbr) => [`${nbr.routerId}|${nbr.iface}`, nbr]));
    const after = new Map(nbrs.map((nbr) => [`${nbr.routerId}|${nbr.iface}`, nbr]));
    if (log && dev.screen) {
      for (const [key, nbr] of after) {
        if (!before.has(key) && nbr.state.startsWith("FULL")) {
          dev.screen.push(`%${tag}-5-ADJCHG: Process ${nbr.pid}, Nbr ${nbr.routerId} on ${nbr.iface} from LOADING to FULL, Loading Done`);
        }
      }
      for (const [key, nbr] of before) {
        if (!after.has(key) && nbr.state.startsWith("FULL")) {
          dev.screen.push(`%${tag}-5-ADJCHG: Process ${nbr.pid}, Nbr ${nbr.routerId} on ${nbr.iface} from FULL to DOWN, Neighbor Down: Interface down or detached`);
        }
      }
    }
    if (v === 2) dev.ospfNbrs = nbrs;
    else dev.ospf6Nbrs = nbrs;
  }
}

/* ---------- SPF inside one area ---------- */

interface Spf {
  dist: Map<string, number>;
  hop: Map<string, { nextHop: string; iface: string }>;
}

function spf(self: Device, transit: Segment[]): Spf {
  const dist = new Map<string, number>([[`r:${self.id}`, 0]]);
  const first = new Map<string, { nextHop: string; iface: string }>();
  const visited = new Set<string>();
  const edges = (node: string): { to: string; cost: number }[] => {
    if (node.startsWith("r:")) {
      const id = node.slice(2);
      return transit.flatMap((seg, index) => seg.members.filter((item) => item.dev.id === id).map((item) => ({ to: `s:${index}`, cost: item.cost })));
    }
    return transit[Number(node.slice(2))].members.map((item) => ({ to: `r:${item.dev.id}`, cost: 0 }));
  };
  while (true) {
    let current: string | undefined;
    for (const [node, value] of dist) if (!visited.has(node) && (current === undefined || value < dist.get(current)!)) current = node;
    if (current === undefined) break;
    visited.add(current);
    for (const edge of edges(current)) {
      const value = dist.get(current)! + edge.cost;
      if (value >= (dist.get(edge.to) ?? Infinity)) continue;
      dist.set(edge.to, value);
      if (current === `r:${self.id}`) {
        const mine = transit[Number(edge.to.slice(2))].members.find((item) => item.dev === self)!;
        first.set(edge.to, { nextHop: "", iface: mine.name });
      } else if (current.startsWith("s:") && first.get(current)?.nextHop === "") {
        const hop = transit[Number(current.slice(2))].members.find((item) => `r:${item.dev.id}` === edge.to)!;
        first.set(edge.to, { nextHop: hop.addr, iface: first.get(current)!.iface });
      } else {
        first.set(edge.to, first.get(current)!);
      }
    }
  }
  const out: Spf = { dist: new Map(), hop: new Map() };
  for (const [node, value] of dist) {
    if (!node.startsWith("r:")) continue;
    out.dist.set(node.slice(2), value);
    const hop = first.get(node);
    if (hop) out.hop.set(node.slice(2), hop);
  }
  return out;
}

/* ---------- the whole computation ---------- */

interface Candidate {
  network: string;
  prefix: number;
  metric: number;
}

interface Summary extends Candidate {
  adv: Device;
  /** A type-4 style entry for reaching an ASBR in another area. */
  asbr?: boolean;
}

const keyOf = (item: { network: string; prefix: number }) => `${item.network}/${item.prefix}`;

function within(network: string, prefix: number, range: { network: string; mask: string }) {
  const len = maskToPrefix(range.mask) ?? 32;
  if (prefix < len) return false;
  return networkOf(network, range.mask) === networkOf(range.network, range.mask);
}

function compute(t: Topology, v: Version, log: boolean) {
  const ifs = ospfInterfaces(t, v);
  const segments = buildSegments(t, ifs, log);
  buildNeighbors(t, v, segments, log);

  const routers = [...new Set(ifs.map((item) => item.dev))];
  const areasOf = new Map<Device, Set<string>>(routers.map((dev) => [dev, new Set(ifs.filter((item) => item.dev === dev).map((item) => item.area))]));
  const isAbr = (dev: Device) => (areasOf.get(dev)?.size ?? 0) >= 2 && areasOf.get(dev)!.has("0");
  const process = (dev: Device): OspfProcess | undefined => {
    const pid = ifs.find((item) => item.dev === dev)?.pid;
    return v === 2 ? dev.ios!.cfg.ospf.find((item) => item.pid === pid) : undefined;
  };

  const transitIn = new Map<string, Segment[]>();
  for (const seg of segments) if (seg.members.length >= 2 && (seg.dr || seg.p2p)) transitIn.set(seg.area, [...(transitIn.get(seg.area) ?? []), seg]);

  const spfCache = new Map<string, Spf>();
  const spfOf = (dev: Device, area: string) => {
    const key = `${dev.id}|${area}`;
    if (!spfCache.has(key)) spfCache.set(key, spf(dev, transitIn.get(area) ?? []));
    return spfCache.get(key)!;
  };

  // ASBRs: routers that originate a default route into OSPF (OSPFv2 only).
  const asbrs =
    v === 2
      ? routers.filter((dev) => process(dev)?.defaultOriginate && (process(dev)?.defaultAlways || dev.ios!.cfg.routes.some((route) => route.network === "0.0.0.0" && route.mask === "0.0.0.0")))
      : [];

  /** Intra-area routes a router computes for one of its areas (own prefixes have no next hop). */
  const intra = (dev: Device, area: string) => {
    const tree = spfOf(dev, area);
    const best = new Map<string, Candidate & { hop?: { nextHop: string; iface: string }; own: boolean }>();
    for (const item of ifs) {
      if (item.area !== area) continue;
      const own = item.dev === dev;
      const reach = own ? 0 : tree.dist.get(item.dev.id);
      if (reach === undefined) continue;
      for (const pfx of item.prefixes) {
        const metric = reach + item.cost;
        const existing = best.get(keyOf(pfx));
        if (existing && existing.own && !own) continue;
        if (existing && existing.own === own && existing.metric <= metric) continue;
        best.set(keyOf(pfx), { ...pfx, metric, own, hop: own ? undefined : tree.hop.get(item.dev.id) });
      }
    }
    return best;
  };

  /** What ABR "abr" advertises out of area "from": ranges applied, then the filters. */
  const exported = (abr: Device, from: string, into: string): Summary[] => {
    const proc = process(abr);
    let list: Candidate[] = [...intra(abr, from).values()].map(({ network, prefix, metric }) => ({ network, prefix, metric }));
    for (const range of (proc?.ranges ?? []).filter((item) => item.area === from)) {
      const parts = list.filter((item) => within(item.network, item.prefix, range));
      if (!parts.length) continue;
      list = list.filter((item) => !parts.includes(item));
      if (range.advertise) list.push({ network: networkOf(range.network, range.mask), prefix: maskToPrefix(range.mask) ?? 32, metric: Math.max(...parts.map((item) => item.metric)) });
    }
    const cfg = abr.ios!.cfg;
    const filterOut = proc?.filters?.find((item) => item.area === from && item.dir === "out")?.list;
    const filterIn = proc?.filters?.find((item) => item.area === into && item.dir === "in")?.list;
    if (v === 2) list = list.filter((item) => prefixPermits(cfg, filterOut, item.network, item.prefix) && prefixPermits(cfg, filterIn, item.network, item.prefix));
    const out: Summary[] = list.map((item) => ({ ...item, adv: abr }));
    // ASBRs inside "from" stay reachable from other areas.
    const tree = spfOf(abr, from);
    for (const asbr of asbrs) {
      if (asbr === abr || !areasOf.get(asbr)?.has(from) || tree.dist.get(asbr.id) === undefined) continue;
      out.push({ network: `asbr:${asbr.id}`, prefix: 32, metric: tree.dist.get(asbr.id)!, adv: abr, asbr: true });
    }
    return out;
  };

  const summaries = new Map<string, Summary[]>();
  const add = (area: string, items: Summary[]) => summaries.set(area, [...(summaries.get(area) ?? []), ...items]);
  const abrs = routers.filter(isAbr);

  // Into the backbone: each ABR summarizes its non-backbone areas.
  for (const abr of abrs) for (const area of areasOf.get(abr)!) if (area !== "0") add("0", exported(abr, area, "0"));

  // Into each non-backbone area: the ABR's other areas, plus what it learned over the backbone.
  for (const abr of abrs) {
    const proc = process(abr);
    const ownKeys = new Set<string>();
    for (const area of areasOf.get(abr)!) for (const key of intra(abr, area).keys()) ownKeys.add(key);
    const backbone = spfOf(abr, "0");
    const learned = new Map<string, Summary>();
    for (const item of summaries.get("0") ?? []) {
      if (item.adv === abr || ownKeys.has(keyOf(item))) continue;
      const reach = backbone.dist.get(item.adv.id);
      if (reach === undefined) continue;
      const metric = reach + item.metric;
      const existing = learned.get(keyOf(item));
      if (!existing || existing.metric > metric) learned.set(keyOf(item), { ...item, metric, adv: abr });
    }
    for (const into of areasOf.get(abr)!) {
      if (into === "0") continue;
      const items: Summary[] = [];
      for (const from of areasOf.get(abr)!) if (from !== into) items.push(...exported(abr, from, into));
      const filterIn = proc?.filters?.find((item) => item.area === into && item.dir === "in")?.list;
      const filterOut = proc?.filters?.find((item) => item.area === "0" && item.dir === "out")?.list;
      for (const item of learned.values()) {
        if (!item.asbr && v === 2 && !(prefixPermits(abr.ios!.cfg, filterIn, item.network, item.prefix) && prefixPermits(abr.ios!.cfg, filterOut, item.network, item.prefix))) continue;
        items.push(item);
      }
      // One LSA per prefix from this ABR: the cheapest.
      const unique = new Map<string, Summary>();
      for (const item of items) if (!unique.has(keyOf(item)) || unique.get(keyOf(item))!.metric > item.metric) unique.set(keyOf(item), item);
      add(into, [...unique.values()]);
    }
  }

  for (const self of routers) {
    const areas = areasOf.get(self)!;
    const connected =
      v === 2
        ? new Set(l3Ifaces(t, self).map((ifc) => `${networkOf(ifc.ip, ifc.mask)}/${maskToPrefix(ifc.mask)}`))
        : new Set(ifaces6(t, self).flatMap((item) => item.globals.map((g) => `${format6(networkOf6(g.value, g.prefix))}/${g.prefix}`)));
    const best = new Map<string, OspfRoute & { inter: boolean }>();
    const offer = (route: OspfRoute, inter: boolean) => {
      const key = `${route.network}/${route.prefix}`;
      if (connected.has(key)) return;
      const existing = best.get(key);
      if (existing && (!existing.inter && inter)) return;
      if (existing && existing.inter === inter && existing.metric <= route.metric) return;
      best.set(key, { ...route, inter });
    };

    for (const area of areas) {
      for (const route of intra(self, area).values()) {
        if (route.own || !route.hop?.nextHop) continue;
        offer({ code: "O", network: route.network, prefix: route.prefix, nextHop: route.hop.nextHop, iface: route.hop.iface, metric: route.metric }, false);
      }
    }

    const viaAreas = isAbr(self) ? ["0"] : [...areas];
    for (const area of viaAreas) {
      const tree = spfOf(self, area);
      for (const item of summaries.get(area) ?? []) {
        if (item.adv === self || item.asbr) continue;
        const reach = tree.dist.get(item.adv.id);
        const hop = tree.hop.get(item.adv.id);
        if (reach === undefined || !hop?.nextHop) continue;
        offer({ code: v === 2 ? "O IA" : "OI", network: item.network, prefix: item.prefix, nextHop: hop.nextHop, iface: hop.iface, metric: reach + item.metric }, true);
      }
    }

    // A default route from an ASBR: in a shared area directly, otherwise through an ABR.
    let external: { reach: number; hop: { nextHop: string; iface: string } } | undefined;
    for (const asbr of asbrs) {
      if (asbr === self) continue;
      for (const area of areas) {
        const tree = spfOf(self, area);
        const candidates: { reach: number; hop?: { nextHop: string; iface: string } }[] = [];
        if (areasOf.get(asbr)!.has(area)) candidates.push({ reach: tree.dist.get(asbr.id) ?? Infinity, hop: tree.hop.get(asbr.id) });
        if (!isAbr(self) || area === "0") {
          for (const item of (summaries.get(area) ?? []).filter((entry) => entry.asbr && entry.network === `asbr:${asbr.id}` && entry.adv !== self)) {
            const reach = tree.dist.get(item.adv.id);
            if (reach !== undefined) candidates.push({ reach: reach + item.metric, hop: tree.hop.get(item.adv.id) });
          }
        }
        for (const item of candidates) {
          if (!item.hop?.nextHop || item.reach === Infinity) continue;
          if (!external || item.reach < external.reach) external = { reach: item.reach, hop: item.hop };
        }
      }
    }
    if (external) offer({ code: "O*E2", network: "0.0.0.0", prefix: 0, nextHop: external.hop.nextHop, iface: external.hop.iface, metric: 1 }, true);

    let routes: OspfRoute[] = [...best.values()].map(({ code, network, prefix, nextHop, iface, metric }) => ({ code, network, prefix, nextHop, iface, metric }));

    const proc = process(self);
    if (v === 2 && proc?.distributeIn) routes = routes.filter((route) => prefixPermits(self.ios!.cfg, proc.distributeIn, route.network, route.prefix));

    // An ABR that summarizes installs a discard route so it never loops traffic for missing parts.
    if (v === 2 && isAbr(self)) {
      for (const range of (proc?.ranges ?? []).filter((item) => item.advertise && areas.has(item.area))) {
        const parts = [...intra(self, range.area).values()].filter((item) => within(item.network, item.prefix, range));
        const network = networkOf(range.network, range.mask);
        const prefix = maskToPrefix(range.mask) ?? 32;
        if (!parts.length || connected.has(`${network}/${prefix}`)) continue;
        routes.push({ code: "O", network, prefix, nextHop: "", iface: "Null0", metric: Math.max(...parts.map((item) => item.metric)) });
      }
    }

    if (v === 2) {
      self.ospfRoutes = routes;
      self.ospfDb = database(self, proc?.pid ?? 1, ifs, segments, summaries, asbrs, areas);
    } else self.ospf6Routes = routes;
  }

  for (const dev of Object.values(t.devices)) {
    if (!dev.ios || routers.includes(dev)) continue;
    if (v === 2) {
      dev.ospfRoutes = [];
      dev.ospfDb = undefined;
    } else dev.ospf6Routes = [];
  }
  return ifs;
}

function database(self: Device, pid: number, ifs: OIf[], segments: Segment[], summaries: Map<string, Summary[]>, asbrs: Device[], areas: Set<string>): OspfDb {
  const rid = ifs.find((item) => item.dev === self)!.rid;
  const sorted = [...areas].sort((a, b) => Number(a) - Number(b));
  return {
    rid,
    pid,
    areas: sorted.map((area) => {
      const inArea = ifs.filter((item) => item.area === area);
      const routers = [...new Map(inArea.map((item) => [item.dev.id, item.rid])).entries()].map(([id, routerRid]) => ({
        rid: routerRid,
        // A point-to-point neighbour adds a link of its own besides the stub network.
        links: inArea.filter((item) => item.dev.id === id).reduce((sum, item) => sum + (segments.some((seg) => seg.p2p && seg.members.includes(item)) ? 2 : 1), 0),
      }));
      return {
        area,
        routers: routers.sort((a, b) => ridCmp(a.rid, b.rid)),
        nets: segments.filter((seg) => seg.area === area && seg.dr && seg.members.length >= 2).map((seg) => ({ id: seg.dr!.addr, adv: seg.dr!.rid })),
        summaries: (summaries.get(area) ?? [])
          .filter((item) => !item.asbr)
          .map((item) => ({ id: item.network, adv: ifs.find((entry) => entry.dev === item.adv)!.rid, metric: item.metric }))
          .sort((a, b) => ipToInt(a.id) - ipToInt(b.id) || ridCmp(a.adv, b.adv)),
      };
    }),
    externals: asbrs.map((dev) => ({ id: "0.0.0.0", adv: ifs.find((item) => item.dev === dev)!.rid })),
  };
}

export function recomputeOspf(t: Topology, log: boolean) {
  compute(t, 2, log);
  compute(t, 3, log);
}

/* ---------- show commands (OSPFv2) ---------- */

const deadTimer = (rid: string, dead = 40) => `00:00:${String(dead - 9 + (ipToInt(rid) % 9)).padStart(2, "0")}`;

export function showOspfNeighbor(dev: Device) {
  const out = ["", "Neighbor ID     Pri   State           Dead Time   Address         Interface"];
  for (const nbr of dev.ospfNbrs ?? []) {
    const dead = findIface(dev, nbr.iface)?.ospfDead ?? (findIface(dev, nbr.iface)?.ospfHello ?? 10) * 4;
    out.push(`${nbr.routerId.padEnd(16)}${String(nbr.priority).padStart(3)}   ${nbr.state.padEnd(16)}${deadTimer(nbr.routerId, Math.min(dead, 68)).padEnd(12)}${nbr.address.padEnd(16)}${nbr.iface}`);
  }
  return out;
}

function stateOf(dev: Device, item: OIf, nbrs: OspfNeighbor[]) {
  if (item.loopback) return "LOOP";
  if (item.p2p) return "P2P";
  if (!nbrs.length) return "DR";
  return dev.proto?.[roleKey(item)] ?? "DR";
}

export function showOspfInterfaceBrief(t: Topology, dev: Device) {
  const out = ["Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C"];
  for (const item of ospfInterfaces(t, 2).filter((entry) => entry.dev === dev)) {
    const nbrs = (dev.ospfNbrs ?? []).filter((nbr) => nbr.iface === item.name);
    const full = nbrs.filter((nbr) => nbr.state.startsWith("FULL")).length;
    const state = stateOf(dev, item, nbrs);
    const label = state === "DROTHER" ? "DROTH" : state;
    out.push(
      `${short(item.name).padEnd(13)}${String(item.pid).padEnd(6)}${item.area.padEnd(16)}${`${item.ip}/${maskToPrefix(item.mask!)}`.padEnd(19)}${String(item.cost).padEnd(6)}${label.padEnd(6)}${full}/${nbrs.length}`
    );
  }
  return out;
}

export function showIpOspf(t: Topology, dev: Device) {
  const out: string[] = [];
  const ifs = ospfInterfaces(t, 2).filter((entry) => entry.dev === dev);
  for (const process of dev.ios!.cfg.ospf) {
    const mine = ifs.filter((item) => item.pid === process.pid);
    const areas = [...new Set(mine.map((item) => item.area))].sort((a, b) => Number(a) - Number(b));
    const abr = areas.length > 1 && areas.includes("0");
    out.push(
      ` Routing Process "ospf ${process.pid}" with ID ${ospfRouterId(t, dev, process.pid)}`,
      " Start time: 00:00:12.345, Time elapsed: 00:12:34.567",
      " Supports only single TOS(TOS0) routes",
      " Supports opaque LSA",
      ...(abr ? [" It is an area border router"] : []),
      ...(dev.ospfDb?.externals.some((item) => item.adv === ospfRouterId(t, dev, process.pid)) ? [" It is an autonomous system boundary router"] : []),
      " Router is not originating router-LSAs with maximum metric",
      " Initial SPF schedule delay 5000 msecs",
      " Minimum hold time between two consecutive SPFs 10000 msecs",
      " Maximum wait time between two consecutive SPFs 10000 msecs",
      ` Reference bandwidth unit is ${process.refBw ?? 100} mbps`,
      ` Number of areas in this router is ${areas.length}. ${areas.length} normal 0 stub 0 nssa`,
      ...areas.flatMap((area) => {
        const ranges = (process.ranges ?? []).filter((item) => item.area === area);
        const parts = (range: (typeof ranges)[number]) =>
          ifs.filter((item) => item.area === area).length && dev.ospfDb ? (dev.ospfRoutes ?? []).filter((route) => route.iface === "Null0" && route.network === networkOf(range.network, range.mask)).length : 0;
        return [
          `    Area ${area === "0" ? "BACKBONE(0)" : area}`,
          `        Number of interfaces in this area is ${mine.filter((item) => item.area === area).length}`,
          "        Area has no authentication",
          ...(ranges.length
            ? [
                "        Area ranges are",
                ...ranges.map((range) => `           ${networkOf(range.network, range.mask)}/${maskToPrefix(range.mask)} ${parts(range) ? "Active" : "Passive"} ${range.advertise ? "Advertise" : "DoNotAdvertise"}`),
              ]
            : []),
        ];
      }),
      ""
    );
  }
  return out;
}

/** show ip ospf interface [name]: network type, timers, state and the DR/BDR on each OSPF interface. */
export function showOspfInterface(t: Topology, dev: Device, only?: string) {
  const out: string[] = [];
  const ifs = ospfInterfaces(t, 2).filter((entry) => entry.dev === dev && (!only || entry.name === only));
  for (const item of ifs) {
    const nbrs = (dev.ospfNbrs ?? []).filter((nbr) => nbr.iface === item.name);
    const role = dev.proto?.[roleKey(item)] ?? (nbrs.length ? "DROTHER" : "DR");
    const self = { id: item.rid, ip: item.addr };
    const find = (suffix: string) => {
      const nbr = nbrs.find((entry) => entry.state.endsWith(suffix));
      return nbr ? { id: nbr.routerId, ip: nbr.address } : null;
    };
    const dr = role === "DR" ? self : find("/DR");
    const bdr = role === "BDR" ? self : find("/BDR");
    const via = item.iface.ospfArea ? "Interface Attached" : "Network Statement";
    out.push(
      `${item.name} is up, line protocol is up`,
      `  Internet Address ${item.ip}/${maskToPrefix(item.mask!)}, Area ${item.area}, Attached via ${via}`,
      `  Process ID ${item.pid}, Router ID ${item.rid}, Network Type ${item.loopback && !item.p2p ? "LOOPBACK" : item.p2p ? "POINT_TO_POINT" : "BROADCAST"}, Cost: ${item.cost}`
    );
    if (item.loopback && !item.p2p) {
      out.push("  Loopback interface is treated as a stub Host", "");
      continue;
    }
    if (item.p2p) out.push("  Transmit Delay is 1 sec, State POINT_TO_POINT");
    else {
      out.push(`  Transmit Delay is 1 sec, State ${role}, Priority ${item.priority}`);
      out.push(dr ? `  Designated Router (ID) ${dr.id}, Interface address ${dr.ip}` : "  No designated router on this network");
      out.push(bdr ? `  Backup Designated router (ID) ${bdr.id}, Interface address ${bdr.ip}` : "  No backup designated router on this network");
    }
    out.push(
      `  Timer intervals configured, Hello ${item.hello}, Dead ${item.dead}, Wait ${item.dead}, Retransmit 5`,
      ...(item.passive ? ["    No Hellos (Passive interface)"] : [`    Hello due in 00:00:0${Math.min(4, item.hello - 1)}`]),
      `  Neighbor Count is ${nbrs.length}, Adjacent neighbor count is ${nbrs.filter((nbr) => nbr.state.startsWith("FULL")).length}`,
      ...nbrs.filter((nbr) => nbr.state.startsWith("FULL")).map((nbr) => `    Adjacent with neighbor ${nbr.routerId}${nbr.state.endsWith("/DR") ? "  (Designated Router)" : nbr.state.endsWith("/BDR") ? "  (Backup Designated Router)" : ""}`),
      ""
    );
  }
  return out;
}

const age = (seed: string) => String(100 + (ipToInt(seed.includes(".") ? seed : "0.0.0.1") % 1600));
const seq = (seed: string) => `0x8000000${1 + (ipToInt(seed.includes(".") ? seed : "0.0.0.1") % 8)}`;
const checksum = (a: string, b: string) => `0x00${((ipToInt(a) ^ (ipToInt(b) >>> 3)) & 0xffff).toString(16).toUpperCase().padStart(4, "0")}`;

/** show ip ospf database: the LSAs this router holds, area by area. */
export function showOspfDatabase(dev: Device, kind?: "router" | "network" | "summary" | "external") {
  const db = dev.ospfDb;
  if (!db) return [];
  const out = ["", `            OSPF Router with ID (${db.rid}) (Process ID ${db.pid})`];
  const row = (id: string, adv: string, extra = "") => `${id.padEnd(16)}${adv.padEnd(16)}${age(id + adv).padEnd(12)}${seq(adv)} ${checksum(id, adv)}${extra}`;
  for (const area of db.areas) {
    if (!kind || kind === "router") {
      out.push("", `                Router Link States (Area ${area.area})`, "", "Link ID         ADV Router      Age         Seq#       Checksum Link count");
      for (const item of area.routers) out.push(row(item.rid, item.rid, ` ${item.links}`));
    }
    if ((!kind || kind === "network") && area.nets.length) {
      out.push("", `                Net Link States (Area ${area.area})`, "", "Link ID         ADV Router      Age         Seq#       Checksum");
      for (const item of area.nets) out.push(row(item.id, item.adv));
    }
    if ((!kind || kind === "summary") && area.summaries.length) {
      out.push("", `                Summary Net Link States (Area ${area.area})`, "", "Link ID         ADV Router      Age         Seq#       Checksum");
      for (const item of area.summaries) out.push(row(item.id, item.adv));
    }
  }
  if ((!kind || kind === "external") && db.externals.length) {
    out.push("", "                Type-5 AS External Link States", "", "Link ID         ADV Router      Age         Seq#       Checksum Tag");
    for (const item of db.externals) out.push(row(item.id, item.adv, " 1"));
  }
  return out;
}

/* ---------- show commands (OSPFv3) ---------- */

const interfaceId = (dev: Device, name: string) => dev.ios!.cfg.ifaces.findIndex((ifc) => ifc.name === name) + 1;

export function showIpv6OspfNeighbor(t: Topology, dev: Device) {
  const out: string[] = [];
  for (const process of dev.ios!.cfg.ospf6 ?? []) {
    out.push("", `            OSPFv3 Router with ID (${ospf6RouterId(t, dev, process.pid)}) (Process ID ${process.pid})`, "", "Neighbor ID     Pri   State           Dead Time   Interface ID    Interface");
    for (const nbr of (dev.ospf6Nbrs ?? []).filter((item) => item.pid === process.pid)) {
      const all = ospfInterfaces(t, 3);
      const local = all.find((item) => item.dev === dev && item.name === nbr.iface);
      const remoteIf = all.find((item) => item.dev !== dev && item.rid === nbr.routerId && item.addr === nbr.address && (!local || sameLink(t, local, item)));
      const peer = remoteIf?.dev;
      out.push(
        `${nbr.routerId.padEnd(16)}${String(nbr.priority).padStart(3)}   ${nbr.state.padEnd(16)}${deadTimer(nbr.routerId).padEnd(12)}${String(remoteIf ? interfaceId(peer!, remoteIf.name) : 0).padEnd(16)}${nbr.iface}`
      );
    }
  }
  return out;
}

export function showIpv6OspfInterfaceBrief(t: Topology, dev: Device) {
  const out = ["Interface    PID   Area            Intf ID    Cost  State Nbrs F/C"];
  for (const item of ospfInterfaces(t, 3).filter((entry) => entry.dev === dev)) {
    const nbrs = (dev.ospf6Nbrs ?? []).filter((nbr) => nbr.iface === item.name);
    const full = nbrs.filter((nbr) => nbr.state.startsWith("FULL")).length;
    const state = stateOf(dev, item, nbrs);
    out.push(
      `${short(item.name).padEnd(13)}${String(item.pid).padEnd(6)}${item.area.padEnd(16)}${String(interfaceId(dev, item.name)).padEnd(11)}${String(item.cost).padEnd(6)}${(state === "DROTHER" ? "DROTH" : state).padEnd(6)}${full}/${nbrs.length}`
    );
  }
  return out;
}

export function showIpv6Ospf(t: Topology, dev: Device) {
  const out: string[] = [];
  const ifs = ospfInterfaces(t, 3).filter((entry) => entry.dev === dev);
  for (const process of dev.ios!.cfg.ospf6 ?? []) {
    const rid = ospf6RouterId(t, dev, process.pid);
    const mine = ifs.filter((item) => item.pid === process.pid);
    const areas = [...new Set(mine.map((item) => item.area))].sort((a, b) => Number(a) - Number(b));
    out.push(
      ` OSPFv3 ${process.pid} address-family ipv6`,
      ` Router ID ${rid}`,
      ...(rid === "0.0.0.0" ? [" Router is not running: no router ID (configure router-id)"] : []),
      ...(areas.length > 1 && areas.includes("0") ? [" It is an area border router"] : []),
      ` Number of areas in this router is ${areas.length}. ${areas.length} normal 0 stub 0 nssa`,
      ...areas.flatMap((area) => [`    Area ${area === "0" ? "BACKBONE(0)" : area}`, `        Number of interfaces in this area is ${mine.filter((item) => item.area === area).length}`]),
      ""
    );
  }
  return out;
}

export function ospf6Config(cfg: IosConfig) {
  const out: string[] = [];
  for (const process of cfg.ospf6 ?? []) {
    out.push(`ipv6 router ospf ${process.pid}`);
    if (process.routerId) out.push(` router-id ${process.routerId}`);
    for (const name of process.passive) out.push(` passive-interface ${name}`);
    out.push("!");
  }
  return out;
}

export function ospfRangeText(range: { network: string; mask: string }) {
  return `${networkOf(range.network, range.mask)} ${range.mask}`;
}

export { prefixToMask };

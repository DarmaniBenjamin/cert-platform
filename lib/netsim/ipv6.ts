import type { Device, Iface, Ipv6StaticRoute, Topology } from "./types";
import { findIface, ifState, l2Reach, type L3If } from "./net";

/*
 * IPv6 for the simulator: addressing (manual, EUI-64, link-local, SLAAC),
 * connected and static routes, neighbor discovery and ping. Kept separate from
 * the IPv4 forwarding code, which it reuses only for Layer 2 reachability.
 */

/** BigInt() rather than 1n literals: the project targets ES2017. */
const B = BigInt;
const ALL = (B(1) << B(128)) - B(1);

/** Parse an IPv6 address ("2001:db8::1", "::", "fe80::1") into a 128-bit number. */
export function parse6(text: string): bigint | null {
  const value = text.trim().toLowerCase();
  if (!/^[0-9a-f:]+$/.test(value) || value.length < 2) return null;
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const part = (chunk: string) => (chunk === "" ? [] : chunk.split(":"));
  const head = part(halves[0]);
  const tail = halves.length === 2 ? part(halves[1]) : [];
  if ([...head, ...tail].some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  return groups.reduce((total, group) => (total << B(16)) | BigInt(parseInt(group, 16)), B(0));
}

export const isIpv6 = (text: string) => parse6(text) !== null;

/** RFC 5952 text: lowercase, leading zeros dropped, the longest run of zero groups as "::". */
export function format6(value: bigint, upper = false) {
  const groups = Array.from({ length: 8 }, (_, index) => Number((value >> BigInt(112 - index * 16)) & B(0xffff)));
  let best = { start: -1, length: 0 };
  for (let index = 0; index < 8; ) {
    if (groups[index] !== 0) {
      index++;
      continue;
    }
    let end = index;
    while (end < 8 && groups[end] === 0) end++;
    if (end - index > best.length && end - index >= 2) best = { start: index, length: end - index };
    index = end;
  }
  const hex = groups.map((group) => group.toString(16));
  let text: string;
  if (best.start < 0) text = hex.join(":");
  else text = `${hex.slice(0, best.start).join(":")}::${hex.slice(best.start + best.length).join(":")}`;
  return upper ? text.toUpperCase() : text;
}

export const maskBits = (prefix: number) => (prefix === 0 ? B(0) : (ALL << BigInt(128 - prefix)) & ALL);
export const networkOf6 = (value: bigint, prefix: number) => value & maskBits(prefix);

/** Parse "2001:db8::1/64". */
export function parsePrefix6(text: string) {
  const match = text.match(/^([0-9a-f:]+)\/(\d{1,3})$/i);
  if (!match) return null;
  const value = parse6(match[1]);
  const prefix = Number(match[2]);
  if (value === null || prefix > 128) return null;
  return { value, prefix };
}

/** Modified EUI-64 interface ID from a MAC address: flip the U/L bit and insert FFFE. */
export function eui64(mac: string) {
  const hex = mac.replace(/[.:-]/g, "").toLowerCase();
  const first = (parseInt(hex.slice(0, 2), 16) ^ 0x02).toString(16).padStart(2, "0");
  return BigInt(`0x${first}${hex.slice(2, 6)}fffe${hex.slice(6, 12)}`);
}

export const linkLocalFor = (mac: string) => (B(0xfe80) << B(112)) | eui64(mac);

export function kindOf6(value: bigint) {
  if (value === B(0)) return "unspecified";
  if (value === B(1)) return "loopback";
  if (value >> B(120) === B(0xff)) return "multicast";
  if (value >> B(118) === B(0x3fa)) return "link-local";
  if (value >> B(121) === B(0x7e)) return "unique local";
  if (value >> B(125) === B(1)) return "global unicast";
  return "reserved";
}

/** Solicited-node multicast group: FF02::1:FF plus the last 24 bits of the address. */
export const solicitedNode = (value: bigint) => (B(0xff02) << B(112)) | (B(0x1ff) << B(24)) | (value & B(0xffffff));

/* ---------- addresses on a device ---------- */

export interface Global6 {
  value: bigint;
  prefix: number;
  eui64?: boolean;
  /** Learned from a router advertisement. */
  slaac?: boolean;
}

export interface If6 {
  name: string;
  mac: string;
  linkLocal: bigint;
  globals: Global6[];
}

function iosIf6(t: Topology, dev: Device, ifc: Iface, depth: number): If6 | null {
  const config = ifc.ipv6;
  if (!config || (!config.addrs.length && !config.enabled && !config.autoconfig)) return null;
  const manualLl = config.addrs.find((item) => item.linkLocal);
  const globals: Global6[] = [];
  for (const item of config.addrs) {
    if (item.linkLocal) continue;
    const value = parse6(item.addr);
    if (value === null) continue;
    globals.push(item.eui64 ? { value: networkOf6(value, 64) | eui64(ifc.mac), prefix: item.prefix, eui64: true } : { value, prefix: item.prefix });
  }
  if (config.autoconfig && depth === 0) {
    const ra = advertisedPrefix(t, dev, { name: ifc.name, ip: "", mask: "", mac: ifc.mac });
    if (ra) globals.push({ value: ra.network | eui64(ifc.mac), prefix: 64, slaac: true });
  }
  return { name: ifc.name, mac: ifc.mac, linkLocal: manualLl ? parse6(manualLl.addr)! : linkLocalFor(ifc.mac), globals };
}

/** IPv6-enabled interfaces of a router or switch that are up/up. */
export function ifaces6(t: Topology, dev: Device, depth = 0): If6[] {
  if (dev.pc) {
    const pc = pcIpv6(t, dev);
    return [{ name: dev.pc.ifaceName, mac: dev.pc.mac, linkLocal: linkLocalFor(dev.pc.mac), globals: pc.address ? [pc.address] : [] }];
  }
  const out: If6[] = [];
  for (const ifc of dev.ios!.cfg.ifaces) {
    if (ifState(t, dev, ifc).protocol !== "up") continue;
    const item = iosIf6(t, dev, ifc, depth);
    if (item) out.push(item);
  }
  return out;
}

/** The interface's IPv6 view even when it is down (for show commands). */
export function configured6(t: Topology, dev: Device, ifc: Iface) {
  return iosIf6(t, dev, ifc, 0);
}

const routes6On = (dev: Device) => !!dev.ios && dev.ios.family !== "l2switch" && !!dev.ios.cfg.ipv6Routing;

const asL3 = (item: If6): L3If => ({ name: item.name, ip: "", mask: "", mac: item.mac });

/**
 * A router advertisement reaching this interface: the first /64 global prefix
 * of an IPv6 router on the same link, plus that router's link-local address.
 */
export function advertisedPrefix(t: Topology, dev: Device, own: L3If) {
  for (const router of Object.values(t.devices)) {
    if (router === dev || !routes6On(router)) continue;
    for (const item of ifaces6(t, router, 1)) {
      const global = item.globals.find((entry) => entry.prefix === 64 && !entry.slaac);
      if (!global) continue;
      if (l2Reach(t, { dev, ifc: own }, { dev: router, ifc: asL3(item) })) {
        return { network: networkOf6(global.value, 64), gateway: item.linkLocal, router };
      }
    }
  }
  return null;
}

/** A Windows PC's IPv6 settings: SLAAC from a router advertisement (EUI-64 interface ID). */
export function pcIpv6(t: Topology, dev: Device) {
  const pc = dev.pc!;
  const ra = advertisedPrefix(t, dev, { name: pc.ifaceName, ip: "", mask: "", mac: pc.mac });
  if (!ra) return { address: null as Global6 | null, gateway: null as bigint | null };
  return { address: { value: ra.network | eui64(pc.mac), prefix: 64, slaac: true }, gateway: ra.gateway };
}

/* ---------- routing ---------- */

export interface Route6 {
  code: "C" | "L" | "S" | "O" | "OI";
  network: bigint;
  prefix: number;
  iface?: string;
  nextHop?: bigint;
  distance: number;
  metric?: number;
}

export function routingTable6(t: Topology, dev: Device): Route6[] {
  const list = ifaces6(t, dev);
  const out: Route6[] = [];
  for (const item of list) {
    for (const global of item.globals) {
      out.push({ code: "C", network: networkOf6(global.value, global.prefix), prefix: global.prefix, iface: item.name, distance: 0 });
      out.push({ code: "L", network: global.value, prefix: 128, iface: item.name, distance: 0 });
    }
  }
  if (!routes6On(dev)) return out;

  for (const route of dev.ios!.cfg.ipv6Routes ?? []) {
    const network = parse6(route.network);
    if (network === null) continue;
    const hop = route.nextHop ? parse6(route.nextHop) : null;
    let usable: boolean;
    if (route.exitIface) usable = list.some((item) => item.name === route.exitIface);
    else if (hop !== null && kindOf6(hop) !== "link-local") usable = list.some((item) => item.globals.some((g) => networkOf6(g.value, g.prefix) === networkOf6(hop, g.prefix)));
    else usable = false;
    if (!usable) continue;
    const existing = out.find((entry) => entry.network === network && entry.prefix === route.prefix);
    if (existing && existing.distance <= route.distance) continue;
    if (existing) out.splice(out.indexOf(existing), 1);
    out.push({ code: "S", network, prefix: route.prefix, iface: route.exitIface, nextHop: hop ?? undefined, distance: route.distance });
  }

  // OSPFv3 routes (next hop is the neighbour's link-local address) lose to connected and static routes.
  for (const route of dev.ospf6Routes ?? []) {
    const network = parse6(route.network);
    const hop = parse6(route.nextHop);
    if (network === null || hop === null) continue;
    if (out.some((entry) => entry.network === network && entry.prefix === route.prefix)) continue;
    if (!list.some((item) => item.name === route.iface)) continue;
    out.push({ code: route.code === "OI" ? "OI" : "O", network, prefix: route.prefix, iface: route.iface, nextHop: hop, distance: 110, metric: route.metric });
  }
  return out;
}

export function lookup6(table: Route6[], dst: bigint) {
  return table
    .filter((entry) => networkOf6(dst, entry.prefix) === entry.network)
    .sort((a, b) => b.prefix - a.prefix || a.distance - b.distance)[0];
}

function owns6(t: Topology, dev: Device, dst: bigint) {
  return ifaces6(t, dev).some((item) => item.linkLocal === dst || item.globals.some((g) => g.value === dst));
}

/** Which interface and next hop a packet to dst leaves from. */
function egress6(t: Topology, dev: Device, dst: bigint, via?: string): { ifc: If6; nextHop: bigint } | null {
  const list = ifaces6(t, dev);
  if (kindOf6(dst) === "link-local") {
    const ifc = via ? list.find((item) => item.name === via) : list.find((item) => neighborOf(t, dev, item, dst));
    return ifc ? { ifc, nextHop: dst } : null;
  }
  const onLink = list.find((item) => item.globals.some((g) => networkOf6(g.value, g.prefix) === networkOf6(dst, g.prefix)));
  if (!routes6On(dev)) {
    if (onLink) return { ifc: onLink, nextHop: dst };
    if (dev.pc) {
      const { gateway } = pcIpv6(t, dev);
      return gateway !== null ? { ifc: list[0], nextHop: gateway } : null;
    }
    return null;
  }
  const route = lookup6(routingTable6(t, dev), dst);
  if (!route) return null;
  if (route.code === "O" || route.code === "OI") {
    const ifc = list.find((item) => item.name === route.iface);
    return ifc ? { ifc, nextHop: route.nextHop! } : null;
  }
  if (route.code !== "S") {
    const ifc = list.find((item) => item.name === route.iface);
    return ifc ? { ifc, nextHop: dst } : null;
  }
  if (route.iface) {
    const ifc = list.find((item) => item.name === route.iface);
    return ifc ? { ifc, nextHop: route.nextHop ?? dst } : null;
  }
  const hop = route.nextHop!;
  const ifc = list.find((item) => item.globals.some((g) => networkOf6(g.value, g.prefix) === networkOf6(hop, g.prefix)));
  return ifc ? { ifc, nextHop: hop } : null;
}

/** The device on the same link as (dev, ifc) that owns address addr. */
function neighborOf(t: Topology, dev: Device, ifc: If6, addr: bigint) {
  for (const other of Object.values(t.devices)) {
    if (other === dev) continue;
    // Link-local addresses repeat on every link (a router may use FE80::1 on all of them).
    for (const match of ifaces6(t, other).filter((item) => item.linkLocal === addr || item.globals.some((g) => g.value === addr))) {
      if (l2Reach(t, { dev, ifc: asL3(ifc) }, { dev: other, ifc: asL3(match) })) return { dev: other, ifc: match };
    }
  }
  return null;
}

export interface Ping6Result {
  ok: boolean;
  reason?: "noroute" | "firsthop" | "drop";
  hops: string[];
  /** The first neighbor discovery of this ping's path, so the first echo is lost. */
  ndMiss: boolean;
  source?: bigint;
}

function forward6(t: Topology, dev: Device, dst: bigint, depth = 0, via?: string): Ping6Result & { delivered?: Device } {
  if (owns6(t, dev, dst)) return { ok: true, hops: [], ndMiss: false, delivered: dev };
  if (depth > 15) return { ok: false, reason: "drop", hops: [], ndMiss: false };
  const eg = egress6(t, dev, dst, depth === 0 ? via : undefined);
  if (!eg) return { ok: false, reason: depth === 0 ? "noroute" : "drop", hops: [], ndMiss: false };
  const source = kindOf6(dst) === "link-local" ? eg.ifc.linkLocal : (eg.ifc.globals[0]?.value ?? eg.ifc.linkLocal);
  const neighbor = neighborOf(t, dev, eg.ifc, eg.nextHop);
  if (!neighbor) return { ok: false, reason: depth === 0 ? "firsthop" : "drop", hops: [], ndMiss: false, source };

  dev.nd ??= {};
  neighbor.dev.nd ??= {};
  const key = format6(eg.nextHop);
  const ndMiss = !dev.nd[key];
  dev.nd[key] = `${neighbor.ifc.mac} ${eg.ifc.name}`;
  neighbor.dev.nd[format6(source)] = `${eg.ifc.mac} ${neighbor.ifc.name}`;

  const hopText = format6(eg.nextHop === dst ? dst : (neighbor.ifc.globals[0]?.value ?? eg.nextHop));
  if (eg.nextHop === dst || owns6(t, neighbor.dev, dst)) return { ok: true, hops: [format6(dst)], ndMiss, source, delivered: neighbor.dev };
  if (!routes6On(neighbor.dev)) return { ok: false, reason: "drop", hops: [hopText], ndMiss, source };
  const rest = forward6(t, neighbor.dev, dst, depth + 1);
  return { ...rest, hops: [hopText, ...rest.hops], ndMiss: ndMiss || rest.ndMiss, source, reason: rest.ok ? undefined : "drop" };
}

/** Ping an IPv6 address: the echo must arrive and the reply must find its way back. */
export function ping6(t: Topology, dev: Device, dst: bigint, via?: string): Ping6Result {
  const out = forward6(t, dev, dst, 0, via);
  if (!out.ok || !out.delivered || out.hops.length === 0) return out;
  if (out.source === undefined) return { ...out, ok: false, reason: "drop" };
  const back = forward6(t, out.delivered, out.source);
  return back.ok ? out : { ...out, ok: false, reason: "drop" };
}

/* ---------- show commands ---------- */

const short = (name: string) =>
  name.replace(/^GigabitEthernet/, "Gi").replace(/^FastEthernet/, "Fa").replace(/^Vlan/, "Vl").replace(/^Loopback/, "Lo");

export function showIpv6InterfaceBrief(t: Topology, dev: Device) {
  const out: string[] = [];
  for (const ifc of dev.ios!.cfg.ifaces) {
    if (ifc.switchport || ifc.kind === "portchannel") continue;
    const state = ifState(t, dev, ifc);
    const status = state.status === "administratively down" ? "administratively down" : state.status;
    out.push(`${ifc.name.padEnd(23)}[${status}/${state.protocol}]`);
    const item = configured6(t, dev, ifc);
    if (!item) out.push("    unassigned");
    else {
      out.push(`    ${format6(item.linkLocal, true)}`);
      for (const global of item.globals) out.push(`    ${format6(global.value, true)}`);
    }
  }
  return out;
}

export function showIpv6Interface(t: Topology, dev: Device, only?: string) {
  const out: string[] = [];
  const routing = routes6On(dev);
  for (const ifc of dev.ios!.cfg.ifaces) {
    if (only && ifc.name !== only) continue;
    const item = configured6(t, dev, ifc);
    if (!item) {
      if (only) out.push(`${ifc.name} is ${ifState(t, dev, ifc).status}, line protocol is ${ifState(t, dev, ifc).protocol}`, "  IPv6 is disabled");
      continue;
    }
    const state = ifState(t, dev, ifc);
    const up = state.protocol === "up";
    const groups = ["FF02::1", ...(routing ? ["FF02::2"] : []), ...[item.linkLocal, ...item.globals.map((g) => g.value)].map((value) => format6(solicitedNode(value), true))];
    out.push(
      `${ifc.name} is ${state.status}, line protocol is ${state.protocol}`,
      `  IPv6 is ${up ? "enabled" : "tentative"}, link-local address is ${format6(item.linkLocal, true)}${up ? "" : " [TEN]"}`,
      "  No Virtual link-local address(es):",
      ...(item.globals.length
        ? [
            ...(ifc.ipv6?.autoconfig ? ["  Stateless address autoconfig enabled"] : []),
            "  Global unicast address(es):",
            ...item.globals.map(
              (g) =>
                `    ${format6(g.value, true)}, subnet is ${format6(networkOf6(g.value, g.prefix), true)}/${g.prefix}${g.eui64 ? " [EUI]" : g.slaac ? " [EUI/CAL/PRE]" : ""}`
            ),
          ]
        : ["  No global unicast address is configured"]),
      "  Joined group address(es):",
      ...[...new Set(groups)].map((group) => `    ${group}`),
      "  MTU is 1500 bytes",
      "  ICMP error messages limited to one every 100 milliseconds",
      "  ICMP redirects are enabled",
      "  ICMP unreachables are sent",
      "  ND DAD is enabled, number of DAD attempts: 1",
      "  ND reachable time is 30000 milliseconds (using 30000)",
      ...(routing
        ? [
            "  ND advertised reachable time is 0 (unspecified)",
            "  ND advertised retransmit interval is 0 (unspecified)",
            "  ND router advertisements are sent every 200 seconds",
            "  ND router advertisements live for 1800 seconds",
            "  ND advertised default router preference is Medium",
            "  Hosts use stateless autoconfig for addresses.",
          ]
        : ["  Default router is not configured"]),
      ""
    );
  }
  return out;
}

export function showIpv6Route(t: Topology, dev: Device, filter?: "connected" | "static" | "ospf") {
  const keep = (code: string) => !filter || (filter === "connected" ? code === "C" || code === "L" : filter === "static" ? code === "S" : code.startsWith("O"));
  const table = routingTable6(t, dev).filter((route) => keep(route.code));
  const out = [
    `IPv6 Routing Table - default - ${table.length + 1} entries`,
    "Codes: C - Connected, L - Local, S - Static, U - Per-user Static route",
    "       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1",
    "       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP",
    "       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination",
    "       NDr - Redirect, O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1",
    "       OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1, ON2 - OSPF NSSA ext 2",
  ];
  const sorted = [...table].sort((a, b) => (a.network < b.network ? -1 : a.network > b.network ? 1 : a.prefix - b.prefix));
  for (const route of sorted) {
    out.push(`${route.code.padEnd(4)}${format6(route.network, true)}/${route.prefix} [${route.distance}/${route.metric ?? 0}]`);
    if (route.code === "C") out.push(`     via ${route.iface}, directly connected`);
    else if (route.code === "L") out.push(`     via ${route.iface}, receive`);
    else out.push(`     via ${[route.nextHop !== undefined ? format6(route.nextHop, true) : "", route.iface ?? ""].filter(Boolean).join(", ")}`);
  }
  if (!filter || filter === "connected") out.push("L   FF00::/8 [0/0]", "     via Null0, receive");
  out.push("");
  return out;
}

export function showIpv6Neighbors(dev: Device) {
  const out = ["IPv6 Address                              Age Link-layer Addr State Interface"];
  for (const [addr, entry] of Object.entries(dev.nd ?? {})) {
    const [mac, ifaceName = ""] = entry.split(" ");
    out.push(`${format6(parse6(addr)!, true).padEnd(42)}${"0".padStart(3)} ${mac}  REACH ${short(ifaceName)}`);
  }
  out.push("");
  return out;
}

/** Running-config lines for one interface. */
export function ipv6IfaceConfig(ifc: Iface) {
  const out: string[] = [];
  if (!ifc.ipv6) return out;
  for (const item of ifc.ipv6.addrs) {
    const text = format6(parse6(item.addr)!, true);
    if (item.linkLocal) out.push(` ipv6 address ${text} link-local`);
    else out.push(` ipv6 address ${text}/${item.prefix}${item.eui64 ? " eui-64" : ""}`);
  }
  if (ifc.ipv6.autoconfig) out.push(" ipv6 address autoconfig");
  if (ifc.ipv6.enabled) out.push(" ipv6 enable");
  return out;
}

export function ipv6RouteConfig(route: Ipv6StaticRoute) {
  const parts = [`ipv6 route ${format6(parse6(route.network)!, true)}/${route.prefix}`];
  if (route.exitIface) parts.push(route.exitIface);
  if (route.nextHop) parts.push(format6(parse6(route.nextHop)!, true));
  if (route.distance !== 1) parts.push(String(route.distance));
  return parts.join(" ");
}

export { short as short6 };

/** The IPv6 interface on a device, by name. */
export function iface6(t: Topology, dev: Device, name: string) {
  const ifc = findIface(dev, name);
  return ifc ? configured6(t, dev, ifc) : null;
}

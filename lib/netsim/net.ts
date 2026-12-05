import type { Device, Iface, LinkEnd, Topology } from "./types";
import { ipToInt, maskToPrefix, networkOf, parseVlanList, sameSubnet } from "./util";

export type IfState = {
  status: "up" | "down" | "administratively down";
  protocol: "up" | "down";
};

const UP: IfState = { status: "up", protocol: "up" };
const DOWN: IfState = { status: "down", protocol: "down" };
const ADMIN_DOWN: IfState = { status: "administratively down", protocol: "down" };

export function findIface(dev: Device, name: string): Iface | undefined {
  const lower = name.toLowerCase();
  return dev.ios?.cfg.ifaces.find((ifc) => ifc.name.toLowerCase() === lower);
}

export function peerOf(t: Topology, deviceId: string, iface: string): LinkEnd | null {
  for (const link of t.links) {
    if (link.a.device === deviceId && link.a.iface === iface) return link.b;
    if (link.b.device === deviceId && link.b.iface === iface) return link.a;
  }
  return null;
}

function endAdminUp(t: Topology, end: LinkEnd) {
  const dev = t.devices[end.device];
  if (!dev) return false;
  if (dev.kind === "pc") return true;
  const ifc = findIface(dev, end.iface);
  return !!ifc && !ifc.shutdown;
}

export function physUp(t: Topology, dev: Device, ifc: Iface) {
  if (ifc.shutdown) return false;
  const peer = peerOf(t, dev.id, ifc.name);
  return !!peer && endAdminUp(t, peer);
}

export function vlanExists(dev: Device, vlan: number) {
  return !!dev.ios?.cfg.vlans.some((item) => item.id === vlan);
}

export function allowedVlans(list: string): number[] | "all" {
  if (list === "all") return "all";
  return parseVlanList(list) ?? [];
}

export function trunkAllows(ifc: Iface, vlan: number) {
  const allowed = allowedVlans(ifc.switchport?.allowed ?? "all");
  return allowed === "all" || allowed.includes(vlan);
}

export function isTrunk(ifc: Iface) {
  return ifc.switchport?.mode === "trunk";
}

export function portVlan(ifc: Iface) {
  const sp = ifc.switchport;
  if (!sp) return null;
  return sp.mode === "trunk" ? sp.nativeVlan : sp.accessVlan;
}

export function portInVlan(ifc: Iface, vlan: number) {
  const sp = ifc.switchport;
  if (!sp) return false;
  if (sp.mode === "trunk") return trunkAllows(ifc, vlan);
  return sp.accessVlan === vlan;
}

export function ifState(t: Topology, dev: Device, ifc: Iface): IfState {
  if (ifc.shutdown) return ADMIN_DOWN;
  if (ifc.kind === "loopback") return UP;

  if (ifc.kind === "svi") {
    const vlan = Number(ifc.name.slice(4));
    if (!vlanExists(dev, vlan)) return DOWN;
    const active = dev.ios!.cfg.ifaces.some(
      (port) => port.kind === "ethernet" && portInVlan(port, vlan) && physUp(t, dev, port)
    );
    return active ? UP : DOWN;
  }

  return physUp(t, dev, ifc) ? UP : DOWN;
}

export interface L3If {
  name: string;
  ip: string;
  mask: string;
  mac: string;
}

export function l3Ifaces(t: Topology, dev: Device): L3If[] {
  if (dev.pc) {
    return dev.pc.ip
      ? [{ name: dev.pc.ifaceName, ip: dev.pc.ip, mask: dev.pc.mask, mac: dev.pc.mac }]
      : [];
  }

  return dev.ios!.cfg.ifaces
    .filter((ifc) => ifc.ip && ifc.mask && ifState(t, dev, ifc).protocol === "up")
    .map((ifc) => ({ name: ifc.name, ip: ifc.ip!, mask: ifc.mask!, mac: ifc.mac }));
}

export function ownerOf(t: Topology, ip: string) {
  for (const dev of Object.values(t.devices)) {
    const ifc = l3Ifaces(t, dev).find((item) => item.ip === ip);
    if (ifc) return { dev, ifc };
  }
  return null;
}

/* ---------- Layer 2 ---------- */

type Attachment =
  | { kind: "switch"; sw: Device; vlan: number; port?: Iface }
  | { kind: "direct"; peer: LinkEnd };

function attachment(t: Topology, dev: Device, ifaceName: string): Attachment | null {
  if (dev.kind === "switch") {
    const ifc = findIface(dev, ifaceName);
    if (ifc?.kind === "svi") return { kind: "switch", sw: dev, vlan: Number(ifc.name.slice(4)) };
  }

  if (dev.ios) {
    const ifc = findIface(dev, ifaceName);
    if (!ifc || !physUp(t, dev, ifc)) return null;
  }

  const peer = peerOf(t, dev.id, ifaceName);
  if (!peer) return null;
  const peerDev = t.devices[peer.device];

  if (peerDev.kind === "switch") {
    const port = findIface(peerDev, peer.iface);
    if (!port || !physUp(t, peerDev, port)) return null;
    const vlan = portVlan(port);
    if (vlan === null || !vlanExists(peerDev, vlan)) return null;
    if (isTrunk(port) && !trunkAllows(port, vlan)) return null;
    return { kind: "switch", sw: peerDev, vlan, port };
  }

  return { kind: "direct", peer };
}

function learnMac(sw: Device, vlan: number, mac: string, port?: Iface) {
  if (!port) return;
  const short = shortName(port.name);
  sw.macTable = sw.macTable.filter((entry) => !(entry.mac === mac && entry.vlan === vlan));
  sw.macTable.push({ vlan, mac, port: short });
}

export function l2Reach(
  t: Topology,
  a: { dev: Device; ifc: L3If },
  b: { dev: Device; ifc: L3If }
) {
  const left = attachment(t, a.dev, a.ifc.name);
  const right = attachment(t, b.dev, b.ifc.name);
  if (!left || !right) return false;

  if (left.kind === "direct") {
    return left.peer.device === b.dev.id && left.peer.iface === b.ifc.name;
  }

  if (right.kind !== "switch") return false;
  if (left.sw.id !== right.sw.id || left.vlan !== right.vlan) return false;

  learnMac(left.sw, left.vlan, a.ifc.mac, left.port);
  learnMac(right.sw, right.vlan, b.ifc.mac, right.port);
  return true;
}

/* ---------- Layer 3 ---------- */

export interface RouteEntry {
  code: "C" | "L" | "S" | "S*";
  network: string;
  prefix: number;
  iface?: string;
  nextHop?: string;
  distance: number;
}

export function routingTable(t: Topology, dev: Device): RouteEntry[] {
  const entries: RouteEntry[] = [];
  const ifaces = l3Ifaces(t, dev);

  for (const ifc of ifaces) {
    const prefix = maskToPrefix(ifc.mask) ?? 32;
    entries.push({ code: "C", network: networkOf(ifc.ip, ifc.mask), prefix, iface: ifc.name, distance: 0 });
    if (prefix < 32) entries.push({ code: "L", network: ifc.ip, prefix: 32, iface: ifc.name, distance: 0 });
  }

  for (const route of dev.ios?.cfg.routes ?? []) {
    const prefix = maskToPrefix(route.mask) ?? 0;
    if (entries.some((entry) => entry.network === route.network && entry.prefix === prefix && entry.code !== "S" && entry.code !== "S*")) continue;

    let usable = false;
    if (route.exitIface) {
      usable = ifaces.some((ifc) => ifc.name === route.exitIface);
    } else if (route.nextHop) {
      usable = ifaces.some((ifc) => sameSubnet(ifc.ip, route.nextHop!, ifc.mask));
    }
    if (!usable) continue;

    const existing = entries.find((entry) => entry.network === route.network && entry.prefix === prefix);
    if (existing && existing.distance < route.distance) continue;

    entries.push({
      code: prefix === 0 ? "S*" : "S",
      network: route.network,
      prefix,
      iface: route.exitIface,
      nextHop: route.nextHop,
      distance: route.distance,
    });
  }

  return entries;
}

function contains(entry: RouteEntry, ip: string) {
  if (entry.prefix === 0) return true;
  const mask = (0xffffffff << (32 - entry.prefix)) >>> 0;
  return ((ipToInt(ip) & mask) >>> 0) === ipToInt(entry.network);
}

export function lookup(table: RouteEntry[], ip: string) {
  return table
    .filter((entry) => contains(entry, ip))
    .sort((a, b) => b.prefix - a.prefix || a.distance - b.distance)[0];
}

interface Egress {
  ifc: L3If;
  nextHop: string;
}

export function egress(t: Topology, dev: Device, dst: string): Egress | null {
  const ifaces = l3Ifaces(t, dev);

  if (dev.kind !== "router") {
    const direct = ifaces.find((ifc) => sameSubnet(ifc.ip, dst, ifc.mask));
    if (direct) return { ifc: direct, nextHop: dst };

    const gateway = dev.pc ? dev.pc.gateway : dev.ios?.cfg.defaultGateway;
    if (!gateway) return null;
    const via = ifaces.find((ifc) => sameSubnet(ifc.ip, gateway, ifc.mask));
    return via ? { ifc: via, nextHop: gateway } : null;
  }

  const table = routingTable(t, dev);
  const route = lookup(table, dst);
  if (!route) return null;

  if (route.code === "C" || route.code === "L") {
    const ifc = ifaces.find((item) => item.name === route.iface);
    return ifc ? { ifc, nextHop: dst } : null;
  }

  if (route.iface && !route.nextHop) {
    const ifc = ifaces.find((item) => item.name === route.iface);
    return ifc ? { ifc, nextHop: dst } : null;
  }

  const connected = lookup(table.filter((entry) => entry.code === "C"), route.nextHop!);
  const ifc = ifaces.find((item) => item.name === connected?.iface);
  return ifc ? { ifc, nextHop: route.nextHop! } : null;
}

export function owns(t: Topology, dev: Device, ip: string) {
  return l3Ifaces(t, dev).some((ifc) => ifc.ip === ip);
}

export interface ForwardResult {
  ok: boolean;
  reason?: "noroute" | "firsthop" | "drop";
  hops: string[];
  arpMiss: boolean;
  srcIp?: string;
}

export function forward(t: Topology, dev: Device, dst: string, depth = 0): ForwardResult {
  if (owns(t, dev, dst)) return { ok: true, hops: [], arpMiss: false, srcIp: dst };
  if (depth > 15) return { ok: false, reason: "drop", hops: [], arpMiss: false };

  const eg = egress(t, dev, dst);
  if (!eg) return { ok: false, reason: depth === 0 ? "noroute" : "drop", hops: [], arpMiss: false };

  const owner = ownerOf(t, eg.nextHop);
  if (!owner || owner.dev.id === dev.id || !l2Reach(t, { dev, ifc: eg.ifc }, owner)) {
    return { ok: false, reason: depth === 0 ? "firsthop" : "drop", hops: [], arpMiss: false, srcIp: eg.ifc.ip };
  }

  const arpMiss = !dev.arp[eg.nextHop];
  dev.arp[eg.nextHop] = owner.ifc.mac;
  owner.dev.arp[eg.ifc.ip] = eg.ifc.mac;

  if (eg.nextHop === dst) return { ok: true, hops: [dst], arpMiss, srcIp: eg.ifc.ip };
  if (owner.dev.kind !== "router") {
    return { ok: false, reason: "drop", hops: [eg.nextHop], arpMiss, srcIp: eg.ifc.ip };
  }

  const rest = forward(t, owner.dev, dst, depth + 1);
  return {
    ok: rest.ok,
    reason: rest.ok ? undefined : "drop",
    hops: [eg.nextHop, ...rest.hops],
    arpMiss: arpMiss || rest.arpMiss,
    srcIp: eg.ifc.ip,
  };
}

export function ping(t: Topology, dev: Device, dst: string): ForwardResult {
  const out = forward(t, dev, dst);
  if (!out.ok || out.hops.length === 0) return out;

  const target = ownerOf(t, dst);
  if (!target || !out.srcIp) return { ...out, ok: false, reason: "drop" };

  const back = forward(t, target.dev, out.srcIp);
  return back.ok ? out : { ...out, ok: false, reason: "drop" };
}

/* ---------- Naming ---------- */

export function shortName(name: string) {
  return name
    .replace(/^GigabitEthernet/, "Gi")
    .replace(/^FastEthernet/, "Fa")
    .replace(/^Loopback/, "Lo")
    .replace(/^Vlan/, "Vl");
}

export function cdpName(name: string) {
  return name
    .replace(/^GigabitEthernet/, "Gig ")
    .replace(/^FastEthernet/, "Fas ");
}

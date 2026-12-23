import type { Device, Iface, LinkEnd, Topology } from "./types";
import { traceHop, traceResult, traceStart, traceStop } from "./trace";
import { routesPackets, trunkEncap } from "./catalog";
import { aclPermits, type Packet } from "./acl";
import { ownsGlobal, translateDestination, translateSource, type L4 } from "./nat";
import { admitMac } from "./portsec";
import { forwardingPorts, logicalPort, poUp, stpForwards } from "./l2proto";
import { ipToInt, maskToPrefix, networkOf, parseVlanList, sameSubnet } from "./util";
import { bgpRibRoutes } from "./bgp";
import { routeMapForPacket } from "./policy";

export type IfState = {
  status: "up" | "down" | "administratively down";
  protocol: "up" | "down";
};

const UP: IfState = { status: "up", protocol: "up" };
const DOWN: IfState = { status: "down", protocol: "down" };
const ADMIN_DOWN: IfState = { status: "administratively down", protocol: "down" };

export function findIface(dev: Device, name: string): Iface | undefined {
  const lower = name.toLowerCase();
  return dev.ios?.cfg.ifaces.find((ifc) => ifc.name.toLowerCase() === lower) ?? dev.wifiPorts?.find((ifc) => ifc.name.toLowerCase() === lower);
}

export function peerOf(t: Topology, deviceId: string, iface: string): LinkEnd | null {
  for (const link of t.links) {
    if (link.down) continue;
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
  return !!ifc && !ifc.shutdown && !ifc.errDisabled;
}

export function physUp(t: Topology, dev: Device, ifc: Iface) {
  if (ifc.shutdown || ifc.errDisabled) return false;
  const peer = peerOf(t, dev.id, ifc.name);
  return !!peer && endAdminUp(t, peer) && linkMode(t, dev, ifc) !== null;
}

/* ---------- speed and duplex ---------- */

type EndSettings = { max: number; speed: "auto" | "10" | "100" | "1000"; duplex: "auto" | "full" | "half" };

function endSettings(t: Topology, end: LinkEnd): EndSettings | null {
  const dev = t.devices[end.device];
  if (!dev) return null;
  if (dev.kind === "pc") return { max: 100, speed: "auto", duplex: "auto" };
  const ifc = findIface(dev, end.iface);
  if (!ifc || ifc.kind !== "ethernet") return null;
  return { max: ifc.name.startsWith("Gigabit") ? 1000 : 100, speed: ifc.speed, duplex: ifc.duplex };
}

/** A port negotiates (autonegotiation) only when neither speed nor duplex is hard-coded. */
const negotiates = (end: EndSettings) => end.speed === "auto" && end.duplex === "auto";

export interface LinkMode {
  speed: number;
  duplex: "full" | "half";
  /** Speed or duplex was settled by autonegotiation / parallel detection rather than configured. */
  autoSpeed: boolean;
  autoDuplex: boolean;
  /** The other end of the link ended up with a different duplex. */
  mismatch: boolean;
  peerDuplex: "full" | "half";
}

function resolveDuplex(own: EndSettings, other: EndSettings, speed: number): "full" | "half" {
  if (own.duplex !== "auto") return own.duplex;
  // Both ends negotiating: full duplex. Otherwise parallel detection senses the
  // speed but can't learn the duplex, so it falls back to half at 10/100 Mb/s.
  if (negotiates(own) && negotiates(other)) return "full";
  return speed >= 1000 ? "full" : "half";
}

/**
 * Speed and duplex of a cabled Ethernet port, or null when the link can't come
 * up (two hard-coded speeds that differ, or a speed the other end can't do).
 */
export function linkMode(t: Topology, dev: Device, ifc: Iface): LinkMode | null {
  if (ifc.kind !== "ethernet") return { speed: 1000, duplex: "full", autoSpeed: false, autoDuplex: false, mismatch: false, peerDuplex: "full" };
  const peer = peerOf(t, dev.id, ifc.name);
  const own = endSettings(t, { device: dev.id, iface: ifc.name });
  const other = peer ? endSettings(t, peer) : null;
  if (!own || !other) return { speed: own?.max ?? 100, duplex: "full", autoSpeed: true, autoDuplex: true, mismatch: false, peerDuplex: "full" };
  let speed: number;
  if (own.speed !== "auto" && other.speed !== "auto") {
    if (own.speed !== other.speed) return null;
    speed = Number(own.speed);
  } else if (own.speed !== "auto" || other.speed !== "auto") {
    speed = Number(own.speed !== "auto" ? own.speed : other.speed);
  } else {
    speed = Math.min(own.max, other.max);
  }
  if (speed > own.max || speed > other.max) return null;
  const duplex = resolveDuplex(own, other, speed);
  const peerDuplex = resolveDuplex(other, own, speed);
  return { speed, duplex, autoSpeed: own.speed === "auto", autoDuplex: own.duplex === "auto", mismatch: duplex !== peerDuplex, peerDuplex };
}

export function vlanExists(dev: Device, vlan: number) {
  return !!dev.ios?.cfg.vlans.some((item) => item.id === vlan);
}

export function allowedVlans(list: string): number[] | "all" {
  if (list === "all") return "all";
  return parseVlanList(list) ?? [];
}

export function trunkAllows(ifc: Iface, vlan: number) {
  // ISL at one end and 802.1Q at the other: the trunk comes up but no VLAN gets through.
  if (ifc.switchport?.encapMismatch) return false;
  const allowed = allowedVlans(ifc.switchport?.allowed ?? "all");
  return allowed === "all" || allowed.includes(vlan);
}

export function isTrunk(ifc: Iface) {
  return ifc.switchport?.mode === "trunk" || !!ifc.switchport?.dtpTrunk;
}

/**
 * Dynamic Trunking Protocol: a dynamic port becomes a trunk when the other
 * side is trunk/desirable, or when it is desirable and the other side is
 * trunk/desirable/auto. Nonegotiate ports send no DTP frames.
 */
export function recomputeDtp(t: Topology) {
  for (const dev of Object.values(t.devices)) {
    for (const port of dev.ios?.cfg.ifaces ?? []) {
      const sp = port.switchport;
      if (!sp) continue;
      sp.dtpTrunk = false;
      if (!sp.mode.startsWith("dynamic") || port.shutdown) continue;

      const peer = peerOf(t, dev.id, port.name);
      const peerDev = peer ? t.devices[peer.device] : undefined;
      const remote = peerDev?.ios ? findIface(peerDev, peer!.iface) : undefined;
      const rsp = remote?.switchport;
      if (!rsp || remote!.shutdown || rsp.nonegotiate) continue;

      const desirable = sp.mode === "dynamic desirable";
      sp.dtpTrunk =
        rsp.mode === "trunk" ||
        rsp.mode === "dynamic desirable" ||
        (desirable && rsp.mode === "dynamic auto");
    }
  }
  recomputeEncapsulation(t);
}

/**
 * Trunk encapsulation for each switch port, from both ends of its link: a port set to negotiate
 * takes whatever the other end insists on (ISL when both negotiate, as DTP prefers it); a router
 * subinterface only speaks 802.1Q. Two ends set to different encapsulations are a mismatch.
 */
function recomputeEncapsulation(t: Topology) {
  for (const dev of Object.values(t.devices)) {
    for (const port of dev.ios?.cfg.ifaces ?? []) {
      const sp = port.switchport;
      if (!sp || port.kind !== "ethernet") continue;
      const own = trunkEncap(dev, sp);
      const peer = peerOf(t, dev.id, port.name);
      const peerDev = peer ? t.devices[peer.device] : undefined;
      const remote = peerDev?.ios ? findIface(peerDev, peer!.iface) : undefined;
      const other = remote?.switchport ? trunkEncap(peerDev!, remote.switchport) : remote ? "dot1q" : null;
      sp.encapMismatch = false;
      if (other === null) sp.encapOper = own === "isl" ? "isl" : "dot1q";
      else if (own === "negotiate") sp.encapOper = other === "negotiate" ? "isl" : other;
      else {
        sp.encapOper = own;
        sp.encapMismatch = other !== "negotiate" && other !== own;
      }
    }
    // A port-channel uses its member ports' encapsulation.
    for (const po of dev.ios?.cfg.ifaces ?? []) {
      if (po.kind !== "portchannel" || !po.switchport) continue;
      const group = Number(po.name.replace("Port-channel", ""));
      const ports = dev.ios!.cfg.ifaces.filter((item) => item.channel?.group === group && item.switchport);
      po.switchport.encapOper = ports[0]?.switchport!.encapOper ?? (trunkEncap(dev, po.switchport) === "isl" ? "isl" : "dot1q");
      po.switchport.encapMismatch = ports.some((item) => item.switchport!.encapMismatch);
    }
  }
}

export function portVlan(ifc: Iface) {
  const sp = ifc.switchport;
  if (!sp) return null;
  return isTrunk(ifc) ? sp.nativeVlan : sp.accessVlan;
}

export function portInVlan(ifc: Iface, vlan: number) {
  const sp = ifc.switchport;
  if (!sp) return false;
  if (isTrunk(ifc)) return trunkAllows(ifc, vlan);
  return sp.accessVlan === vlan;
}

export function ifState(t: Topology, dev: Device, ifc: Iface): IfState {
  if (ifc.kind === "subif") {
    const parent = findIface(dev, ifc.parent!);
    if (!parent || parent.shutdown || ifc.shutdown) return ADMIN_DOWN;
    return physUp(t, dev, parent) ? UP : DOWN;
  }
  if (ifc.shutdown) return ADMIN_DOWN;
  if (ifc.kind === "loopback") return UP;
  if (ifc.kind === "portchannel") return poUp(dev, ifc) ? UP : DOWN;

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
  /** HSRP virtual address owned by the active router. */
  virtual?: boolean;
}

export function l3Ifaces(t: Topology, dev: Device): L3If[] {
  if (dev.pc) {
    return dev.pc.ip
      ? [{ name: dev.pc.ifaceName, ip: dev.pc.ip, mask: dev.pc.mask, mac: dev.pc.mac }]
      : [];
  }

  const out: L3If[] = [];
  for (const ifc of dev.ios!.cfg.ifaces) {
    if (!ifc.ip || !ifc.mask || ifState(t, dev, ifc).protocol !== "up") continue;
    out.push({ name: ifc.name, ip: ifc.ip, mask: ifc.mask, mac: ifc.mac });
    for (const group of ifc.hsrp ?? []) {
      if (group.state === "Active" && group.ip) {
        out.push({ name: ifc.name, ip: group.ip, mask: ifc.mask, mac: hsrpMac(group.group, ifc.hsrpVersion), virtual: true });
      }
    }
  }
  return out;
}

export function hsrpMac(group: number, version: 1 | 2 = 1) {
  if (version === 2) return `0000.0c9f.f${group.toString(16).padStart(3, "0")}`;
  return `0000.0c07.ac${group.toString(16).padStart(2, "0")}`;
}

export function ownerOf(t: Topology, ip: string) {
  for (const dev of Object.values(t.devices)) {
    const ifc = l3Ifaces(t, dev).find((item) => item.ip === ip);
    if (ifc) return { dev, ifc };
  }
  return null;
}

/* ---------- Layer 2 ---------- */

type Entry =
  | { kind: "switch"; sw: Device; vlan: number; port?: Iface }
  | { kind: "direct"; peer: LinkEnd };

/** VLAN an untagged frame belongs to when it arrives on a switchport. */
function untaggedVlan(port: Iface) {
  const sp = port.switchport!;
  return isTrunk(port) ? sp.nativeVlan : sp.accessVlan;
}

/** Where a frame sent out of (dev, iface) enters the switching fabric. */
function entry(t: Topology, dev: Device, ifaceName: string, mac?: string): Entry | null {
  const own = dev.ios ? findIface(dev, ifaceName) : undefined;

  if (own?.kind === "subif") {
    const parent = findIface(dev, own.parent!);
    if (!parent || !physUp(t, dev, parent) || own.dot1q === undefined) return null;
    const peer = peerOf(t, dev.id, parent.name);
    const peerDev = peer ? t.devices[peer.device] : undefined;
    const port = peerDev?.ios ? findIface(peerDev, peer!.iface) : undefined;
    if (!peerDev || !port?.switchport || !physUp(t, peerDev, port)) return null;
    if (own.dot1qNative) {
      const vlan = untaggedVlan(port);
      return vlanExists(peerDev, vlan) ? { kind: "switch", sw: peerDev, vlan, port } : null;
    }
    if (!isTrunk(port) || !trunkAllows(port, own.dot1q) || !vlanExists(peerDev, own.dot1q)) return null;
    return { kind: "switch", sw: peerDev, vlan: own.dot1q, port };
  }
  if (own?.kind === "svi") {
    const vlan = Number(own.name.slice(4));
    return vlanExists(dev, vlan) ? { kind: "switch", sw: dev, vlan } : null;
  }
  if (dev.ios && (!own || !physUp(t, dev, own))) return null;

  const peer = peerOf(t, dev.id, ifaceName);
  if (!peer) return null;
  const peerDev = t.devices[peer.device];
  const port = peerDev.ios ? findIface(peerDev, peer.iface) : undefined;

  if (peerDev.kind === "switch" && port?.switchport) {
    if (!physUp(t, peerDev, port)) return null;
    const vlan = untaggedVlan(port);
    if (!vlanExists(peerDev, vlan) || (isTrunk(port) && !trunkAllows(port, vlan))) return null;
    if (mac && !admitMac(peerDev, port, mac, vlan)) return null;
    return { kind: "switch", sw: peerDev, vlan, port };
  }

  return { kind: "direct", peer };
}

/**
 * Flood a frame through the VLAN starting at (sw, vlan) and return every
 * Layer 3 endpoint it reaches. Source MACs are learned along the way.
 */
function flood(t: Topology, start: Extract<Entry, { kind: "switch" }>, mac: string) {
  const endpoints = new Set<string>();
  const seen = new Set<string>();
  const queue: { sw: Device; vlan: number; ingress?: Iface }[] = [{ sw: start.sw, vlan: start.vlan, ingress: start.port }];

  while (queue.length) {
    const { sw, vlan, ingress } = queue.shift()!;
    const key = `${sw.id}|${vlan}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (ingress) learnMac(sw, vlan, mac, ingress);

    const sviName = `Vlan${vlan}`;
    if (findIface(sw, sviName)) endpoints.add(`${sw.id}|${sviName}`);

    const ingressLogical = ingress ? logicalPort(sw, ingress) : undefined;
    for (const { logical, phys: port } of forwardingPorts(sw)) {
      if (logical === ingressLogical || port === ingress) continue;
      if (!portInVlan(port, vlan) || !physUp(t, sw, port) || !stpForwards(sw, port, vlan)) continue;
      const tagged = isTrunk(port) && port.switchport!.nativeVlan !== vlan;

      const peer = peerOf(t, sw.id, port.name);
      if (!peer) continue;
      const peerDev = t.devices[peer.device];
      const peerPort = peerDev.ios ? findIface(peerDev, peer.iface) : undefined;

      if (peerDev.kind === "switch" && peerPort?.switchport) {
        if (!physUp(t, peerDev, peerPort)) continue;
        let nextVlan: number;
        if (tagged) {
          if (!isTrunk(peerPort) || !trunkAllows(peerPort, vlan)) continue;
          nextVlan = vlan;
        } else {
          nextVlan = untaggedVlan(peerPort);
        }
        if (!stpForwards(peerDev, peerPort, nextVlan)) continue;
        if (vlanExists(peerDev, nextVlan)) queue.push({ sw: peerDev, vlan: nextVlan, ingress: peerPort });
      } else {
        const subs = peerDev.ios?.cfg.ifaces.filter((ifc) => ifc.kind === "subif" && ifc.parent === peer.iface) ?? [];
        if (!tagged) {
          endpoints.add(`${peer.device}|${peer.iface}`);
          for (const sub of subs.filter((item) => item.dot1qNative)) endpoints.add(`${peer.device}|${sub.name}`);
        } else {
          for (const sub of subs.filter((item) => item.dot1q === vlan && !item.dot1qNative)) {
            endpoints.add(`${peer.device}|${sub.name}`);
          }
        }
      }
    }
  }

  return endpoints;
}

function learnMac(sw: Device, vlan: number, mac: string, port: Iface) {
  const short = shortName(logicalPort(sw, port).name);
  sw.macTable = sw.macTable.filter((item) => !(item.mac === mac && item.vlan === vlan));
  sw.macTable.push({ vlan, mac, port: short });
}

export function l2Reach(
  t: Topology,
  a: { dev: Device; ifc: L3If },
  b: { dev: Device; ifc: L3If }
) {
  const left = entry(t, a.dev, a.ifc.name, a.ifc.mac);
  const right = entry(t, b.dev, b.ifc.name, b.ifc.mac);
  if (!left || !right) return false;

  if (left.kind === "direct" || right.kind === "direct") {
    return left.kind === "direct" && left.peer.device === b.dev.id && left.peer.iface === b.ifc.name;
  }

  const reached = flood(t, left, a.ifc.mac);
  if (!reached.has(`${b.dev.id}|${b.ifc.name}`)) return false;
  flood(t, right, b.ifc.mac);
  return true;
}

/* ---------- Layer 3 ---------- */

export interface RouteEntry {
  code: "C" | "L" | "S" | "S*" | "O" | "O IA" | "O*E2" | "B";
  metric?: number;
  network: string;
  prefix: number;
  iface?: string;
  nextHop?: string;
  distance: number;
}

export function routingTable(t: Topology, dev: Device, options: { noBgp?: boolean } = {}): RouteEntry[] {
  const entries: RouteEntry[] = [];
  const ifaces = l3Ifaces(t, dev);

  for (const ifc of ifaces) {
    if (ifc.virtual) continue;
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

  // A default route learned with "ip address dhcp" (administrative distance 254).
  for (const ifc of dev.ios?.cfg.ifaces ?? []) {
    if (!ifc.dhcpClient || !ifc.dhcpGateway || !ifaces.some((item) => item.name === ifc.name)) continue;
    if (entries.some((entry) => entry.prefix === 0 && entry.distance <= 254)) continue;
    entries.push({ code: "S*", network: "0.0.0.0", prefix: 0, nextHop: ifc.dhcpGateway, distance: 254 });
  }

  // OSPF routes (AD 110) lose to connected and ordinary static routes, but beat a floating static route
  // (one given an administrative distance above 110), which only takes over when OSPF loses the route.
  for (const route of dev.ospfRoutes ?? []) {
    const existing = entries.find((entry) => entry.network === route.network && entry.prefix === route.prefix);
    if (existing && existing.distance <= 110) continue;
    // A summary's discard route points at Null0 (packets for missing parts are dropped).
    if (route.iface === "Null0") {
      if (existing) entries.splice(entries.indexOf(existing), 1);
      entries.push({ code: route.code as RouteEntry["code"], network: route.network, prefix: route.prefix, iface: "Null0", distance: 110, metric: route.metric });
      continue;
    }
    if (!ifaces.some((ifc) => ifc.name === route.iface && sameSubnet(ifc.ip, route.nextHop, ifc.mask))) continue;
    if (existing) entries.splice(entries.indexOf(existing), 1);
    entries.push({ code: route.code as RouteEntry["code"], network: route.network, prefix: route.prefix, iface: route.iface, nextHop: route.nextHop, distance: 110, metric: route.metric });
  }

  // BGP routes: eBGP (AD 20) beats OSPF and iBGP (AD 200) loses to it.
  if (!options.noBgp) {
    for (const route of bgpRibRoutes(dev)) {
      const existing = entries.find((entry) => entry.network === route.network && entry.prefix === route.prefix);
      if (existing && existing.distance <= route.distance) continue;
      if (existing) entries.splice(entries.indexOf(existing), 1);
      entries.push({ code: "B", network: route.network, prefix: route.prefix, nextHop: route.nextHop, distance: route.distance, metric: route.metric });
    }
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

  if (!routesPackets(dev)) {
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

  return resolveNextHop(table, ifaces, route.nextHop!);
}

/** The interface for a next hop: directly connected, or (BGP) through another route. */
function resolveNextHop(table: RouteEntry[], ifaces: L3If[], nextHop: string, depth = 0): Egress | null {
  const connected = lookup(table.filter((entry) => entry.code === "C"), nextHop);
  const ifc = ifaces.find((item) => item.name === connected?.iface);
  if (ifc) return { ifc, nextHop };
  if (depth > 3) return null;
  const via = lookup(table.filter((entry) => entry.code !== "B" && entry.code !== "C" && entry.code !== "L"), nextHop);
  if (!via?.nextHop) return null;
  const out = resolveNextHop(table, ifaces, via.nextHop, depth + 1);
  return out;
}

/** "ip policy route-map": a matching permit entry with a usable "set ip next-hop" picks the exit. */
function policyEgress(t: Topology, dev: Device, name: string, packet: { src: string; dst: string; proto: "icmp" }): Egress | null {
  const entry = routeMapForPacket(dev.ios!.cfg, name, packet);
  if (!entry?.setNextHop?.length) return null;
  for (const nextHop of entry.setNextHop) {
    const ifc = l3Ifaces(t, dev).find((item) => !item.virtual && sameSubnet(item.ip, nextHop, item.mask) && item.ip !== nextHop);
    if (!ifc || !ownerOf(t, nextHop)) continue;
    dev.pbrHits ??= {};
    const key = `${name} ${entry.seq}`;
    // A ping or trace sends several probes: count them like the router would.
    dev.pbrHits[key] = (dev.pbrHits[key] ?? 0) + 4;
    return { ifc, nextHop };
  }
  return null;
}

export function owns(t: Topology, dev: Device, ip: string) {
  return l3Ifaces(t, dev).some((ifc) => ifc.ip === ip);
}

export interface ForwardResult {
  ok: boolean;
  reason?: "noroute" | "firsthop" | "drop" | "acl";
  /** Address of the router that rejected the packet with an ACL. */
  blockedBy?: string;
  /** Source address as seen by the destination (after NAT). */
  finalSrc?: string;
  delivered?: { dev: Device; ip: string };
  /** TCP/UDP: the ports as they arrived at the destination (after any port forwarding). */
  l4?: L4;
  hops: string[];
  arpMiss: boolean;
  srcIp?: string;
}

/** What a packet carries: an ICMP echo or echo-reply (pings), or TCP/UDP ports. */
export type Flow = "echo" | "echo-reply" | L4;

export function forward(
  t: Topology,
  dev: Device,
  target: string,
  depth = 0,
  origin?: string,
  ingressName?: string,
  /** A ping's request travels as an ICMP echo, its answer as an echo-reply (ACLs can tell them apart); TCP/UDP carry ports. */
  flow: Flow = "echo"
): ForwardResult {
  traceHop(dev.id);
  let dst = target;
  const l4 = typeof flow === "string" ? undefined : { ...flow };
  const ingressIf = dev.ios && ingressName ? findIface(dev, ingressName) : undefined;

  // NAT outside -> inside: static mappings (and port forwarding) and replies to existing flows.
  if (depth > 0 && ingressIf?.nat === "outside" && origin) {
    const local = translateDestination(dev, dst, origin, l4);
    if (local) {
      dst = local.ip;
      if (l4 && local.dport !== undefined) l4.dport = local.dport;
    }
  }

  if (owns(t, dev, dst)) return { ok: true, hops: [], arpMiss: false, srcIp: dst, finalSrc: origin, delivered: { dev, ip: dst }, l4 };
  if (depth > 15) return { ok: false, reason: "drop", hops: [], arpMiss: false };

  // Policy-based routing on the interface the packet arrived on overrides the routing table.
  const eg = (depth > 0 && ingressIf?.policy && origin ? policyEgress(t, dev, ingressIf.policy, { src: origin, dst, proto: "icmp" }) : null) ?? egress(t, dev, dst);
  if (!eg) return { ok: false, reason: depth === 0 ? "noroute" : "drop", hops: [], arpMiss: false };

  let src = origin ?? eg.ifc.ip;

  // NAT inside -> outside.
  if (depth > 0 && ingressIf?.nat === "inside" && findIface(dev, eg.ifc.name)?.nat === "outside") {
    const global = translateSource(dev, src, dst, eg.ifc.ip, l4);
    if (global) {
      src = global.ip;
      if (l4 && global.sport !== undefined) l4.sport = global.sport;
    }
  }

  let owner = ownerOf(t, eg.nextHop);
  let viaNat = false;
  if (!owner) {
    // A router answers ARP for its static NAT / pool global addresses on the outside interface.
    const natDev = Object.values(t.devices).find((item) => item.id !== dev.id && ownsGlobal(item, eg.nextHop));
    const ifc = natDev ? l3Ifaces(t, natDev).find((item) => sameSubnet(item.ip, eg.nextHop, item.mask)) : undefined;
    if (natDev && ifc) {
      owner = { dev: natDev, ifc };
      viaNat = true;
    }
  }

  if (!owner || owner.dev.id === dev.id || arpDenied(t, dev, eg.ifc) || arpDenied(t, owner.dev, owner.ifc) || !l2Reach(t, { dev, ifc: eg.ifc }, owner)) {
    return { ok: false, reason: depth === 0 ? "firsthop" : "drop", hops: [], arpMiss: false, srcIp: eg.ifc.ip };
  }

  const packet: Packet = l4 ? { src, dst, proto: l4.proto, port: l4.dport, sport: l4.sport, reply: l4.reply } : { src, dst, proto: "icmp", icmp: flow as "echo" | "echo-reply" };

  // Outbound ACLs filter only transit traffic, never packets the router itself originates.
  if (depth > 0 && dev.ios && !aclPermits(dev.ios.cfg, findIface(dev, eg.ifc.name)?.aclOut, packet)) {
    return { ok: false, reason: "acl", blockedBy: eg.ifc.ip, hops: [], arpMiss: false, srcIp: eg.ifc.ip };
  }

  // The frame reaches the next device (the live diagram follows it there).
  traceHop(owner.dev.id);
  const arpMiss = !dev.arp[eg.nextHop];
  dev.arp[eg.nextHop] = owner.ifc.mac;
  owner.dev.arp[eg.ifc.ip] = eg.ifc.mac;

  const ingress = owner.dev.ios ? findIface(owner.dev, owner.ifc.name) : undefined;
  if (owner.dev.ios && !aclPermits(owner.dev.ios.cfg, ingress?.aclIn, packet)) {
    return { ok: false, reason: "acl", blockedBy: owner.ifc.ip, hops: [], arpMiss, srcIp: eg.ifc.ip };
  }

  const natReturn = ingress?.nat === "outside" && translateDestination(owner.dev, dst, src, l4) !== null;
  if (!viaNat && !natReturn && (eg.nextHop === dst || owns(t, owner.dev, dst))) {
    return { ok: true, hops: [dst], arpMiss, srcIp: eg.ifc.ip, finalSrc: src, delivered: { dev: owner.dev, ip: dst }, l4 };
  }
  if (!routesPackets(owner.dev)) {
    return { ok: false, reason: "drop", hops: [eg.nextHop], arpMiss, srcIp: eg.ifc.ip };
  }

  const rest = forward(t, owner.dev, dst, depth + 1, src, owner.ifc.name, l4 ?? flow);
  return {
    ok: rest.ok,
    reason: rest.ok ? undefined : rest.reason === "acl" ? "acl" : "drop",
    blockedBy: rest.blockedBy,
    hops: [eg.nextHop, ...rest.hops.filter((hop, index) => index > 0 || hop !== eg.nextHop)],
    arpMiss: arpMiss || rest.arpMiss,
    srcIp: eg.ifc.ip,
    finalSrc: rest.finalSrc,
    delivered: rest.delivered,
    l4: rest.l4,
  };
}

export function ping(t: Topology, dev: Device, dst: string, source?: string): ForwardResult {
  // The lab's diagram follows the echo request (only while a student's command is being watched).
  traceStart();
  // An extended ping can send from another of the router's own addresses (ping ... source).
  const out = forward(t, dev, dst, 0, source);
  const hops = traceStop();
  if (!out.ok || out.hops.length === 0) {
    traceResult(hops, false, out.blockedBy);
    return out;
  }
  if (!out.delivered || !out.finalSrc) {
    traceResult(hops, false);
    return { ...out, ok: false, reason: "drop" };
  }

  // The reply leaves the host that actually received the echo (after any NAT).
  const back = forward(t, out.delivered.dev, out.finalSrc, 0, out.delivered.ip, undefined, "echo-reply");
  traceResult(hops, back.ok, back.ok ? undefined : back.blockedBy);
  if (back.ok) return out;
  return { ...out, ok: false, reason: back.reason === "acl" ? "acl" : "drop", blockedBy: back.blockedBy };
}

export interface ConnectResult {
  ok: boolean;
  /** timeout: nothing came back (no route or an ACL); refused: the host answered but nothing listens there. */
  reason?: "timeout" | "refused" | "acl";
  blockedBy?: string;
  /** The device and address that accepted the connection. */
  target?: { dev: Device; ip: string };
}

/** What a device answers on: a router's VTY lines, a server's configured services. */
export function listensOn(dev: Device, proto: "tcp" | "udp", port: number) {
  // An FTP server opens a high port for each passive-mode data connection.
  if (dev.pc) return !!dev.pc.services?.includes(port) || (proto === "tcp" && port >= 50000 && !!dev.pc.services?.includes(21));
  if (!dev.ios) return false;
  if (proto === "udp") return port === 53 && !!dev.ios.cfg.dnsServer;
  const allowed = dev.ios.cfg.vty.transportInput ?? "all";
  if (port === 22) return !!dev.ios.cfg.rsaBits && /ssh|all/.test(allowed);
  if (port === 23) return /telnet|all/.test(allowed);
  return false;
}

/**
 * Open a TCP connection (or send a UDP request) to dst:port and wait for the answer, through
 * every ACL, NAT rule and route on the way there and back.
 */
export function connect(t: Topology, dev: Device, dst: string, proto: "tcp" | "udp", port: number): ConnectResult {
  traceStart();
  const sport = 49152 + Math.floor(Math.random() * 16000);
  const out = forward(t, dev, dst, 0, undefined, undefined, { proto, sport, dport: port });
  const hops = traceStop();
  if (!out.ok || !out.delivered || !out.finalSrc) {
    traceResult(hops, false, out.blockedBy);
    return { ok: false, reason: out.reason === "acl" ? "acl" : "timeout", blockedBy: out.blockedBy };
  }
  const arrived = out.l4 ?? { proto, sport, dport: port };
  const target = out.delivered;
  // A closed TCP port answers with a reset; a closed UDP port with ICMP unreachable.
  let open = listensOn(target.dev, proto, arrived.dport);
  // access-class on the VTY lines: sources it doesn't permit are refused.
  const accessClass = target.dev.ios?.cfg.vty.accessClass;
  if (open && accessClass && (arrived.dport === 22 || arrived.dport === 23)) {
    open = aclPermits(target.dev.ios!.cfg, accessClass, { src: out.finalSrc, dst: target.ip, proto: "tcp", port: arrived.dport });
  }
  const back = forward(t, target.dev, out.finalSrc, 0, target.ip, undefined, { proto, sport: arrived.dport, dport: arrived.sport, reply: true });
  traceResult(hops, back.ok, back.ok ? undefined : back.blockedBy);
  if (!back.ok) return { ok: false, reason: back.reason === "acl" ? "acl" : "timeout", blockedBy: back.blockedBy };
  return open ? { ok: true, target } : { ok: false, reason: "refused", target };
}

/* ---------- Naming ---------- */

export function shortName(name: string) {
  return name
    .replace(/^GigabitEthernet/, "Gi")
    .replace(/^FastEthernet/, "Fa")
    .replace(/^Loopback/, "Lo")
    .replace(/^Port-channel/, "Po")
    .replace(/^Vlan/, "Vl");
}

export function cdpName(name: string) {
  return name
    .replace(/^GigabitEthernet/, "Gig ")
    .replace(/^FastEthernet/, "Fas ");
}

/* ---------- DHCP ---------- */

export interface Lease {
  ip: string;
  mask: string;
  gateway: string;
  dns: string;
  server: string;
  /** DHCP option 43 (wireless controller addresses), for lightweight APs. */
  option43?: string[];
}

function allocate(t: Topology, server: Device, pool: NonNullable<Device["ios"]>["cfg"]["dhcpPools"][number], mac: string): Lease | null {
  const bindings = (server.dhcpBindings ??= []);
  const lease = (ip: string): Lease => ({
    ip,
    mask: pool.mask!,
    gateway: pool.gateway ?? "",
    dns: pool.dns ?? "",
    server: l3Ifaces(t, server)[0]?.ip ?? "",
    ...(pool.option43?.length ? { option43: [...pool.option43] } : {}),
  });

  const existing = bindings.find((item) => item.mac === mac && item.pool === pool.name);
  if (existing) return lease(existing.ip);

  const base = ipToInt(pool.network!);
  const size = 2 ** (32 - (maskToPrefix(pool.mask!) ?? 32));
  const excluded = server.ios!.cfg.dhcpExcluded;
  for (let offset = 1; offset < size - 1; offset++) {
    const value = (base + offset) >>> 0;
    const ip = [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join(".");
    if (excluded.some(([low, high]) => value >= ipToInt(low) && value <= ipToInt(high))) continue;
    if (bindings.some((item) => item.ip === ip) || ownerOf(t, ip) || ip === pool.gateway) continue;
    bindings.push({ ip, mac, pool: pool.name });
    return lease(ip);
  }
  return null;
}

function poolFor(server: Device, ip: string) {
  return server.ios?.cfg.dhcpPools.find(
    (pool) => pool.network && pool.mask && networkOf(ip, pool.mask) === pool.network
  );
}

/** DHCP DISCOVER from a PC: local server on the segment, or a relay (ip helper-address). */
export function dhcpLease(t: Topology, pc: Device): Lease | null {
  return leaseFor(t, pc, pc.pc!.ifaceName, pc.pc!.mac);
}

/** The switch port a device's interface is cabled to (subinterfaces use their parent). */
export function attachedPort(t: Topology, dev: Device, ifaceName: string) {
  const own = dev.ios ? findIface(dev, ifaceName) : undefined;
  const physical = own?.kind === "subif" ? own.parent! : ifaceName;
  const end = peerOf(t, dev.id, physical);
  const sw = end ? t.devices[end.device] : undefined;
  const port = sw?.kind === "switch" && sw.ios ? findIface(sw, end!.iface) : undefined;
  return sw && port?.switchport ? { sw, port, vlan: untaggedVlan(port) } : null;
}

/** DHCP snooping drops server messages (offers) that arrive on an untrusted port. */
function snoopingDrops(t: Topology, server: Device, ifaceName: string) {
  const at = attachedPort(t, server, ifaceName);
  const snoop = at?.sw.ios!.cfg.snooping;
  return !!at && !!snoop?.enabled && snoop.vlans.includes(at.vlan) && !at.port.switchport!.snoopTrust;
}

/**
 * Dynamic ARP inspection: on an untrusted port in an inspected VLAN, ARP from
 * an address with no DHCP snooping binding is dropped. A PC has a binding
 * when it got its current address from DHCP.
 */
export function arpDenied(t: Topology, dev: Device, ifc: L3If) {
  const at = attachedPort(t, dev, ifc.name);
  const snoop = at?.sw.ios!.cfg.snooping;
  if (!at || !snoop?.dai.includes(at.vlan) || at.port.switchport!.daiTrust) return false;
  const bound = !!dev.pc?.dhcp && dev.pc.ip === ifc.ip && !!snoop.enabled && snoop.vlans.includes(at.vlan);
  if (bound) return false;
  at.sw.proto ??= {};
  const key = `dai:${at.port.name}`;
  if (!at.sw.proto[key]) {
    at.sw.proto[key] = "1";
    at.sw.screen?.push(
      `%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (Req) on ${shortName(at.port.name)}, vlan ${at.vlan}.([${ifc.mac}/${ifc.ip}/0000.0000.0000/0.0.0.0/00:00:00 UTC Mon Mar 1 1993])`
    );
  }
  return true;
}

/** A DHCP DISCOVER sent out of (dev, ifaceName): from a PC, or a router interface with ip address dhcp. */
export function leaseFor(t: Topology, client: Device, ifaceName: string, mac: string): Lease | null {
  const start = entry(t, client, ifaceName, mac);
  if (!start) return null;
  const endpoints = start.kind === "direct" ? new Set([`${start.peer.device}|${start.peer.iface}`]) : flood(t, start, mac);
  // A snooping switch inserts option 82 by default. An IOS DHCP server on the
  // same LAN (not a relay) drops requests with option 82 and an empty giaddr.
  const at = attachedPort(t, client, ifaceName);
  const snoop = at?.sw.ios!.cfg.snooping;
  const option82 = !!at && !!snoop?.enabled && snoop.vlans.includes(at.vlan) && snoop.option82;

  for (const key of endpoints) {
    const [devId, endpointName] = key.split("|");
    const dev = t.devices[devId];
    if (dev === client) continue;
    const ifc = dev.ios ? findIface(dev, endpointName) : undefined;
    if (!ifc?.ip || ifState(t, dev, ifc).protocol !== "up") continue;
    if (snoopingDrops(t, dev, endpointName)) continue;

    const local = poolFor(dev, ifc.ip);
    if (local && option82) continue;
    if (local) return allocate(t, dev, local, mac);

    for (const helper of ifc.helpers ?? []) {
      const server = ownerOf(t, helper);
      if (!server || !forward(t, dev, helper).ok || !forward(t, server.dev, ifc.ip).ok) continue;
      const pool = poolFor(server.dev, ifc.ip);
      if (pool) return allocate(t, server.dev, pool, mac);
    }
  }
  return null;
}

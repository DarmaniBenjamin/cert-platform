import type { Device, IosConfig } from "./types";
import { aclPermits } from "./acl";
import { intToIp, ipToInt } from "./util";

export interface NatStatic {
  local: string;
  /** The global address; with `iface`, the interface's own address is used instead. */
  global: string;
  /** Static PAT (port forwarding): only this protocol and port are translated. */
  proto?: "tcp" | "udp";
  localPort?: number;
  globalPort?: number;
  iface?: string;
}

/** A TCP or UDP packet's ports (absent for ICMP). */
export type L4 = { proto: "tcp" | "udp"; sport: number; dport: number; reply?: boolean };

export interface NatDynamic {
  acl: string;
  iface?: string;
  pool?: string;
  overload: boolean;
}

export interface NatPool {
  name: string;
  start: string;
  end: string;
  mask: string;
}

export interface NatConfig {
  statics: NatStatic[];
  dynamics: NatDynamic[];
  pools: NatPool[];
}

export interface NatEntry {
  proto: "icmp" | "tcp" | "udp" | "---";
  insideGlobal: string;
  insideLocal: string;
  outside?: string;
  id?: number;
}

export function natConfig(cfg: IosConfig): NatConfig {
  cfg.nat ??= { statics: [], dynamics: [], pools: [] };
  return cfg.nat;
}

function table(dev: Device) {
  return (dev.natTable ??= []);
}

function poolAddresses(pool: NatPool) {
  const out: string[] = [];
  for (let value = ipToInt(pool.start); value <= ipToInt(pool.end) && out.length < 256; value++) out.push(intToIp(value >>> 0));
  return out;
}

function staticGlobal(dev: Device, item: NatStatic) {
  if (!item.iface) return item.global;
  return dev.ios!.cfg.ifaces.find((ifc) => ifc.name === item.iface)?.ip ?? "";
}

/**
 * Inside -> outside: the source address (and, for static PAT, source port) the packet leaves
 * with, or null if no NAT rule applies.
 */
export function translateSource(dev: Device, src: string, dst: string, egressIp: string, l4?: L4): { ip: string; sport?: number } | null {
  const cfg = dev.ios!.cfg;
  const nat = natConfig(cfg);
  const entries = table(dev);

  // Static PAT: the server's replies from its forwarded port.
  const forwarded = l4 && nat.statics.find((item) => item.proto === l4.proto && item.local === src && item.localPort === l4.sport);
  if (forwarded) return { ip: staticGlobal(dev, forwarded), sport: forwarded.globalPort };
  const fixed = nat.statics.find((item) => !item.proto && item.local === src);
  if (fixed) return { ip: fixed.global };

  const proto = l4?.proto ?? "icmp";
  const existing = entries.find((entry) => entry.insideLocal === src && entry.outside === dst && entry.proto === proto);
  if (existing) return { ip: existing.insideGlobal };

  for (const rule of nat.dynamics) {
    if (!aclPermits(cfg, rule.acl, { src, dst, proto: "icmp" }, false)) continue;

    let global: string | undefined;
    if (rule.iface) {
      global = egressIp;
    } else if (rule.pool) {
      const pool = nat.pools.find((item) => item.name === rule.pool);
      if (!pool) continue;
      const bound = entries.find((entry) => entry.insideLocal === src);
      const used = new Set(entries.filter((entry) => entry.insideLocal !== src).map((entry) => entry.insideGlobal));
      global = bound?.insideGlobal ?? (rule.overload ? poolAddresses(pool)[0] : poolAddresses(pool).find((ip) => !used.has(ip)));
    }
    if (!global) return null;

    dev.natId = (dev.natId ?? 0) + 1;
    entries.push({ proto, insideGlobal: global, insideLocal: src, outside: dst, id: dev.natId });
    return { ip: global };
  }
  return null;
}

/**
 * Outside -> inside: map a global destination (and, for static PAT, port) back to the inside
 * host, for statics or existing flows.
 */
export function translateDestination(dev: Device, dst: string, src: string, l4?: L4): { ip: string; dport?: number } | null {
  const nat = natConfig(dev.ios!.cfg);
  const forwarded = l4 && nat.statics.find((item) => item.proto === l4.proto && staticGlobal(dev, item) === dst && item.globalPort === l4.dport);
  if (forwarded) return { ip: forwarded.local, dport: forwarded.localPort };
  const fixed = nat.statics.find((item) => !item.proto && item.global === dst);
  if (fixed) return { ip: fixed.local };
  const flow = table(dev).find((entry) => entry.insideGlobal === dst && entry.outside === src);
  return flow ? { ip: flow.insideLocal } : null;
}

/** True when this router answers for a global address (static NAT or a pool address) that is not on any interface. */
export function ownsGlobal(dev: Device, ip: string) {
  if (!dev.ios || !dev.ios.cfg.nat) return false;
  const nat = dev.ios.cfg.nat;
  return nat.statics.some((item) => !item.iface && item.global === ip) || nat.pools.some((pool) => poolAddresses(pool).includes(ip));
}

export function showNatTranslations(dev: Device) {
  const nat = natConfig(dev.ios!.cfg);
  const out = ["Pro  Inside global         Inside local          Outside local         Outside global"];
  for (const entry of table(dev)) {
    const id = `:${entry.id}`;
    out.push(
      `${entry.proto.padEnd(5)}${(entry.insideGlobal + id).padEnd(22)}${(entry.insideLocal + id).padEnd(22)}${(entry.outside + id).padEnd(22)}${entry.outside}${id}`
    );
  }
  for (const item of nat.statics) {
    if (item.proto) out.push(`${item.proto.padEnd(5)}${`${staticGlobal(dev, item)}:${item.globalPort}`.padEnd(22)}${`${item.local}:${item.localPort}`.padEnd(22)}${"---".padEnd(22)}---`);
    else out.push(`${"---".padEnd(5)}${item.global.padEnd(22)}${item.local.padEnd(22)}${"---".padEnd(22)}---`);
  }
  return out.length > 1 ? out : [];
}

export function showNatStatistics(dev: Device) {
  const nat = natConfig(dev.ios!.cfg);
  const dynamic = table(dev).length;
  const ifaces = dev.ios!.cfg.ifaces;
  return [
    `Total active translations: ${dynamic + nat.statics.length} (${nat.statics.length} static, ${dynamic} dynamic; ${dynamic} extended)`,
    "Outside interfaces:",
    ...ifaces.filter((ifc) => ifc.nat === "outside").map((ifc) => `  ${ifc.name}`),
    "Inside interfaces: ",
    ...ifaces.filter((ifc) => ifc.nat === "inside").map((ifc) => `  ${ifc.name}`),
    `Hits: ${dynamic * 4}  Misses: ${dynamic}`,
    "Expired translations: 0",
    "Dynamic mappings:",
    ...nat.dynamics.flatMap((rule) => [
      "-- Inside Source",
      `[Id: 1] access-list ${rule.acl} ${rule.iface ? `interface ${rule.iface}` : `pool ${rule.pool}`} refcount ${dynamic}`,
    ]),
  ];
}

export function natConfigLines(cfg: IosConfig) {
  const nat = cfg.nat;
  if (!nat) return [];
  const out: string[] = [];
  for (const pool of nat.pools) out.push(`ip nat pool ${pool.name} ${pool.start} ${pool.end} netmask ${pool.mask}`);
  for (const rule of nat.dynamics) {
    out.push(`ip nat inside source list ${rule.acl} ${rule.iface ? `interface ${rule.iface}` : `pool ${rule.pool}`}${rule.overload ? " overload" : ""}`);
  }
  for (const item of nat.statics) {
    if (item.proto) out.push(`ip nat inside source static ${item.proto} ${item.local} ${item.localPort} ${item.iface ? `interface ${item.iface}` : item.global} ${item.globalPort}`);
    else out.push(`ip nat inside source static ${item.local} ${item.global}`);
  }
  return out;
}

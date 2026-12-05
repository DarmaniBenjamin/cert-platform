import type { Device, IosConfig } from "./types";
import { aclPermits } from "./acl";
import { intToIp, ipToInt } from "./util";

export interface NatStatic {
  local: string;
  global: string;
}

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
  proto: "icmp" | "---";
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

/** Inside -> outside: return the source address the packet leaves with (or null if no NAT rule applies). */
export function translateSource(dev: Device, src: string, dst: string, egressIp: string): string | null {
  const cfg = dev.ios!.cfg;
  const nat = natConfig(cfg);
  const entries = table(dev);

  const fixed = nat.statics.find((item) => item.local === src);
  if (fixed) return fixed.global;

  const existing = entries.find((entry) => entry.insideLocal === src && entry.outside === dst && entry.proto === "icmp");
  if (existing) return existing.insideGlobal;

  for (const rule of nat.dynamics) {
    if (!aclPermits(cfg, rule.acl, { src, dst, proto: "icmp" }, false)) continue;

    let global: string | undefined;
    if (rule.iface) {
      global = egressIp;
    } else if (rule.pool) {
      const pool = nat.pools.find((item) => item.name === rule.pool);
      if (!pool) continue;
      const bound = entries.find((entry) => entry.insideLocal === src && entry.proto === "icmp");
      const used = new Set(entries.filter((entry) => entry.insideLocal !== src).map((entry) => entry.insideGlobal));
      global = bound?.insideGlobal ?? (rule.overload ? poolAddresses(pool)[0] : poolAddresses(pool).find((ip) => !used.has(ip)));
    }
    if (!global) return null;

    dev.natId = (dev.natId ?? 0) + 1;
    entries.push({ proto: "icmp", insideGlobal: global, insideLocal: src, outside: dst, id: dev.natId });
    return global;
  }
  return null;
}

/** Outside -> inside: map a global destination back to the inside host, for statics or existing flows. */
export function translateDestination(dev: Device, dst: string, src: string): string | null {
  const nat = natConfig(dev.ios!.cfg);
  const fixed = nat.statics.find((item) => item.global === dst);
  if (fixed) return fixed.local;
  const flow = table(dev).find((entry) => entry.insideGlobal === dst && entry.outside === src);
  return flow ? flow.insideLocal : null;
}

/** True when this router answers for a global address (static NAT or a pool address) that is not on any interface. */
export function ownsGlobal(dev: Device, ip: string) {
  if (!dev.ios || !dev.ios.cfg.nat) return false;
  const nat = dev.ios.cfg.nat;
  return nat.statics.some((item) => item.global === ip) || nat.pools.some((pool) => poolAddresses(pool).includes(ip));
}

export function showNatTranslations(dev: Device) {
  const nat = natConfig(dev.ios!.cfg);
  const out = ["Pro  Inside global         Inside local          Outside local         Outside global"];
  for (const entry of table(dev)) {
    const id = `:${entry.id}`;
    out.push(
      `${"icmp".padEnd(5)}${(entry.insideGlobal + id).padEnd(22)}${(entry.insideLocal + id).padEnd(22)}${(entry.outside + id).padEnd(22)}${entry.outside}${id}`
    );
  }
  for (const item of nat.statics) {
    out.push(`${"---".padEnd(5)}${item.global.padEnd(22)}${item.local.padEnd(22)}${"---".padEnd(22)}---`);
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
  for (const item of nat.statics) out.push(`ip nat inside source static ${item.local} ${item.global}`);
  return out;
}

import type { Acl, AclAddress, AclEntry, IosConfig } from "./types";
import { intToIp, ipToInt, isIp } from "./util";

export const PORT_NAMES: Record<string, number> = {
  ftp: 21,
  ssh: 22,
  telnet: 23,
  smtp: 25,
  domain: 53,
  bootps: 67,
  bootpc: 68,
  tftp: 69,
  www: 80,
  pop3: 110,
  ntp: 123,
  snmp: 161,
  https: 443,
  syslog: 514,
};

const PORT_LABEL = Object.fromEntries(Object.entries(PORT_NAMES).map(([name, value]) => [value, name]));

export function aclKind(name: string): "standard" | "extended" | null {
  if (!/^\d+$/.test(name)) return null;
  const value = Number(name);
  if ((value >= 1 && value <= 99) || (value >= 1300 && value <= 1999)) return "standard";
  if ((value >= 100 && value <= 199) || (value >= 2000 && value <= 2699)) return "extended";
  return null;
}

export type ParseResult = { ok: true; entry: Omit<AclEntry, "seq" | "hits"> } | { ok: false; at: number };

/** Parse "any" | "host A.B.C.D" | "A.B.C.D [wildcard]" starting at tokens[index]. */
function parseAddress(tokens: string[], index: number, optionalWildcard: boolean): { addr: AclAddress; next: number } | null {
  const token = tokens[index]?.toLowerCase();
  if (!token) return null;
  if (token === "any") return { addr: { addr: "0.0.0.0", wild: "255.255.255.255", any: true }, next: index + 1 };
  if (token === "host") {
    if (!isIp(tokens[index + 1] ?? "")) return null;
    return { addr: { addr: tokens[index + 1], wild: "0.0.0.0" }, next: index + 2 };
  }
  if (!isIp(token)) return null;
  const wildToken = tokens[index + 1];
  if (wildToken && isIp(wildToken)) {
    const addr = intToIp((ipToInt(token) & ~ipToInt(wildToken)) >>> 0);
    return { addr: { addr, wild: wildToken }, next: index + 2 };
  }
  if (!optionalWildcard) return null;
  return { addr: { addr: token, wild: "0.0.0.0" }, next: index + 1 };
}

/** tokens = everything after the action (permit/deny). Returns the bad token index on error. */
export function parseEntry(kind: "standard" | "extended", action: "permit" | "deny", tokens: string[]): ParseResult {
  if (kind === "standard") {
    const src = parseAddress(tokens, 0, true);
    if (!src) return { ok: false, at: 0 };
    if (tokens[src.next] && tokens[src.next].toLowerCase() !== "log") return { ok: false, at: src.next };
    return { ok: true, entry: { action, src: src.addr } };
  }

  const proto = tokens[0]?.toLowerCase();
  if (!proto || !["ip", "icmp", "tcp", "udp"].includes(proto)) return { ok: false, at: 0 };
  const src = parseAddress(tokens, 1, false);
  if (!src) return { ok: false, at: 1 };
  const dst = parseAddress(tokens, src.next, false);
  if (!dst) return { ok: false, at: src.next };

  let next = dst.next;
  let port: AclEntry["port"];
  const op = tokens[next]?.toLowerCase();
  if (op && ["eq", "neq", "gt", "lt"].includes(op)) {
    if (proto !== "tcp" && proto !== "udp") return { ok: false, at: next };
    const raw = tokens[next + 1]?.toLowerCase();
    const value = raw === undefined ? NaN : /^\d+$/.test(raw) ? Number(raw) : PORT_NAMES[raw] ?? NaN;
    if (!Number.isInteger(value) || value < 0 || value > 65535) return { ok: false, at: next + 1 };
    port = { op: op as "eq", value };
    next += 2;
  }
  let icmpType: AclEntry["icmpType"];
  const type = tokens[next]?.toLowerCase();
  if (proto === "icmp" && (type === "echo" || type === "echo-reply" || type === "unreachable")) {
    icmpType = type;
    next += 1;
  }
  if (tokens[next] && tokens[next].toLowerCase() !== "log") return { ok: false, at: next };
  return { ok: true, entry: { action, proto: proto as "ip", src: src.addr, dst: dst.addr, port, ...(icmpType ? { icmpType } : {}) } };
}

export function findAcl(cfg: IosConfig, name: string) {
  return cfg.acls.find((acl) => acl.name === name);
}

export function addEntry(acl: Acl, entry: Omit<AclEntry, "seq" | "hits">, seq?: number) {
  const next = seq ?? (acl.entries.length ? Math.max(...acl.entries.map((item) => item.seq)) + 10 : 10);
  acl.entries = acl.entries.filter((item) => item.seq !== next);
  acl.entries.push({ ...entry, seq: next, hits: 0 });
  acl.entries.sort((a, b) => a.seq - b.seq);
}

function inRange(address: AclAddress, ip: string) {
  if (address.any) return true;
  const mask = ~ipToInt(address.wild) >>> 0;
  return ((ipToInt(ip) & mask) >>> 0) === ((ipToInt(address.addr) & mask) >>> 0);
}

export interface Packet {
  src: string;
  dst: string;
  proto: "icmp" | "tcp" | "udp";
  port?: number;
  /** For ICMP: a ping's request is an echo, its answer an echo-reply. */
  icmp?: "echo" | "echo-reply";
}

/** First match wins; a missing ACL permits everything; an existing ACL ends with an implicit deny. */
export function aclPermits(cfg: IosConfig, name: string | undefined, packet: Packet, count = true) {
  if (!name) return true;
  const acl = findAcl(cfg, name);
  if (!acl) return true;

  for (const entry of acl.entries) {
    if (entry.action === "remark") continue;
    if (!inRange(entry.src!, packet.src)) continue;
    if (acl.kind === "extended") {
      if (entry.proto !== "ip" && entry.proto !== packet.proto) continue;
      if (!inRange(entry.dst!, packet.dst)) continue;
      if (entry.icmpType && (packet.proto !== "icmp" || (packet.icmp ?? "echo") !== entry.icmpType)) continue;
      if (entry.port) {
        if (packet.port === undefined) continue;
        const { op, value } = entry.port;
        const ok = op === "eq" ? packet.port === value : op === "neq" ? packet.port !== value : op === "gt" ? packet.port > value : packet.port < value;
        if (!ok) continue;
      }
    }
    if (count) entry.hits++;
    return entry.action === "permit";
  }
  return false;
}

function addressText(address: AclAddress, standardShow: boolean) {
  if (address.any) return "any";
  if (address.wild === "0.0.0.0") return standardShow ? address.addr : `host ${address.addr}`;
  return standardShow ? `${address.addr}, wildcard bits ${address.wild}` : `${address.addr} ${address.wild}`;
}

function portText(port: AclEntry["port"]) {
  if (!port) return "";
  return ` ${port.op} ${PORT_LABEL[port.value] ?? port.value}`;
}

/** Body of an entry as it appears in the running configuration. */
export function entryConfig(acl: Acl, entry: AclEntry) {
  if (entry.action === "remark") return `remark ${entry.remark}`;
  if (acl.kind === "standard") {
    const src = entry.src!;
    const text = src.any ? "any" : src.wild === "0.0.0.0" ? src.addr : `${src.addr} ${src.wild}`;
    return `${entry.action} ${text}`;
  }
  return `${entry.action} ${entry.proto} ${addressText(entry.src!, false)} ${addressText(entry.dst!, false)}${portText(entry.port)}${entry.icmpType ? ` ${entry.icmpType}` : ""}`;
}

export function showAccessLists(cfg: IosConfig, name?: string) {
  const out: string[] = [];
  for (const acl of cfg.acls.filter((item) => !name || item.name === name)) {
    out.push(`${acl.kind === "standard" ? "Standard" : "Extended"} IP access list ${acl.name}`);
    for (const entry of acl.entries) {
      if (entry.action === "remark") continue;
      const hits = entry.hits ? ` (${entry.hits} match${entry.hits === 1 ? "" : "es"})` : "";
      if (acl.kind === "standard") {
        out.push(`    ${entry.seq} ${entry.action.padEnd(6)} ${addressText(entry.src!, true)}${hits}`);
      } else {
        out.push(`    ${entry.seq} ${entryConfig(acl, entry)}${hits}`);
      }
    }
  }
  return out;
}

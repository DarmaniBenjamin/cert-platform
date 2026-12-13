export function isIp(value: string) {
  const parts = value.split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

export function ipToInt(ip: string) {
  return ip.split(".").reduce((total, octet) => total * 256 + Number(octet), 0) >>> 0;
}

export function intToIp(value: number) {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join(".");
}

export function maskToPrefix(mask: string): number | null {
  const value = ipToInt(mask);
  let bits = 0;
  let seenZero = false;

  for (let index = 31; index >= 0; index--) {
    if ((value >>> index) & 1) {
      if (seenZero) return null;
      bits++;
    } else {
      seenZero = true;
    }
  }

  return bits;
}

export function prefixToMask(prefix: number) {
  return intToIp(prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0);
}

export function networkOf(ip: string, mask: string) {
  return intToIp((ipToInt(ip) & ipToInt(mask)) >>> 0);
}

export function sameSubnet(a: string, b: string, mask: string) {
  return networkOf(a, mask) === networkOf(b, mask);
}

export function wildcardToMask(wildcard: string) {
  return intToIp(~ipToInt(wildcard) >>> 0);
}

export function classfulPrefix(ip: string) {
  const first = Number(ip.split(".")[0]);
  if (first < 128) return 8;
  if (first < 192) return 16;
  return 24;
}

export function hexMask(mask: string) {
  return "0x" + ipToInt(mask).toString(16).toUpperCase().padStart(8, "0");
}

// Real Cisco type 7 encoding (the reversible "password 7" format).
const XLAT = "dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87";

export function type7(password: string, seed = 8) {
  let result = String(seed).padStart(2, "0");
  for (let index = 0; index < password.length; index++) {
    const value = password.charCodeAt(index) ^ XLAT.charCodeAt((seed + index) % XLAT.length);
    result += value.toString(16).toUpperCase().padStart(2, "0");
  }
  return result;
}

// Deterministic MD5-crypt style string for "secret 5" display (display only).
/**
 * A stored secret as show running-config prints it: type 5 (MD5), 8 (SHA-256) or 9 (scrypt).
 * Like type5, it only has to look like the real thing; it is never checked against anything.
 */
export function hashSecret(password: string, type: SecretType = 5) {
  if (type === 5) return type5(password);
  const chars = "./0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  let hash = 2166136261 ^ type;
  let output = "";
  for (let round = 0; round < 57; round++) {
    for (const char of password + round) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    output += chars[(hash >>> 0) % 64];
  }
  return `$${type}$${output.slice(0, 14)}$${output.slice(14, 57)}`;
}

export type SecretType = 5 | 8 | 9;

export function type5(password: string) {
  const chars = "./0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  let hash = 2166136261;
  let output = "";

  for (let round = 0; round < 26; round++) {
    for (const char of password + round) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    output += chars[(hash >>> 0) % 64];
  }

  return `$1$${output.slice(0, 4)}$${output.slice(4, 26)}`;
}

export function parseVlanList(list: string): number[] | null {
  const result: number[] = [];

  for (const part of list.split(",")) {
    const match = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    if (!match) return null;
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end > 4094 || end < start) return null;
    for (let vlan = start; vlan <= end; vlan++) result.push(vlan);
  }

  return result;
}

export function compressVlans(vlans: number[]) {
  const sorted = [...new Set(vlans)].sort((a, b) => a - b);
  const parts: string[] = [];
  let index = 0;

  while (index < sorted.length) {
    let end = index;
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end++;
    parts.push(end > index ? `${sorted[index]}-${sorted[end]}` : `${sorted[index]}`);
    index = end + 1;
  }

  return parts.join(",");
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function pad2(value: number) {
  return String(value).padStart(2, "0");
}

export function uptimeText(ms: number) {
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (hours) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
  parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);
  return parts.join(", ");
}

export function iosClock(ms: number) {
  const date = new Date(Date.UTC(1993, 2, 1) + ms);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `*${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}.${String(date.getUTCMilliseconds()).padStart(3, "0")} UTC ${days[date.getUTCDay()]} ${months[date.getUTCMonth()]} ${date.getUTCDate()} ${date.getUTCFullYear()}`;
}

/** Remember that the student's own ping or traceroute from dev reached target (see Device.proved). */
export function noteProof(dev: { proved?: string[] }, target: string) {
  const value = target.toLowerCase();
  dev.proved ??= [];
  if (dev.proved.includes(value)) return;
  dev.proved.push(value);
  if (dev.proved.length > 100) dev.proved.splice(0, dev.proved.length - 100);
}

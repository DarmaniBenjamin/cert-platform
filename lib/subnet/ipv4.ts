/** Small IPv4 helpers shared by the interactive subnetting tools. */

export const toInt = (ip: string) => ip.split(".").reduce((total, octet) => total * 256 + Number(octet), 0) >>> 0;
export const toIp = (value: number) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join(".");
export const maskOf = (prefix: number) => (prefix <= 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0);
export const bits8 = (value: number) => (value & 255).toString(2).padStart(8, "0");
export const bits32 = (value: number) => (value >>> 0).toString(2).padStart(32, "0");
export const octets = (value: number) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255);

export const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
export const pick = <T,>(items: readonly T[]) => items[rand(0, items.length - 1)];

export function isIpv4(text: string) {
  const parts = text.trim().split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

/** Everything the block-size method works out for one address. */
export function subnetOf(ip: string, prefix: number) {
  const mask = maskOf(prefix);
  const network = (toInt(ip) & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const octet = Math.min(3, Math.floor(prefix / 8)); // 0-based index of the interesting octet
  const maskOctet = octets(mask)[octet];
  const block = 256 - maskOctet;
  const hostBits = 32 - prefix;
  return {
    mask,
    network,
    broadcast,
    octet,
    maskOctet,
    block,
    hostBits,
    hosts: hostBits >= 2 ? 2 ** hostBits - 2 : 0,
    /** The value of the address in the interesting octet. */
    value: octets(toInt(ip))[octet],
  };
}

/** A random host address in a private range whose subnet is /prefix. */
export function randomHost(prefix: number) {
  const first = pick([10, 172, 192]);
  const second = first === 10 ? rand(0, 255) : first === 172 ? rand(16, 31) : 168;
  const base = toInt(`${first}.${second}.${rand(0, 255)}.${rand(0, 255)}`);
  const network = (base & maskOf(prefix)) >>> 0;
  const size = 2 ** (32 - prefix);
  return toIp(size > 2 ? network + rand(1, size - 2) : network);
}

/** Running totals of 128 64 32 16 8 4 2 1: the only values a mask octet can take. */
export const MASK_VALUES = [128, 192, 224, 240, 248, 252, 254, 255];

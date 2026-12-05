import type { Device, Iface, Topology } from "./types";
import { findIface, ifState, isTrunk, lookup, ping, routingTable } from "./net";
import { routesPackets } from "./catalog";
import { networkOf } from "./util";

/**
 * Grading helpers. Checks run against a throwaway copy of the lab so that
 * grading (for example a test ping) never changes what the student sees.
 */
export function sandbox(t: Topology): Topology {
  const devices = JSON.parse(
    JSON.stringify(t.devices, (key, value) => (key === "pending" || key === "screen" ? undefined : value))
  ) as Record<string, Device>;
  return { devices, links: t.links };
}

export type Check = (t: Topology) => boolean;

const dev = (t: Topology, id: string) => t.devices[id];
const ifc = (t: Topology, id: string, name: string): Iface | undefined => (dev(t, id) ? findIface(dev(t, id), name) : undefined);

export const hostname = (id: string, name: string): Check => (t) => dev(t, id)?.ios?.cfg.hostname === name;

export const ifaceUp = (id: string, name: string): Check => (t) => {
  const item = ifc(t, id, name);
  return !!item && ifState(t, dev(t, id), item).protocol === "up";
};

export const ifaceIp = (id: string, name: string, ip: string, mask: string): Check => (t) => {
  const item = ifc(t, id, name);
  return item?.ip === ip && item?.mask === mask;
};

export const vlan = (id: string, vlanId: number): Check => (t) => !!dev(t, id)?.ios?.cfg.vlans.some((item) => item.id === vlanId);

export const vlanNamed = (id: string, vlanId: number, name: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.vlans.some((item) => item.id === vlanId && item.name.toUpperCase() === name.toUpperCase());

export const accessPort = (id: string, name: string, vlanId: number): Check => (t) => {
  const item = ifc(t, id, name);
  return !!item?.switchport && !isTrunk(item) && item.switchport.accessVlan === vlanId;
};

export const trunk = (id: string, name: string): Check => (t) => {
  const item = ifc(t, id, name);
  return !!item && isTrunk(item);
};

export const routedPort = (id: string, name: string): Check => (t) => {
  const item = ifc(t, id, name);
  return !!item && item.kind === "ethernet" && !item.switchport;
};

export const ipRouting = (id: string): Check => (t) => !!dev(t, id) && routesPackets(dev(t, id));

export const defaultGateway = (id: string, ip: string): Check => (t) => dev(t, id)?.ios?.cfg.defaultGateway === ip;

export const dot1q = (id: string, name: string, vlanId: number): Check => (t) => ifc(t, id, name)?.dot1q === vlanId;

export const routeTo = (id: string, ip: string): Check => (t) => {
  const device = dev(t, id);
  if (!device) return false;
  const route = lookup(routingTable(t, device), ip);
  return !!route && route.code !== "C" && route.code !== "L";
};

export const defaultRoute = (id: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.routes.some((route) => route.network === "0.0.0.0" && route.mask === "0.0.0.0");

export const secured = (id: string): Check => (t) => {
  const cfg = dev(t, id)?.ios?.cfg;
  return !!cfg?.enableSecret && !!cfg.con.password && cfg.con.login !== "none" && cfg.servicePasswordEncryption;
};

export const saved = (id: string): Check => (t) => {
  const ios = dev(t, id)?.ios;
  return !!ios?.startup && JSON.stringify(ios.startup) === JSON.stringify(ios.cfg);
};

export const dhcpPool = (id: string, network: string, gateway: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.dhcpPools.some((pool) => pool.network === network && pool.gateway === gateway);

export const dhcpLeased = (id: string, network: string, mask: string): Check => (t) => {
  const pc = dev(t, id)?.pc;
  return !!pc?.dhcp && !!pc.ip && networkOf(pc.ip, mask) === network;
};

/** Run a ping on a private copy so grading never adds ARP or MAC entries. */
export const reaches = (id: string, ip: string): Check => (t) => {
  const copy = sandbox(t);
  return !!copy.devices[id] && ping(copy, copy.devices[id], ip).ok;
};

export const all = (...checks: Check[]): Check => (t) => checks.every((check) => check(t));

export const blocked = (id: string, ip: string): Check => (t) => !reaches(id, ip)(t);

export const aclApplied = (id: string, name: string, dir: "in" | "out", acl?: string): Check => (t) => {
  const item = ifc(t, id, name);
  const applied = dir === "in" ? item?.aclIn : item?.aclOut;
  return !!applied && (!acl || applied === acl) && !!dev(t, id)?.ios?.cfg.acls.some((entry) => entry.name === applied);
};

export const aclKindIs = (id: string, name: string, kind: "standard" | "extended"): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.acls.some((acl) => acl.name === name && acl.kind === kind);

export const natRole = (id: string, name: string, role: "inside" | "outside"): Check => (t) => ifc(t, id, name)?.nat === role;

export const natOverload = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.nat?.dynamics.some((rule) => rule.overload);

export const natStatic = (id: string, local: string, global: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.nat?.statics.some((item) => item.local === local && item.global === global);

export const portSecurity = (
  id: string,
  name: string,
  want: { max?: number; sticky?: boolean; violation?: "protect" | "restrict" | "shutdown" }
): Check => (t) => {
  const port = ifc(t, id, name);
  const ps = port?.switchport?.security;
  if (!port || !ps?.enabled || port.switchport!.mode !== "access") return false;
  return (
    (want.max === undefined || ps.max === want.max) &&
    (want.sticky === undefined || ps.sticky === want.sticky) &&
    (want.violation === undefined || ps.violation === want.violation)
  );
};

/** The sticky address on a port is the MAC of the PC plugged into it (and nothing else). */
export const stickyIs = (id: string, name: string, pcId: string): Check => (t) => {
  const ps = ifc(t, id, name)?.switchport?.security;
  const mac = dev(t, pcId)?.pc?.mac;
  return !!ps && !!mac && ps.stickyMacs.length === 1 && ps.stickyMacs[0] === mac;
};

export const notErrDisabled = (id: string, name: string): Check => (t) => {
  const port = ifc(t, id, name);
  return !!port && !port.errDisabled && !port.shutdown;
};

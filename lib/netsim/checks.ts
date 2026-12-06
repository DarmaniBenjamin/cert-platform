import type { Device, Iface, Topology } from "./types";
import { allowedVlans, findIface, ifState, isTrunk, linkMode, lookup, ping, routingTable } from "./net";
import { format6, ifaces6, parse6, ping6 } from "./ipv6";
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

/**
 * The student ran a command on a device. Commands are matched in their full
 * spelled-out form, so "sh ip int br" counts as "show ip interface brief".
 */
export const ran = (id: string, pattern: RegExp): Check => (t) => !!dev(t, id)?.ran?.some((cmd) => pattern.test(cmd));

/*
 * Note: ARP caches and MAC tables are not part of a lab snapshot, so the server
 * can't re-grade checks on them. Labs check the commands that were run instead.
 */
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

/* ---------- EtherChannel / STP ---------- */

export const bundled = (id: string, group: number, count: number, protocol?: "LACP" | "PAgP" | "-"): Check => (t) => {
  const ports = (dev(t, id)?.ios?.cfg.ifaces ?? []).filter((port) => port.channel?.group === group);
  if (ports.filter((port) => port.chFlag === "P").length < count) return false;
  if (!protocol) return true;
  const mode = ports[0].channel!.mode;
  const proto = mode === "active" || mode === "passive" ? "LACP" : mode === "on" ? "-" : "PAgP";
  return proto === protocol;
};

export const stpRootIs = (id: string, vlan: number, rootId: string): Check => (t) => {
  const record = dev(t, id)?.stp?.[vlan];
  const root = dev(t, rootId)?.stp?.[vlan];
  return !!record && !!root && record.rootMac === root.mac && record.rootPriority === root.priority;
};

export const stpPriorityIs = (id: string, vlan: number, priority: number): Check => (t) =>
  (dev(t, id)?.ios?.cfg.stpPriority?.[vlan] ?? 32768) === priority;

export const stpRole = (id: string, name: string, vlan: number, role: "Root" | "Desg" | "Altn"): Check => (t) =>
  dev(t, id)?.stp?.[vlan]?.ports[name]?.role === role;

export const rapidPvst = (id: string): Check => (t) => dev(t, id)?.ios?.cfg.stpMode === "rapid-pvst";

export const edgeGuarded = (id: string, name: string): Check => (t) => {
  const sp = ifc(t, id, name)?.switchport;
  return !!sp?.portfast && !!sp.bpduGuard;
};

/* ---------- HSRP / OSPF ---------- */

export const hsrp = (id: string, name: string, group: number, want: { ip?: string; priority?: number; preempt?: boolean; state?: string }): Check => (t) => {
  const h = ifc(t, id, name)?.hsrp?.find((item) => item.group === group);
  if (!h) return false;
  return (
    (want.ip === undefined || (h.ip ?? h.learnedIp) === want.ip) &&
    (want.priority === undefined || h.priority === want.priority) &&
    (want.preempt === undefined || h.preempt === want.preempt) &&
    (want.state === undefined || h.state === want.state)
  );
};

export const ospfRid = (id: string, rid: string): Check => (t) => !!dev(t, id)?.ios?.cfg.ospf.some((process) => process.routerId === rid);

export const ospfFull = (id: string, count: number): Check => (t) =>
  (dev(t, id)?.ospfNbrs ?? []).filter((nbr) => nbr.state.startsWith("FULL")).length >= count;

export const ospfPassive = (id: string, name: string): Check => (t) => !!dev(t, id)?.ios?.cfg.ospf.some((process) => process.passive.includes(name));

export const ospfRoute = (id: string, network: string, prefix: number, code?: string): Check => (t) =>
  !!dev(t, id)?.ospfRoutes?.some((route) => route.network === network && route.prefix === prefix && (!code || route.code === code));

/* ---------- IPv6 ---------- */

export const ipv6Routing = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.ipv6Routing;

/** A manually configured IPv6 address (or EUI-64 prefix with eui64 set). */
export const ipv6Addr = (id: string, name: string, addr: string, prefix: number, eui64 = false): Check => (t) => {
  const want = parse6(addr);
  return !!ifc(t, id, name)?.ipv6?.addrs.some((item) => !item.linkLocal && parse6(item.addr) === want && item.prefix === prefix && !!item.eui64 === eui64);
};

export const ipv6LinkLocal = (id: string, name: string, addr: string): Check => (t) => {
  const want = parse6(addr);
  return !!ifc(t, id, name)?.ipv6?.addrs.some((item) => item.linkLocal && parse6(item.addr) === want);
};

/** Device id can ping the first global IPv6 address of device targetId. */
export const reaches6 = (id: string, targetId: string): Check => (t) => {
  const target = dev(t, targetId) ? ifaces6(t, dev(t, targetId)).flatMap((item) => item.globals)[0] : undefined;
  return !!target && !!dev(t, id) && ping6(t, dev(t, id), target.value).ok;
};

export const ipv6Text = format6;

/* ---------- Interfaces / Layer 2 ---------- */

/** The link on this port is up and both ends run full duplex. */
export const duplexOk = (id: string, name: string): Check => (t) => {
  const item = ifc(t, id, name);
  if (!item || ifState(t, dev(t, id), item).protocol !== "up") return false;
  const mode = linkMode(t, dev(t, id), item);
  return !!mode && !mode.mismatch && mode.duplex === "full";
};

export const voiceVlan = (id: string, name: string, vlanId: number): Check => (t) => ifc(t, id, name)?.switchport?.voiceVlan === vlanId;

export const nativeVlan = (id: string, name: string, vlanId: number): Check => (t) => ifc(t, id, name)?.switchport?.nativeVlan === vlanId;

/** The trunk allows exactly these VLANs (order and ranges don't matter). */
export const allowedExactly = (id: string, name: string, vlans: number[]): Check => (t) => {
  const sp = ifc(t, id, name)?.switchport;
  if (!sp) return false;
  const list = allowedVlans(sp.allowed);
  return list !== "all" && list.length === vlans.length && vlans.every((value) => list.includes(value));
};

export const cdpDisabledOn = (id: string, name: string): Check => (t) => ifc(t, id, name)?.cdp === false;
export const cdpRunOff = (id: string): Check => (t) => dev(t, id)?.ios?.cfg.cdpRun === false;
export const lldpRunning = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.lldpRun;

export const stpGuard = (id: string, name: string, guard: "root" | "loop"): Check => (t) => ifc(t, id, name)?.switchport?.guard === guard;

export const errDisabled = (id: string, name: string): Check => (t) => !!ifc(t, id, name)?.errDisabled;

export const rootInconsistent = (id: string, name: string, vlan: number): Check => (t) => !!dev(t, id)?.stp?.[vlan]?.ports[name]?.rootInconsistent;

import type { Device, Iface, Topology } from "./types";
import { allowedVlans, connect, findIface, ifState, isTrunk, linkMode, lookup, ping, routingTable } from "./net";
import { entryConfig } from "./acl";
import { resolve } from "./dns";
import { format6, ifaces6, parse6, ping6 } from "./ipv6";
import { ntpState } from "./services";
import { routesPackets } from "./catalog";
import { ipToInt, networkOf } from "./util";
import { ospfInterfaces } from "./ospf";
import { renderConfig } from "./ios/show";
import { converge } from "./converge";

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

/**
 * A test the student has to run themselves: a successful ping (or traceroute) from
 * `device` to the address `target` gives. Reachability checks carry these, and a lab's
 * last task only passes once they are done (see Lab.progress), so the flag comes from the
 * student's own verification and not only from a network that would pass it.
 */
export type Proof = { device: string; target: (t: Topology) => string | null };

const withProofs = (check: Check, proofs: Proof[]): Check => Object.assign(check, { proofs });

/** The proofs a check carries (through all(...)). */
export const proofsOf = (check: Check): Proof[] => (check as Check & { proofs?: Proof[] }).proofs ?? [];

/** The student already ran this proof successfully. */
export const proofDone = (t: Topology, proof: Proof) => {
  const target = proof.target(t);
  return !!target && !!t.devices[proof.device]?.proved?.includes(target.toLowerCase());
};

const dev = (t: Topology, id: string) => t.devices[id];
const ifc = (t: Topology, id: string, name: string): Iface | undefined => (dev(t, id) ? findIface(dev(t, id), name) : undefined);

/**
 * The student ran a command on a device. Commands are matched in their full
 * spelled-out form, so "sh ip int br" counts as "show ip interface brief".
 */
export const ran = (id: string, pattern: RegExp): Check => (t) => !!dev(t, id)?.ran?.some((cmd) => pattern.test(cmd));
/** Pages of the 9800 web GUI; opening one counts like running its show command. */
export type WlcPage = "dashboard" | "aps" | "clients" | "wlans" | "policy" | "tags" | "aptags" | "mgmt";
/** The student looked: ran the show command on the CLI, or opened the matching web GUI page. */
export const looked = (id: string, cli: RegExp, page: WlcPage): Check => (t) => !!dev(t, id)?.ran?.some((cmd) => cmd === `gui:${page}` || cli.test(cmd));

/*
 * Note: ARP caches and MAC tables are not part of a lab snapshot, so the server
 * can't re-grade checks on them. Labs check the commands that were run instead.
 */
export const hostname = (id: string, name: string): Check => (t) => dev(t, id)?.ios?.cfg.hostname === name;

export const ifaceUp = (id: string, name: string): Check => (t) => {
  const item = ifc(t, id, name);
  return !!item && ifState(t, dev(t, id), item).protocol === "up";
};

/** The interface's description is exactly `text`. */
export const ifaceDescription = (id: string, name: string, text: string): Check => (t) => (ifc(t, id, name)?.description ?? "").trim() === text;

/** The interface is not administratively shut down (it may still be down if nothing is plugged in). */
export const ifaceEnabled = (id: string, name: string): Check => (t) => {
  const item = ifc(t, id, name);
  return !!item && !item.shutdown;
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

/** A trunk the port was forced into (switchport mode trunk), passing traffic with this encapsulation. */
export const staticTrunkWith = (id: string, name: string, encap: "dot1q" | "isl"): Check => (t) => {
  const sp = ifc(t, id, name)?.switchport;
  return !!sp && sp.mode === "trunk" && sp.encapOper === encap && !sp.encapMismatch;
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

/** A default route is in the routing table (static, DHCP-learned or OSPF). */
export const hasDefaultRoute = (id: string): Check => (t) => !!dev(t, id) && routingTable(t, dev(t, id)).some((route) => route.prefix === 0);

export const defaultRoute = (id: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.routes.some((route) => route.network === "0.0.0.0" && route.mask === "0.0.0.0");

export const secured = (id: string): Check => (t) => {
  const cfg = dev(t, id)?.ios?.cfg;
  return !!cfg?.enableSecret && !!cfg.con.password && cfg.con.login !== "none" && cfg.servicePasswordEncryption;
};

/**
 * The running configuration is saved: startup-config reads the same as running-config. Compared as
 * the text IOS would show, not the stored objects, because traffic updates details that are not
 * part of the configuration (e.g. the last address port security saw) and must not "unsave" it.
 */
export const saved = (id: string): Check => (t) => {
  const device = dev(t, id);
  const ios = device?.ios;
  return !!ios?.startup && renderConfig(device, ios.startup).join("\n") === renderConfig(device, ios.cfg).join("\n");
};

export const dhcpPool = (id: string, network: string, gateway: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.dhcpPools.some((pool) => pool.network === network && pool.gateway === gateway);

export const dhcpLeased = (id: string, network: string, mask: string): Check => (t) => {
  const pc = dev(t, id)?.pc;
  return !!pc?.dhcp && !!pc.ip && networkOf(pc.ip, mask) === network;
};

/** Run a ping on a private copy so grading never adds ARP or MAC entries. */
export const reaches = (id: string, ip: string): Check =>
  withProofs(
    (t) => {
      const copy = sandbox(t);
      return !!copy.devices[id] && ping(copy, copy.devices[id], ip).ok;
    },
    [{ device: id, target: () => ip }]
  );

export const all = (...checks: Check[]): Check =>
  withProofs(
    (t) => checks.every((check) => check(t)),
    checks.flatMap((check) => proofsOf(check))
  );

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

export const mstMode = (id: string): Check => (t) => dev(t, id)?.ios?.cfg.stpMode === "mst";

/** The switch's MST region is exactly this name, revision and instance-to-VLAN mapping. */
export const mstRegionIs = (id: string, name: string, revision: number, instances: Record<number, number[]>): Check => (t) => {
  const region = dev(t, id)?.ios?.cfg.mst;
  if (!region || region.name !== name || region.revision !== revision) return false;
  const have = Object.entries(region.instances).filter(([, vlans]) => vlans.length);
  const want = Object.entries(instances);
  return (
    have.length === want.length &&
    want.every(([inst, vlans]) => {
      const mapped = region.instances[Number(inst)] ?? [];
      return mapped.length === vlans.length && vlans.every((vlan) => mapped.includes(vlan));
    })
  );
};

export const mstPriorityIs = (id: string, instance: number, priority: number): Check => (t) =>
  (dev(t, id)?.ios?.cfg.mstPriority?.[instance] ?? 32768) === priority;

/** Port priority set on this port (PVST+ spanning-tree port-priority). */
export const stpPortPriorityIs = (id: string, name: string, priority: number): Check => (t) => (ifc(t, id, name)?.switchport?.stpPriority ?? 128) === priority;

export const loadBalance = (id: string, method: string): Check => (t) => (dev(t, id)?.ios?.cfg.poLoadBalance ?? "src-mac") === method;

/** A static trunk with DTP switched off. */
export const staticTrunk = (id: string, name: string): Check => (t) => {
  const sp = ifc(t, id, name)?.switchport;
  return sp?.mode === "trunk" && sp.nonegotiate;
};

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

export const ospfPassive = (id: string, name: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.ospf.some((process) => (process.passiveDefault ? !(process.nonPassive ?? []).includes(name) : process.passive.includes(name)));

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
const firstGlobal6 = (t: Topology, targetId: string) =>
  dev(t, targetId) ? ifaces6(t, dev(t, targetId)).flatMap((item) => item.globals)[0] : undefined;

export const reaches6 = (id: string, targetId: string): Check =>
  withProofs(
    (t) => {
      const target = firstGlobal6(t, targetId);
      return !!target && !!dev(t, id) && ping6(t, dev(t, id), target.value).ok;
    },
    [
      {
        device: id,
        target: (t) => {
          const target = firstGlobal6(t, targetId);
          return target ? format6(target.value) : null;
        },
      },
    ]
  );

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

/** The trunk allows at least these VLANs (others may be allowed too). */
export const allowedIncludes = (id: string, name: string, vlans: number[]): Check => (t) => {
  const sp = ifc(t, id, name)?.switchport;
  if (!sp) return false;
  const list = allowedVlans(sp.allowed);
  return list === "all" || vlans.every((value) => list.includes(value));
};

/** Every dynamic NAT rule uses this access list (and there is at least one). */
export const natUsesList = (id: string, acl: string): Check => (t) => {
  const rules = dev(t, id)?.ios?.cfg.nat?.dynamics ?? [];
  return rules.length > 0 && rules.every((rule) => rule.acl === acl);
};

export const cdpDisabledOn = (id: string, name: string): Check => (t) => ifc(t, id, name)?.cdp === false;
export const cdpRunOff = (id: string): Check => (t) => dev(t, id)?.ios?.cfg.cdpRun === false;
export const lldpRunning = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.lldpRun;

export const stpGuard = (id: string, name: string, guard: "root" | "loop"): Check => (t) => ifc(t, id, name)?.switchport?.guard === guard;

export const errDisabled = (id: string, name: string): Check => (t) => !!ifc(t, id, name)?.errDisabled;

export const rootInconsistent = (id: string, name: string, vlan: number): Check => (t) => !!dev(t, id)?.stp?.[vlan]?.ports[name]?.rootInconsistent;

/* ---------- Device management (SSH) ---------- */

export const domainAndKeys = (id: string): Check => (t) => {
  const cfg = dev(t, id)?.ios?.cfg;
  return !!cfg?.domainName && (cfg.rsaBits ?? 0) >= 1024;
};

export const localUser = (id: string, name: string): Check => (t) => !!dev(t, id)?.ios?.cfg.users.some((user) => user.name === name && !!user.secret);

export const enableSecretSet = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.enableSecret;

export const vtySshOnly = (id: string): Check => (t) => {
  const vty = dev(t, id)?.ios?.cfg.vty;
  return vty?.login === "local" && vty.transportInput === "ssh";
};

export const sshV2 = (id: string): Check => (t) => dev(t, id)?.ios?.cfg.sshVersion === 2;

/* ---------- Static routes ---------- */

export const staticRoute = (id: string, network: string, mask: string, nextHop: string, distance = 1): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.routes.some((route) => route.network === network && route.mask === mask && route.nextHop === nextHop && route.distance === distance);

export const ipv6Route = (id: string, network: string, prefix: number, nextHop: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.ipv6Routes?.some((route) => parse6(route.network) === parse6(network) && route.prefix === prefix && !!route.nextHop && parse6(route.nextHop) === parse6(nextHop));

/* ---------- OSPF DR/BDR ---------- */

export const ospfPriorityIs = (id: string, name: string, priority: number): Check => (t) => (ifc(t, id, name)?.ospfPriority ?? 1) === priority;

/** The interface's current DR/BDR/DROTHER role (the election is not pre-emptive). */
export const ospfRole = (id: string, name: string, role: "DR" | "BDR" | "DROTHER"): Check => (t) => dev(t, id)?.proto?.[`ospfrole:${name}`] === role;

export const ospfP2p = (id: string, name: string): Check => (t) => ifc(t, id, name)?.ospfNetwork === "point-to-point";

export const ospfNeighborState = (id: string, pattern: RegExp): Check => (t) => !!dev(t, id)?.ospfNbrs?.some((nbr) => pattern.test(nbr.state));

/* ---------- IP services ---------- */

export const ntpMaster = (id: string, stratum: number): Check => (t) => dev(t, id)?.ios?.cfg.services?.ntpMaster === stratum;
export const ntpSynced = (id: string): Check => (t) => !!dev(t, id) && ntpState(t, dev(t, id)).synced;
export const loggingHost = (id: string, ip: string): Check => (t) => !!dev(t, id)?.ios?.cfg.services?.loggingHosts.includes(ip);
export const loggingTrap = (id: string, level: number): Check => (t) => (dev(t, id)?.ios?.cfg.services?.loggingTrap ?? 6) === level;
export const logTimestamps = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.services?.timestampsLog;
export const snmpCommunity = (id: string, name: string, access: "ro" | "rw"): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.services?.snmpCommunities.some((item) => item.name === name && item.access === access);
export const snmpLocation = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.services?.snmpLocation;

export const helperAddress = (id: string, name: string, ip: string): Check => (t) => !!ifc(t, id, name)?.helpers?.includes(ip);

/** "ip address dhcp" on the interface, and it has received an address. */
export const dhcpClientBound = (id: string, name: string): Check => (t) => {
  const item = ifc(t, id, name);
  return !!item?.dhcpClient && !!item.ip;
};

export const dhcpPoolDns = (id: string, network: string, dns: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.dhcpPools.some((pool) => pool.network === network && pool.dns === dns);

export const dhcpExcludes = (id: string, ip: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.dhcpExcluded.some(([low, high]) => ipToInt(ip) >= ipToInt(low) && ipToInt(ip) <= ipToInt(high));

export const pcGateway = (id: string, gateway: string): Check => (t) => !!dev(t, id)?.pc?.dhcp && dev(t, id)?.pc?.gateway === gateway;

/** A PC's default gateway, however it was set (static or DHCP). */
export const pcGatewayIs = (id: string, gateway: string): Check => (t) => dev(t, id)?.pc?.gateway === gateway;

/** A PC has this IPv4 address and mask, set by hand or by DHCP. */
export const pcIpIs = (id: string, ip: string, mask: string): Check => (t) => dev(t, id)?.pc?.ip === ip && dev(t, id)?.pc?.mask === mask;

export const not = (check: Check): Check => (t) => !check(t);

export const natPoolIs = (id: string, name: string, start: string, end: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.nat?.pools.some((pool) => pool.name === name && pool.start === start && pool.end === end);

export const natPoolRule = (id: string, pool: string, overload: boolean): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.nat?.dynamics.some((rule) => rule.pool === pool && rule.overload === overload);

export const aclPermitsNet = (id: string, name: string, network: string, wildcard: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.acls.some(
    (acl) => acl.name === name && acl.entries.some((entry) => entry.action === "permit" && entry.src?.addr === network && entry.src.wild === wildcard)
  );

/* ---------- Layer 2 security ---------- */

export const snoopingOn = (id: string, vlanId: number): Check => (t) => {
  const cfg = dev(t, id)?.ios?.cfg.snooping;
  return !!cfg?.enabled && cfg.vlans.includes(vlanId);
};
export const snoopOption82Off = (id: string): Check => (t) => dev(t, id)?.ios?.cfg.snooping?.option82 === false;
export const snoopTrusted = (id: string, name: string): Check => (t) => !!ifc(t, id, name)?.switchport?.snoopTrust;
export const daiOn = (id: string, vlanId: number): Check => (t) => !!dev(t, id)?.ios?.cfg.snooping?.dai.includes(vlanId);
export const daiTrusted = (id: string, name: string): Check => (t) => !!ifc(t, id, name)?.switchport?.daiTrust;

/* ---------- OSPF areas, OSPFv3 ---------- */

/** The interface runs OSPFv2 in this area (by network statement or interface command). */
export const ospfAreaIs = (id: string, name: string, area: string): Check => (t) =>
  ospfInterfaces(t, 2).some((item) => item.dev.id === id && item.name === name && item.area === area);

/** A FULL OSPFv2 adjacency with the router whose router ID is rid. */
export const ospfNbrFull = (id: string, rid: string, state?: RegExp): Check => (t) =>
  !!dev(t, id)?.ospfNbrs?.some((nbr) => nbr.routerId === rid && nbr.state.startsWith("FULL") && (!state || state.test(nbr.state)));

export const ospfHelloIs = (id: string, name: string, hello: number): Check => (t) => (ifc(t, id, name)?.ospfHello ?? 10) === hello;

export const ospfRangeIs = (id: string, area: string, network: string, mask: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.ospf.some((process) => process.ranges?.some((range) => range.area === area && range.network === network && range.mask === mask && range.advertise));

export const ospfFilterIs = (id: string, area: string, list: string, dir: "in" | "out"): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.ospf.some((process) => process.filters?.some((item) => item.area === area && item.list === list && item.dir === dir));

export const ospfDistributeIn = (id: string, list: string): Check => (t) => !!dev(t, id)?.ios?.cfg.ospf.some((process) => process.distributeIn === list);

/** The routing table holds exactly this prefix with this code (e.g. "O IA", "B"). */
export const routeIs = (id: string, network: string, prefix: number, code?: string): Check => (t) =>
  !!dev(t, id) && routingTable(t, dev(t, id)).some((route) => route.network === network && route.prefix === prefix && (!code || route.code === code));

export const noRoute = (id: string, network: string, prefix: number): Check => (t) => !routeIs(id, network, prefix)(t);

export const ospf6Rid = (id: string, rid: string): Check => (t) => !!dev(t, id)?.ios?.cfg.ospf6?.some((process) => process.routerId === rid);

export const ospf6Full = (id: string, rid: string): Check => (t) => !!dev(t, id)?.ospf6Nbrs?.some((nbr) => nbr.routerId === rid && nbr.state.startsWith("FULL"));

export const ospf6Passive = (id: string, name: string): Check => (t) => !!dev(t, id)?.ios?.cfg.ospf6?.some((process) => process.passive.includes(name));

export const ospf6Route = (id: string, network: string, prefix: number, code?: "O" | "OI"): Check => (t) => {
  const want = parse6(network);
  return !!dev(t, id)?.ospf6Routes?.some((route) => parse6(route.network) === want && route.prefix === prefix && (!code || route.code === code));
};

/* ---------- BGP, prefix lists, route maps, PBR ---------- */

export const bgpUp = (id: string, peer: string): Check => (t) => dev(t, id)?.bgp?.peers.some((item) => item.ip === peer && item.state === "Established") ?? false;

export const bgpRid = (id: string, rid: string): Check => (t) => dev(t, id)?.ios?.cfg.bgp?.routerId === rid;

export const bgpNetwork = (id: string, network: string, mask: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.bgp?.networks.some((item) => item.network === network && item.mask === mask);

/** The best BGP path to a prefix, optionally with a given next hop, AS path or local preference. */
export const bgpBest = (id: string, network: string, prefix: number, want: { nextHop?: string; asPath?: number[]; localPref?: number; weight?: number } = {}): Check => (t) => {
  const best = dev(t, id)?.bgp?.paths.find((path) => path.best && path.network === network && path.prefix === prefix);
  if (!best) return false;
  if (want.nextHop && best.nextHop !== want.nextHop) return false;
  if (want.asPath && best.asPath.join(" ") !== want.asPath.join(" ")) return false;
  if (want.localPref !== undefined && best.localPref !== want.localPref) return false;
  if (want.weight !== undefined && best.weight !== want.weight) return false;
  return true;
};

/** Any path (best or not) to a prefix learned from a neighbour, optionally with this AS path. */
export const bgpPathFrom = (id: string, network: string, prefix: number, from: string, asPath?: number[]): Check => (t) =>
  !!dev(t, id)?.bgp?.paths.some((path) => path.network === network && path.prefix === prefix && path.from === from && (!asPath || path.asPath.join(" ") === asPath.join(" ")));

export const bgpNeighborMap = (id: string, peer: string, map: string, dir: "in" | "out"): Check => (t) => {
  const nbr = dev(t, id)?.ios?.cfg.bgp?.neighbors.find((item) => item.ip === peer);
  return (dir === "in" ? nbr?.routeMapIn : nbr?.routeMapOut) === map;
};

export const prefixListHas = (id: string, name: string, action: "permit" | "deny", network: string, len: number): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.prefixLists?.some((list) => list.name === name && list.entries.some((entry) => entry.action === action && entry.network === network && entry.len === len));

export const routeMapHas = (id: string, name: string, want: { action?: "permit" | "deny"; matchAcl?: string; matchPrefix?: string; nextHop?: string; localPref?: number; weight?: number; prepend?: number[] }): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.routeMaps?.some(
    (map) =>
      map.name === name &&
      map.entries.some(
        (entry) =>
          (!want.action || entry.action === want.action) &&
          (!want.matchAcl || !!entry.matchAcl?.includes(want.matchAcl)) &&
          (!want.matchPrefix || !!entry.matchPrefix?.includes(want.matchPrefix)) &&
          (!want.nextHop || !!entry.setNextHop?.includes(want.nextHop)) &&
          (want.localPref === undefined || entry.setLocalPref === want.localPref) &&
          (want.weight === undefined || entry.setWeight === want.weight) &&
          (!want.prepend || entry.setPrepend?.join(" ") === want.prepend.join(" "))
      )
  );

export const policyOn = (id: string, name: string, map: string): Check => (t) => ifc(t, id, name)?.policy === map;

/** A ping from id to ip succeeds and passes through hop (on a private copy). */
export const pathVia = (id: string, ip: string, hop: string): Check =>
  withProofs(
    (t) => {
      const copy = sandbox(t);
      if (!copy.devices[id]) return false;
      const result = ping(copy, copy.devices[id], ip);
      return result.ok && result.hops.includes(hop);
    },
    [{ device: id, target: () => ip }]
  );

export const aclEntry = (id: string, name: string, action: "permit" | "deny", src: string, wild: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.acls.some((acl) => acl.name === name && acl.entries.some((entry) => entry.action === action && entry.src?.addr === src && entry.src.wild === wild));

/* ---------- wireless (Catalyst 9800) ---------- */

const wlanOf = (t: Topology, id: string, profile: string) => dev(t, id)?.ios?.cfg.wireless?.wlans.find((wlan) => wlan.profile === profile);

/** An AP that has joined a controller. */
export const apJoined = (id: string): Check => (t) => dev(t, id)?.wireless?.kind === "ap" && !!(dev(t, id)!.wireless as { joined: boolean }).joined;

/** The controller's wireless management interface. */
export const wlcMgmtIs = (id: string, name: string): Check => (t) => dev(t, id)?.ios?.cfg.wireless?.mgmt?.toLowerCase() === name.toLowerCase();

/** A WLAN that exists with this SSID and ID, and is enabled. */
export const wlanUp = (id: string, profile: string, ssid: string, wlanId?: number): Check => (t) => {
  const wlan = wlanOf(t, id, profile);
  return !!wlan && wlan.ssid === ssid && !wlan.shutdown && (wlanId === undefined || wlan.id === wlanId);
};

/** A WLAN's Layer 2 security, with the key when there is one. */
export const wlanSecurity = (id: string, profile: string, mode: "open" | "wpa2-psk" | "wpa3-sae" | "wpa3-transition" | "wpa2-ent", key?: string): Check => (t) => {
  const wlan = wlanOf(t, id, profile);
  if (!wlan) return false;
  const open = !wlan.wpa || (!wlan.wpa2 && !wlan.wpa3);
  const keyOk = key === undefined || wlan.psk === key;
  switch (mode) {
    case "open":
      return open;
    case "wpa2-psk":
      return !open && wlan.wpa2 && !wlan.wpa3 && wlan.akmPsk && !wlan.akmDot1x && keyOk;
    case "wpa3-sae":
      return !open && wlan.wpa3 && !wlan.wpa2 && wlan.akmSae && !wlan.akmDot1x && wlan.pmf === "mandatory" && keyOk;
    case "wpa3-transition":
      return !open && wlan.wpa2 && wlan.wpa3 && wlan.akmPsk && wlan.akmSae && !wlan.akmDot1x && wlan.pmf === "optional" && keyOk;
    case "wpa2-ent":
      return !open && wlan.wpa2 && wlan.akmDot1x;
  }
};

/** A policy profile that's enabled and puts clients in this VLAN (by ID or name). */
export const policyVlanIs = (id: string, policy: string, vlanValue: string): Check => (t) => {
  const item = dev(t, id)?.ios?.cfg.wireless?.policies.find((entry) => entry.name === policy);
  return !!item && !item.shutdown && item.vlan.toLowerCase() === vlanValue.toLowerCase();
};

/** A policy tag that maps this WLAN to this policy profile. */
export const tagMaps = (id: string, tag: string, wlan: string, policy: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.wireless?.tags.find((entry) => entry.name === tag)?.maps.some((map) => map.wlan === wlan && map.policy === policy);

/** The AP (by device ID) has this policy tag on the controller. */
export const apTagIs = (wlcId: string, apId: string, tag: string): Check => (t) => {
  const mac = dev(t, apId)?.pc?.mac;
  return !!mac && dev(t, wlcId)?.ios?.cfg.wireless?.apTags[mac] === tag;
};

/** A Wi-Fi client associated (to this SSID, if given). */
export const wifiAssociated = (id: string, ssid?: string): Check => (t) => {
  const state = dev(t, id)?.wireless;
  return state?.kind === "client" && state.associated && (ssid === undefined || state.ssid === ssid);
};

/** A DHCP pool (by network) that hands out this controller address in option 43. */
export const option43Has = (id: string, network: string, ip: string): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.dhcpPools.some((pool) => pool.network === network && pool.option43?.includes(ip));

/** A local account with privilege 15 (what the 9800 web GUI needs). */
export const privilegedUser = (id: string, name: string): Check => (t) => !!dev(t, id)?.ios?.cfg.users.some((user) => user.name === name && user.privilege === 15 && !!(user.secret ?? user.password));

/** A WLAN that doesn't broadcast its SSID (clients must already know the name). */
export const wlanHidden = (id: string, profile: string): Check => (t) => wlanOf(t, id, profile)?.broadcast === false;

/** banner motd is set. */
export const bannerSet = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.bannerMotd?.trim();

/** exec-timeout on the console or VTY lines (minutes, seconds). */
export const execTimeoutIs = (id: string, line: "con" | "vty", minutes: number, seconds = 0): Check => (t) => {
  const value = dev(t, id)?.ios?.cfg[line].execTimeout;
  return !!value && value[0] === minutes && value[1] === seconds;
};

/** A local user with exactly this privilege level (1 when none is set). */
export const userPrivilegeIs = (id: string, name: string, level: number): Check => (t) => {
  const user = dev(t, id)?.ios?.cfg.users.find((item) => item.name === name);
  return !!user && (user.privilege ?? 1) === level;
};

/** logging synchronous on a line. */
export const loggingSync = (id: string, line: "con" | "vty"): Check => (t) => !!dev(t, id)?.ios?.cfg[line].loggingSync;

/** Device id can ping this IPv6 address. */
export const reaches6Ip = (id: string, ip: string): Check =>
  withProofs(
    (t) => {
      const copy = sandbox(t);
      const target = parse6(ip);
      return !!copy.devices[id] && target !== null && ping6(copy, copy.devices[id], target).ok;
    },
    [{ device: id, target: () => ip }]
  );

/** An IPv6 static route with this next hop and administrative distance (1 when none is given). */
export const ipv6RouteDist = (id: string, network: string, prefix: number, nextHop: string, distance: number): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.ipv6Routes?.some(
    (route) => parse6(route.network) === parse6(network) && route.prefix === prefix && !!route.nextHop && parse6(route.nextHop) === parse6(nextHop) && route.distance === distance
  );

/**
 * With interface name on device id shut down (on a private copy), the ping still works:
 * the configuration fails over by itself.
 */
export const survivesShut = (id: string, name: string, from: string, ip: string, v6 = false, reconverge = false): Check => (t) => {
  const copy = sandbox(t);
  const item = findIface(copy.devices[id], name);
  if (!item || !copy.devices[from]) return false;
  item.shutdown = true;
  // Dynamic protocols (BGP, OSPF) need to notice the shut link before the ping.
  if (reconverge) converge(copy, false);
  if (!v6) return ping(copy, copy.devices[from], ip).ok;
  const target = parse6(ip);
  return target !== null && ping6(copy, copy.devices[from], target).ok;
};

/** spanning-tree vlan N cost on a port. */
export const stpVlanCostIs = (id: string, name: string, vlan: number, cost: number): Check => (t) => ifc(t, id, name)?.switchport?.vlanCost?.[vlan] === cost;

/** neighbor X prefix-list NAME in|out under router bgp. */
export const bgpNeighborPrefixList = (id: string, peer: string, list: string, dir: "in" | "out"): Check => (t) => {
  const nbr = dev(t, id)?.ios?.cfg.bgp?.neighbors.find((item) => item.ip === peer);
  return (dir === "in" ? nbr?.prefixListIn : nbr?.prefixListOut) === list;
};

/** Device id can open a TCP connection (or get a UDP answer) on ip:port; the student must prove it (curl, telnet host port, ssh, nslookup). */
export const portReaches = (id: string, ip: string, port: number, proto: "tcp" | "udp" = "tcp"): Check =>
  withProofs(
    (t) => {
      const copy = sandbox(t);
      return !!copy.devices[id] && connect(copy, copy.devices[id], ip, proto, port).ok;
    },
    [{ device: id, target: () => `${proto}:${ip}:${port}` }]
  );

/** Device id can't open a connection to ip:port (no route, an ACL or access-class refuses it). */
export const portBlocked = (id: string, ip: string, port: number, proto: "tcp" | "udp" = "tcp"): Check => (t) => {
  const copy = sandbox(t);
  return !!copy.devices[id] && !connect(copy, copy.devices[id], ip, proto, port).ok;
};

/** An entry in a named or numbered ACL, as it appears in show running-config (e.g. "permit tcp any host 10.1.1.10 eq www"). */
export const aclHasLine = (id: string, name: string, line: string): Check => (t) => {
  const acl = dev(t, id)?.ios?.cfg.acls.find((item) => item.name === name);
  return !!acl && acl.entries.some((entry) => entryConfig(acl, entry) === line);
};

/** access-class on the VTY lines. */
export const accessClassIs = (id: string, acl: string): Check => (t) => dev(t, id)?.ios?.cfg.vty.accessClass === acl;

/** Static PAT (port forwarding): proto local:lport reachable as global:gport (global is an address or, with iface, that interface). */
export const natPortForward = (id: string, proto: "tcp" | "udp", local: string, localPort: number, globalPort: number, global?: { ip?: string; iface?: string }): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.nat?.statics.some(
    (item) =>
      item.proto === proto &&
      item.local === local &&
      item.localPort === localPort &&
      item.globalPort === globalPort &&
      (!global?.ip || item.global === global.ip) &&
      (!global?.iface || item.iface === global.iface)
  );

/** A dynamic NAT rule translating ACL acl through interface iface (PAT when overload). */
export const natInterfaceRule = (id: string, acl: string, iface: string, overload = true): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.nat?.dynamics.some((rule) => rule.acl === acl && rule.iface === iface && rule.overload === overload);

/** The OSPF cost an interface actually uses (ip ospf cost, bandwidth and the reference bandwidth all count). */
export const ospfIfCost = (id: string, name: string, cost: number): Check => (t) =>
  ospfInterfaces(t, 2).some((item) => item.dev.id === id && item.name === name && item.cost === cost);

/** auto-cost reference-bandwidth on every OSPF process of the router (100 when unset). */
export const ospfRefBw = (id: string, mbps: number): Check => (t) => {
  const processes = dev(t, id)?.ios?.cfg.ospf ?? [];
  return processes.length > 0 && processes.every((process) => (process.refBw ?? 100) === mbps);
};

/** default-information originate (optionally with always). */
export const ospfOriginates = (id: string, always?: boolean): Check => (t) =>
  !!dev(t, id)?.ios?.cfg.ospf.some((process) => process.defaultOriginate && (always === undefined || !!process.defaultAlways === always));

/** ip mtu on an interface (1500 when unset). */
export const ifaceMtu = (id: string, name: string, mtu: number): Check => (t) => (ifc(t, id, name)?.mtu ?? 1500) === mtu;

/** PortFast configured on the port itself. */
export const portfastOn = (id: string, name: string): Check => (t) => !!ifc(t, id, name)?.switchport?.portfast;

/** spanning-tree portfast default / spanning-tree portfast bpduguard default. */
export const portfastDefaults = (id: string, bpduGuard = false): Check => (t) => {
  const cfg = dev(t, id)?.ios?.cfg;
  return !!cfg?.portfastDefault && (!bpduGuard || !!cfg.bpduGuardDefault);
};

/** Device id resolves name through its DNS server; the student must prove it (nslookup or ping by name). */
export const resolves = (id: string, name: string, ip: string): Check =>
  withProofs(
    (t) => {
      const copy = sandbox(t);
      const found = copy.devices[id] ? resolve(copy, copy.devices[id], name) : null;
      return !!found?.ok && found.ip === ip;
    },
    [{ device: id, target: () => `dns:${name.toLowerCase()}` }]
  );

/** Device id can log in to an FTP server and list files in passive mode (control and data connections). */
export const ftpWorks = (id: string, ip: string): Check =>
  withProofs(
    (t) => {
      const copy = sandbox(t);
      const from = copy.devices[id];
      return !!from && connect(copy, from, ip, "tcp", 21).ok && connect(copy, from, ip, "tcp", 50001).ok;
    },
    [{ device: id, target: () => `ftp:${ip}` }]
  );

export const ftpBlocked = (id: string, ip: string): Check => (t) => {
  const copy = sandbox(t);
  const from = copy.devices[id];
  return !!from && !(connect(copy, from, ip, "tcp", 21).ok && connect(copy, from, ip, "tcp", 50001).ok);
};

/** ip host NAME ADDRESS on a router. */
export const hostEntry = (id: string, name: string, ip: string): Check => (t) => dev(t, id)?.ios?.cfg.hosts?.[name.toLowerCase()] === ip;

/** An ACL has exactly this many entries (remarks not counted). */
export const aclEntryCount = (id: string, name: string, count: number): Check => (t) =>
  (dev(t, id)?.ios?.cfg.acls.find((acl) => acl.name === name)?.entries.filter((entry) => entry.action !== "remark").length ?? -1) === count;

/** An ACL entry with this sequence number reads exactly like line. */
export const aclSeqIs = (id: string, name: string, seq: number, line: string): Check => (t) => {
  const acl = dev(t, id)?.ios?.cfg.acls.find((item) => item.name === name);
  const entry = acl?.entries.find((item) => item.seq === seq);
  return !!acl && !!entry && entryConfig(acl, entry) === line;
};

/** Port security on a port allows this PC's MAC as a static address. */
export const portSecStatic = (id: string, name: string, pcId: string): Check => (t) => {
  const ps = ifc(t, id, name)?.switchport?.security;
  const mac = dev(t, pcId)?.pc?.mac;
  return !!ps && !!mac && ps.staticMacs.includes(mac);
};

/** The VTY lines log in against local usernames (login local). */
export const vtyLoginLocal = (id: string): Check => (t) => dev(t, id)?.ios?.cfg.vty.login === "local";

/** No plain enable password is configured (only an enable secret). */
export const noEnablePassword = (id: string): Check => (t) => !!dev(t, id)?.ios && !dev(t, id)!.ios!.cfg.enablePassword;

/** service password-encryption is on. */
export const passwordEncryption = (id: string): Check => (t) => !!dev(t, id)?.ios?.cfg.servicePasswordEncryption;

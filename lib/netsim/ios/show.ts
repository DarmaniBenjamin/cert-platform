import { wirelessConfigLines } from "./wlc";
import type { Device, Iface, IosConfig, LineConfig, Topology } from "../types";
import { MODELS, routesPackets, supportsIsl, trunkEncap } from "../catalog";
import { entryConfig } from "../acl";
import { natConfigLines } from "../nat";
import { ipv6IfaceConfig, ipv6RouteConfig } from "../ipv6";
import { ospf6Config, ospfRangeText } from "../ospf";
import { bgpConfig } from "../bgp";
import { prefixListConfig, routeMapConfig } from "../policy";
import { servicesConfigLines } from "../services";
import { securityConfig } from "../portsec";
import {
  allowedVlans,
  cdpName,
  ifState,
  isTrunk,
  l3Ifaces,
  linkMode,
  lookup,
  peerOf,
  physUp,
  routingTable,
  shortName,
  trunkAllows,
} from "../net";
import {
  classfulPrefix,
  compressVlans,
  iosClock,
  ipToInt,
  maskToPrefix,
  hashSecret,
  type7,
  uptimeText,
} from "../util";

const RESERVED_VLANS = [
  { id: 1002, name: "fddi-default", type: "fddi", stp: "-" },
  { id: 1003, name: "token-ring-default", type: "tr", stp: "-" },
  { id: 1004, name: "fddinet-default", type: "fdnet", stp: "ieee" },
  { id: 1005, name: "trnet-default", type: "trnet", stp: "ibm" },
];

function enc(cfg: IosConfig, password: string) {
  return cfg.servicePasswordEncryption ? `7 ${type7(password)}` : password;
}

function lineBlock(cfg: IosConfig, line: LineConfig) {
  const out: string[] = [];
  if (line.execTimeout) out.push(` exec-timeout ${line.execTimeout[0]} ${line.execTimeout[1]}`);
  if (line.password) out.push(` password ${enc(cfg, line.password)}`);
  if (line.loggingSync) out.push(" logging synchronous");
  if (line.login === "password") out.push(" login");
  if (line.login === "local") out.push(" login local");
  if (line.accessClass) out.push(` access-class ${line.accessClass} in`);
  if (line.transportInput) out.push(` transport input ${line.transportInput}`);
  return out;
}

export function renderConfig(dev: Device, cfg: IosConfig): string[] {
  const ios = dev.ios!;
  const router = dev.kind === "router";
  const out: string[] = [];

  out.push(
    "!",
    `version ${MODELS[ios.modelId].iosVersion}`,
    `${cfg.services?.timestampsLog ? "" : "no "}service timestamps log datetime msec`,
    `${cfg.services?.timestampsDebug ? "" : "no "}service timestamps debug datetime msec`,
    cfg.servicePasswordEncryption ? "service password-encryption" : "no service password-encryption",
    "!",
    `hostname ${cfg.hostname}`,
    "!"
  );

  if (cfg.enableSecret) out.push(`enable secret ${cfg.enableSecretType ?? 5} ${hashSecret(cfg.enableSecret, cfg.enableSecretType)}`);
  if (cfg.enablePassword) out.push(`enable password ${enc(cfg, cfg.enablePassword)}`);
  if (cfg.enableSecret || cfg.enablePassword) out.push("!");

  if (router) out.push("!", "!", "ip cef", cfg.ipv6Routing ? "ipv6 cef" : "no ipv6 cef", "!");
  if (router && !cfg.ipRouting) out.push("no ip routing", "!");
  for (const [low, high] of cfg.dhcpExcluded) out.push(`ip dhcp excluded-address ${low}${high !== low ? ` ${high}` : ""}`);
  if (cfg.dhcpExcluded.length) out.push("!");
  for (const pool of cfg.dhcpPools) {
    out.push(`ip dhcp pool ${pool.name}`);
    if (pool.network) out.push(` network ${pool.network} ${pool.mask}`);
    if (pool.gateway) out.push(` default-router ${pool.gateway}`);
    if (pool.dns) out.push(` dns-server ${pool.dns}`);
    if (pool.option43?.length) out.push(` option 43 hex f1${(pool.option43.length * 4).toString(16).padStart(2, "0")}${pool.option43.map((ip) => ip.split(".").map((part) => Number(part).toString(16).padStart(2, "0")).join("")).join("")}`.replace(/(f1[0-9a-f]{2})([0-9a-f]+)/, (_, head: string, body: string) => `${head.slice(0, 4)}.${(body.match(/.{1,4}/g) ?? []).join(".")}`));
    if (pool.domain) out.push(` domain-name ${pool.domain}`);
    out.push("!");
  }
  if (ios.family === "l3switch" && cfg.ipRouting && ios.modelId !== "9800") out.push("ip routing", "!");
  if (cfg.snooping) {
    if (cfg.snooping.vlans.length) out.push(`ip dhcp snooping vlan ${cfg.snooping.vlans.join(",")}`);
    if (!cfg.snooping.option82) out.push("no ip dhcp snooping information option");
    if (cfg.snooping.enabled) out.push("ip dhcp snooping");
    if (cfg.snooping.dai.length) out.push(`ip arp inspection vlan ${cfg.snooping.dai.join(",")}`);
    out.push("!");
  }
  if (cfg.ipv6Routing) out.push("ipv6 unicast-routing", "!");

  for (const user of cfg.users) {
    const privilege = user.privilege !== undefined ? ` privilege ${user.privilege}` : "";
    if (user.secret) out.push(`username ${user.name}${privilege} secret ${user.type ?? 5} ${hashSecret(user.secret, user.type)}`);
    else out.push(`username ${user.name}${privilege} password ${cfg.servicePasswordEncryption ? `7 ${type7(user.password ?? "")}` : `0 ${user.password ?? ""}`}`);
  }
  if (cfg.users.length) out.push("!");

  if (router) out.push(`license udi pid ${ios.model} sn ${ios.serial}`, "!");

  if (!cfg.domainLookup) out.push("no ip domain-lookup");
  if (cfg.domainName) out.push(`ip domain-name ${cfg.domainName}`);
  for (const [name, ip] of Object.entries(cfg.hosts ?? {})) out.push(`ip host ${name} ${ip}`);
  if (cfg.dnsServer) out.push("ip dns server");
  if (cfg.sshVersion) out.push(`ip ssh version ${cfg.sshVersion}`);
  if (cfg.cdpRun === false) out.push("no cdp run");
  if (cfg.lldpRun) out.push("lldp run");
  out.push("!", `spanning-tree mode ${cfg.stpMode ?? "pvst"}`);
  if (cfg.portfastDefault) out.push("spanning-tree portfast default");
  if (cfg.bpduGuardDefault) out.push("spanning-tree portfast bpduguard default");
  if (!router) out.push("spanning-tree extend system-id");
  if (cfg.mst) {
    out.push("!", "spanning-tree mst configuration");
    if (cfg.mst.name) out.push(` name ${cfg.mst.name}`);
    if (cfg.mst.revision) out.push(` revision ${cfg.mst.revision}`);
    for (const [id, vlans] of Object.entries(cfg.mst.instances).sort((a, b) => Number(a[0]) - Number(b[0]))) {
      if (vlans.length) out.push(` instance ${id} vlan ${compressVlans(vlans).replace(/,/g, ", ")}`);
    }
  }
  // Instances with the same priority are written as one range, as IOS does ("spanning-tree mst 0-1 priority 24576").
  const byPriority = new Map<number, number[]>();
  for (const [id, priority] of Object.entries(cfg.mstPriority ?? {})) byPriority.set(priority, [...(byPriority.get(priority) ?? []), Number(id)]);
  const mstLines = [...byPriority].map(([priority, ids]) => ({ first: Math.min(...ids), line: `spanning-tree mst ${compressVlans(ids)} priority ${priority}` }));
  if (mstLines.length) out.push("!", ...mstLines.sort((a, b) => a.first - b.first).map((item) => item.line));
  // VLANs with the same priority share one line, as on IOS ("spanning-tree vlan 1,10 priority 24576").
  const vlanPriority = new Map<number, number[]>();
  for (const [vlan, priority] of Object.entries(cfg.stpPriority ?? {})) vlanPriority.set(priority, [...(vlanPriority.get(priority) ?? []), Number(vlan)]);
  const vlanLines = [...vlanPriority].map(([priority, vlans]) => ({ first: Math.min(...vlans), line: `spanning-tree vlan ${compressVlans(vlans)} priority ${priority}` }));
  out.push(...vlanLines.sort((a, b) => a.first - b.first).map((item) => item.line));
  if (cfg.poLoadBalance) out.push(`port-channel load-balance ${cfg.poLoadBalance}`);
  out.push("!");

  for (const ifc of cfg.ifaces) {
    out.push(`interface ${ifc.name}`);
    if (ifc.description) out.push(` description ${ifc.description}`);
    if (ifc.bandwidthCfg) out.push(` bandwidth ${ifc.bandwidthCfg}`);
    if (ifc.mtu) out.push(` ip mtu ${ifc.mtu}`);

    if (ifc.switchport) {
      const sp = ifc.switchport;
      if (sp.encap && dev.ios?.modelId === "3560") out.push(` switchport trunk encapsulation ${sp.encap}`);
      if (sp.accessVlan !== 1) out.push(` switchport access vlan ${sp.accessVlan}`);
      if (sp.nativeVlan !== 1) out.push(` switchport trunk native vlan ${sp.nativeVlan}`);
      if (sp.allowed !== "all") out.push(` switchport trunk allowed vlan ${sp.allowed}`);
      if (sp.mode === "access" || sp.mode === "trunk") out.push(` switchport mode ${sp.mode}`);
      if (sp.voiceVlan) out.push(` switchport voice vlan ${sp.voiceVlan}`);
      if (sp.mode === "dynamic desirable") out.push(" switchport mode dynamic desirable");
      if (sp.nonegotiate) out.push(" switchport nonegotiate");
      if (ifc.duplex !== "auto") out.push(` duplex ${ifc.duplex}`);
      if (ifc.speed !== "auto") out.push(` speed ${ifc.speed}`);
      if (ifc.channel) out.push(` channel-group ${ifc.channel.group} mode ${ifc.channel.mode}`);
      if (sp.security) out.push(...securityConfig(sp.security));
      if (sp.snoopTrust) out.push(" ip dhcp snooping trust");
      if (sp.snoopRate) out.push(` ip dhcp snooping limit rate ${sp.snoopRate}`);
      if (sp.daiTrust) out.push(" ip arp inspection trust");
      if (sp.portfast) out.push(sp.portfastTrunk ? " spanning-tree portfast trunk" : " spanning-tree portfast");
      if (sp.bpduGuard) out.push(" spanning-tree bpduguard enable");
      if (sp.bpduFilter) out.push(" spanning-tree bpdufilter enable");
      if (sp.guard) out.push(` spanning-tree guard ${sp.guard}`);
      if (sp.stpCost) out.push(` spanning-tree cost ${sp.stpCost}`);
      if (sp.stpPriority !== undefined) out.push(` spanning-tree port-priority ${sp.stpPriority}`);
      for (const [id, cost] of Object.entries(sp.vlanCost ?? {})) out.push(` spanning-tree vlan ${id} cost ${cost}`);
      for (const [id, cost] of Object.entries(sp.mstCost ?? {})) out.push(` spanning-tree mst ${id} cost ${cost}`);
      for (const [id, priority] of Object.entries(sp.mstPriority ?? {})) out.push(` spanning-tree mst ${id} port-priority ${priority}`);
    } else {
      if (dev.kind === "switch" && ifc.kind === "ethernet") out.push(" no switchport");
      if (ifc.kind === "subif" && ifc.dot1q !== undefined) out.push(` encapsulation dot1Q ${ifc.dot1q}${ifc.dot1qNative ? " native" : ""}`);
      if (ifc.dhcpClient) out.push(" ip address dhcp");
      else if (ifc.ip && ifc.mask) out.push(` ip address ${ifc.ip} ${ifc.mask}`);
      else out.push(" no ip address");
      out.push(...ipv6IfaceConfig(ifc));
      for (const helper of ifc.helpers ?? []) out.push(` ip helper-address ${helper}`);
      if (ifc.nat) out.push(` ip nat ${ifc.nat}`);
      if (ifc.aclIn) out.push(` ip access-group ${ifc.aclIn} in`);
      if (ifc.aclOut) out.push(` ip access-group ${ifc.aclOut} out`);
      if (ifc.ospfArea) out.push(` ip ospf ${ifc.ospfArea.pid} area ${ifc.ospfArea.area}`);
      if (ifc.ospfCost) out.push(` ip ospf cost ${ifc.ospfCost}`);
      if (ifc.ospfPriority !== undefined) out.push(` ip ospf priority ${ifc.ospfPriority}`);
      if (ifc.ospfNetwork) out.push(` ip ospf network ${ifc.ospfNetwork}`);
      if (ifc.ospfHello !== undefined) out.push(` ip ospf hello-interval ${ifc.ospfHello}`);
      if (ifc.ospfDead !== undefined) out.push(` ip ospf dead-interval ${ifc.ospfDead}`);
      if (ifc.policy) out.push(` ip policy route-map ${ifc.policy}`);
      if (ifc.ospf6) out.push(` ipv6 ospf ${ifc.ospf6.pid} area ${ifc.ospf6.area}`);
      if (ifc.ospf6Cost) out.push(` ipv6 ospf cost ${ifc.ospf6Cost}`);
      if (ifc.hsrpVersion === 2) out.push(" standby version 2");
      for (const group of ifc.hsrp ?? []) {
        const id = group.group === 0 ? "" : `${group.group} `;
        if (group.ip) out.push(` standby ${id}ip ${group.ip}`);
        if (group.priority !== 100) out.push(` standby ${id}priority ${group.priority}`);
        if (group.preempt) out.push(` standby ${id}preempt`);
      }
      if (router && ifc.kind === "ethernet") {
        if (ios.modelId === "4331") out.push(" negotiation auto");
        else out.push(` duplex ${ifc.duplex}`, ` speed ${ifc.speed}`);
      }
    }

    if (ifc.cdp === false) out.push(" no cdp enable");
    if (ifc.lldpTx === false) out.push(" no lldp transmit");
    if (ifc.lldpRx === false) out.push(" no lldp receive");
    if (ifc.shutdown) out.push(" shutdown");
    out.push("!");
  }

  for (const ospf of cfg.ospf) {
    out.push(`router ospf ${ospf.pid}`);
    if (ospf.routerId) out.push(` router-id ${ospf.routerId}`);
    out.push(" log-adjacency-changes");
    if (ospf.refBw) out.push(` auto-cost reference-bandwidth ${ospf.refBw}`);
    for (const range of ospf.ranges ?? []) out.push(` area ${range.area} range ${ospfRangeText(range)}${range.advertise ? "" : " not-advertise"}`);
    for (const filter of ospf.filters ?? []) out.push(` area ${filter.area} filter-list prefix ${filter.list} ${filter.dir}`);
    if (ospf.passiveDefault) {
      out.push(" passive-interface default");
      for (const name of ospf.nonPassive ?? []) out.push(` no passive-interface ${name}`);
    } else for (const passive of ospf.passive) out.push(` passive-interface ${passive}`);
    for (const net of ospf.networks) out.push(` network ${net.address} ${net.wildcard} area ${net.area}`);
    if (ospf.defaultOriginate) out.push(` default-information originate${ospf.defaultAlways ? " always" : ""}`);
    if (ospf.distributeIn) out.push(` distribute-list prefix ${ospf.distributeIn} in`);
    out.push("!");
  }
  out.push(...ospf6Config(cfg));
  out.push(...bgpConfig(cfg));

  if (!router && cfg.defaultGateway) out.push(`ip default-gateway ${cfg.defaultGateway}`);
  out.push(...natConfigLines(cfg));
  out.push("ip classless");
  for (const route of cfg.routes) {
    const target = route.exitIface && route.nextHop
      ? `${route.exitIface} ${route.nextHop}`
      : route.exitIface ?? route.nextHop;
    out.push(`ip route ${route.network} ${route.mask} ${target}${route.distance !== 1 ? ` ${route.distance}` : ""}`);
  }
  for (const route of cfg.ipv6Routes ?? []) out.push(ipv6RouteConfig(route));
  out.push("!");
  for (const acl of cfg.acls) {
    if (acl.numbered) {
      for (const entry of acl.entries) out.push(`access-list ${acl.name} ${entryConfig(acl, entry)}`);
    } else {
      out.push(`ip access-list ${acl.kind} ${acl.name}`);
      for (const entry of acl.entries) out.push(` ${entryConfig(acl, entry)}`);
    }
  }
  if (cfg.acls.length) out.push("!");
  out.push(...prefixListConfig(cfg));
  out.push(...routeMapConfig(cfg));
  out.push(...servicesConfigLines(cfg));
  out.push(...wirelessConfigLines(dev));
  if (router) out.push("ip flow-export version 9", "!");

  if (cfg.bannerMotd !== undefined) {
    const lines = `banner motd ^C${cfg.bannerMotd}^C`.split("\n");
    out.push(...lines, "!");
  }

  out.push("!", "line con 0", ...lineBlock(cfg, cfg.con), "!");
  if (router) out.push("line aux 0", "!");

  const vtyLines = lineBlock(cfg, cfg.vty);
  out.push("line vty 0 4", ...vtyLines);
  if (!router || cfg.vtyLast > 4) {
    out.push("line vty 5 15", ...(cfg.vtyLast > 4 ? vtyLines : [" login"]));
  }
  out.push("!", "!", "end");
  return out;
}

export function showRunning(dev: Device) {
  const lines = renderConfig(dev, dev.ios!.cfg);
  const bytes = lines.join("\n").length + 1;
  return ["Building configuration...", "", `Current configuration : ${bytes} bytes`, ...lines, ""];
}

export function showRunningInterface(dev: Device, name: string) {
  const lines = renderConfig(dev, dev.ios!.cfg);
  const start = lines.indexOf(`interface ${name}`);
  if (start < 0) return [];
  let end = start + 1;
  while (end < lines.length && lines[end].startsWith(" ")) end++;
  const body = [...lines.slice(start, end), "end"];
  return ["Building configuration...", "", `Current configuration : ${body.join("\n").length + 1} bytes`, "!", ...body, ""];
}

export function showStartup(dev: Device) {
  const startup = dev.ios!.startup;
  if (!startup) return ["startup-config is not present"];
  const lines = renderConfig(dev, startup);
  return [`Using ${lines.join("\n").length + 1} bytes`, ...lines, ""];
}

export function showIpIntBrief(t: Topology, dev: Device) {
  const out = ["Interface              IP-Address      OK? Method Status                Protocol"];
  for (const ifc of dev.ios!.cfg.ifaces) {
    const state = ifState(t, dev, ifc);
    out.push(
      `${ifc.name.padEnd(22)} ${(ifc.ip ?? "unassigned").padEnd(15)} YES ${ifc.method.padEnd(6)} ${state.status.padEnd(21)} ${state.protocol}`
    );
  }
  return out;
}

/** show interfaces description: one line per interface with its status and description. */
export function showInterfacesDescription(t: Topology, dev: Device) {
  const out = ["Interface                      Status         Protocol Description"];
  for (const ifc of dev.ios!.cfg.ifaces) {
    const state = ifState(t, dev, ifc);
    const status = state.status === "administratively down" ? "admin down" : state.status;
    out.push(`${shortIf(ifc.name).padEnd(30)} ${status.padEnd(14)} ${state.protocol.padEnd(8)} ${ifc.description ?? ""}`.trimEnd());
  }
  return out;
}

function shortIf(name: string) {
  return name
    .replace(/^GigabitEthernet/, "Gi")
    .replace(/^FastEthernet/, "Fa")
    .replace(/^Loopback/, "Lo")
    .replace(/^Port-channel/, "Po")
    .replace(/^Vlan/, "Vl");
}

function hardwareLine(dev: Device, ifc: Iface) {
  if (ifc.kind === "loopback") return "  Hardware is Loopback";
  if (ifc.kind === "svi") return `  Hardware is CPU Interface, address is ${ifc.mac} (bia ${ifc.mac})`;
  return `  Hardware is ${ifc.hardware}, address is ${ifc.mac} (bia ${ifc.mac})`;
}

export function showInterface(t: Topology, dev: Device, ifc: Iface) {
  const state = ifState(t, dev, ifc);
  let suffix = "";
  if (dev.kind === "switch" && ifc.kind === "ethernet") {
    suffix = ifc.errDisabled ? " (err-disabled)" : state.status === "up" ? " (connected)" : state.status === "down" ? " (notconnect)" : " (disabled)";
  }

  const out = [`${ifc.name} is ${state.status}, line protocol is ${state.protocol}${suffix}`, hardwareLine(dev, ifc)];
  if (ifc.description) out.push(`  Description: ${ifc.description}`);
  if (ifc.ip && ifc.mask) out.push(`  Internet address is ${ifc.ip}/${maskToPrefix(ifc.mask)}`);

  const delay = ifc.kind === "loopback" ? 5000 : ifc.bandwidth >= 1000000 ? 10 : 100;
  out.push(
    `  MTU ${ifc.kind === "loopback" ? 1514 : 1500} bytes, BW ${ifc.bandwidth} Kbit/sec, DLY ${delay} usec,`,
    "     reliability 255/255, txload 1/255, rxload 1/255",
    `  Encapsulation ${ifc.kind === "loopback" ? "LOOPBACK" : "ARPA"}, loopback not set`
  );

  if (ifc.kind === "ethernet") {
    out.push("  Keepalive set (10 sec)");
    const mode = linkMode(t, dev, ifc);
    if (state.status === "up" && mode) {
      const speed = String(mode.speed);
      const duplex = mode.duplex === "half" ? "Half" : "Full";
      out.push(dev.kind === "router"
        ? `  ${duplex} Duplex, ${speed === "1000" ? "1Gbps" : `${speed}Mbps`}, media type is RJ45`
        : `  ${duplex}-duplex, ${speed}Mb/s`);
    } else {
      out.push(dev.kind === "router" ? "  Auto Duplex, Auto Speed, media type is RJ45" : "  Auto-duplex, Auto-speed");
    }
    out.push("  output flow-control is unsupported, input flow-control is unsupported");
  }

  out.push(
    "  ARP type: ARPA, ARP Timeout 04:00:00",
    "  Last input never, output never, output hang never",
    '  Last clearing of "show interface" counters never',
    "  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: 0",
    "  Queueing strategy: fifo",
    "  Output queue: 0/40 (size/max)",
    "  5 minute input rate 0 bits/sec, 0 packets/sec",
    "  5 minute output rate 0 bits/sec, 0 packets/sec",
    "     0 packets input, 0 bytes, 0 no buffer",
    "     Received 0 broadcasts (0 IP multicasts)",
    ...errorCounters(t, dev, ifc, state.status === "up"),
    "     0 lost carrier, 0 no carrier, 0 pause output",
    "     0 output buffer failures, 0 output buffers swapped out"
  );
  return out;
}

/**
 * Error counters. A duplex mismatch is the classic CCNA case: the half-duplex
 * end counts late collisions, the full-duplex end counts runts and CRC errors.
 */
function errorCounters(t: Topology, dev: Device, ifc: Iface, up: boolean) {
  const mode = up && ifc.kind === "ethernet" ? linkMode(t, dev, ifc) : null;
  const half = mode?.mismatch && mode.duplex === "half";
  const full = mode?.mismatch && mode.duplex === "full";
  const runts = full ? 187 : 0;
  const crc = full ? 412 : 0;
  const late = half ? 96 : 0;
  const collisions = half ? 233 : 0;
  return [
    `     ${runts} runts, 0 giants, 0 throttles`,
    `     ${runts + crc} input errors, ${crc} CRC, ${full ? 64 : 0} frame, 0 overrun, 0 ignored, 0 abort`,
    "     0 watchdog, 0 multicast, 0 pause input",
    "     0 packets output, 0 bytes, 0 underruns",
    `     ${late} output errors, ${collisions} collisions, 1 interface resets`,
    "     0 unknown protocol drops",
    `     0 babbles, ${late} late collision, ${half ? 41 : 0} deferred`,
  ];
}

export function showInterfacesStatus(t: Topology, dev: Device) {
  const out = ["Port      Name               Status       Vlan       Duplex  Speed Type"];
  for (const ifc of dev.ios!.cfg.ifaces.filter((item) => item.kind === "ethernet" || item.kind === "portchannel")) {
    const state = ifState(t, dev, ifc);
    const status = ifc.errDisabled ? "err-disabled" : state.status === "up" ? "connected" : state.status === "down" ? "notconnect" : "disabled";
    const vlan = !ifc.switchport ? "routed" : isTrunk(ifc) ? "trunk" : String(ifc.switchport.accessVlan);
    const gig = ifc.name.startsWith("Gigabit");
    const up = state.status === "up";
    const mode = up && ifc.kind === "ethernet" ? linkMode(t, dev, ifc) : null;
    const duplex = ifc.duplex !== "auto" ? ifc.duplex : mode ? `a-${mode.duplex}` : up ? "a-full" : "auto";
    const speed = ifc.speed !== "auto" ? ifc.speed : mode ? `a-${mode.speed}` : up ? (gig ? "a-1000" : "a-100") : "auto";
    const type = ifc.kind === "portchannel" ? "" : dev.ios!.family === "l3switch" ? "10/100/1000BaseTX" : gig ? "10/100/1000BaseTX" : "10/100BaseTX";
    out.push(
      `${shortName(ifc.name).padEnd(10)}${(ifc.description ?? "").slice(0, 18).padEnd(19)}${status.padEnd(13)}${vlan.padEnd(11)}${duplex.padStart(6)}${speed.padStart(7)} ${type}`
    );
  }
  return out;
}

export function showInterfacesTrunk(t: Topology, dev: Device) {
  const trunks = dev.ios!.cfg.ifaces.filter(
    (ifc) =>
      isTrunk(ifc) &&
      ((ifc.kind === "ethernet" && ifc.chFlag !== "P" && physUp(t, dev, ifc)) || (ifc.kind === "portchannel" && ifState(t, dev, ifc).protocol === "up"))
  );
  if (!trunks.length) return [];

  const existing = dev.ios!.cfg.vlans.map((vlan) => vlan.id).filter((id) => id < 1002);
  const out = ["Port        Mode         Encapsulation  Status        Native vlan"];
  for (const ifc of trunks) {
    const sp = ifc.switchport!;
    const mode = sp.mode === "trunk" ? "on" : sp.mode === "dynamic desirable" ? "desirable" : "auto";
    const oper = sp.encapOper === "isl" ? "isl" : "802.1q";
    // "n-" marks an encapsulation that was negotiated rather than set.
    const negotiated = supportsIsl(dev) ? !sp.encap : sp.mode !== "trunk";
    const encap = `${negotiated ? "n-" : ""}${oper}`;
    out.push(`${shortName(ifc.name).padEnd(12)}${mode.padEnd(13)}${encap.padEnd(15)}${"trunking".padEnd(14)}${sp.nativeVlan}`);
  }
  out.push("", "Port        Vlans allowed on trunk");
  for (const ifc of trunks) {
    const allowed = allowedVlans(ifc.switchport!.allowed);
    out.push(`${shortName(ifc.name).padEnd(12)}${allowed === "all" ? "1-4094" : compressVlans(allowed)}`);
  }
  out.push("", "Port        Vlans allowed and active in management domain");
  for (const ifc of trunks) {
    const allowed = allowedVlans(ifc.switchport!.allowed);
    out.push(`${shortName(ifc.name).padEnd(12)}${compressVlans(existing.filter((id) => allowed === "all" || allowed.includes(id)))}`);
  }
  out.push("", "Port        Vlans in spanning tree forwarding state and not pruned");
  for (const ifc of trunks) {
    const forwarding = existing.filter((id) => trunkAllows(ifc, id) && (dev.stp?.[id]?.ports[ifc.name]?.state ?? "FWD") === "FWD");
    out.push(`${shortName(ifc.name).padEnd(12)}${forwarding.length ? compressVlans(forwarding) : "none"}`);
  }
  return out;
}

function vlanRows(dev: Device) {
  const cfg = dev.ios!.cfg;
  const rows: string[] = [];
  const all = [...cfg.vlans].sort((a, b) => a.id - b.id);

  for (const vlan of all) {
    const ports = cfg.ifaces
      .filter((ifc) => ifc.kind === "ethernet" && !isTrunk(ifc) && (ifc.switchport?.accessVlan === vlan.id || ifc.switchport?.voiceVlan === vlan.id))
      .map((ifc) => shortName(ifc.name));
    const chunks: string[] = [];
    for (let index = 0; index < ports.length; index += 4) chunks.push(ports.slice(index, index + 4).join(", "));
    const status = vlan.id >= 1002 ? "act/unsup" : "active";
    const comma = (index: number) => (index < chunks.length - 1 ? "," : "");
    rows.push(`${String(vlan.id).padEnd(5)}${vlan.name.padEnd(33)}${status.padEnd(10)}${chunks[0] ?? ""}${comma(0)}`);
    chunks.slice(1).forEach((chunk, index) => rows.push(`${"".padEnd(48)}${chunk}${comma(index + 1)}`));
  }

  return rows;
}

export function showVlan(dev: Device, brief: boolean) {
  const out = [
    "",
    "VLAN Name                             Status    Ports",
    "---- -------------------------------- --------- -------------------------------",
    ...vlanRows(dev),
  ];
  if (brief) return out;

  out.push(
    "",
    "VLAN Type  SAID       MTU   Parent RingNo BridgeNo Stp  BrdgMode Trans1 Trans2",
    "---- ----- ---------- ----- ------ ------ -------- ---- -------- ------ ------"
  );
  for (const vlan of [...dev.ios!.cfg.vlans].sort((a, b) => a.id - b.id)) {
    const reserved = RESERVED_VLANS.find((item) => item.id === vlan.id);
    out.push(
      `${String(vlan.id).padEnd(5)}${(reserved?.type ?? "enet").padEnd(6)}${String(100000 + vlan.id).padEnd(11)}1500  -      -      -        ${(reserved?.stp ?? "-").padEnd(5)}-        0      0`
    );
  }
  out.push(
    "",
    "Remote SPAN VLANs",
    "------------------------------------------------------------------------------",
    "",
    "",
    "Primary Secondary Type              Ports",
    "------- --------- ----------------- ------------------------------------------",
    ""
  );
  return out;
}

/** show mac address-table [dynamic | static | address H.H.H | interface X | vlan N]: the table, optionally filtered. */
export function showMacTable(dev: Device, filter: { type?: "dynamic" | "static"; mac?: string; port?: string; vlan?: number } = {}) {
  const out = [
    "          Mac Address Table",
    "-------------------------------------------",
    "",
    "Vlan    Mac Address       Type        Ports",
    "----    -----------       --------    -----",
  ];
  // The simulator only learns dynamic entries, so a static filter shows an empty table.
  const mac = filter.mac?.toLowerCase();
  const entries = [...dev.macTable]
    .filter(() => filter.type !== "static")
    .filter((entry) => !mac || entry.mac.toLowerCase() === mac)
    .filter((entry) => !filter.port || entry.port.toLowerCase() === filter.port.toLowerCase())
    .filter((entry) => filter.vlan === undefined || entry.vlan === filter.vlan)
    .sort((a, b) => a.vlan - b.vlan || a.mac.localeCompare(b.mac));
  for (const entry of entries) out.push(`${String(entry.vlan).padStart(4)}    ${entry.mac}    DYNAMIC     ${entry.port}`);
  out.push(`Total Mac Addresses for this criterion: ${entries.length}`, "");
  return out;
}

/** show mac address-table count: learned addresses per VLAN. */
export function showMacCount(dev: Device) {
  const vlans = [...new Set([1, ...dev.macTable.map((entry) => entry.vlan)])].sort((a, b) => a - b);
  const out: string[] = [];
  for (const vlan of vlans) {
    const count = dev.macTable.filter((entry) => entry.vlan === vlan).length;
    out.push(
      `Mac Entries for Vlan ${vlan}:`,
      "---------------------------",
      `Dynamic Address Count  : ${count}`,
      "Static  Address Count  : 0",
      `Total Mac Addresses    : ${count}`,
      ""
    );
  }
  out.push(`Total Mac Address Space Available: ${8192 - dev.macTable.length}`, "");
  return out;
}

/** show mac address-table aging-time: the default 300 seconds. */
export function showMacAging() {
  return ["Global Aging Time:  300", "Vlan    Aging Time", "----    ----------", ""];
}

export function showArp(t: Topology, dev: Device) {
  const out = ["Protocol  Address          Age (min)  Hardware Addr   Type   Interface"];
  const rows: { ip: string; line: string }[] = [];
  const ifaces = l3Ifaces(t, dev);

  for (const ifc of ifaces) {
    rows.push({ ip: ifc.ip, line: `Internet  ${ifc.ip.padEnd(17)}${"-".padStart(9)}   ${ifc.mac}  ARPA   ${ifc.name}` });
  }
  for (const [ip, mac] of Object.entries(dev.arp)) {
    const ifc = ifaces.find((item) => {
      const prefix = maskToPrefix(item.mask) ?? 32;
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      return ((ipToInt(item.ip) & mask) >>> 0) === ((ipToInt(ip) & mask) >>> 0);
    });
    if (!ifc || rows.some((row) => row.ip === ip)) continue;
    rows.push({ ip, line: `Internet  ${ip.padEnd(17)}${"0".padStart(9)}   ${mac}  ARPA   ${ifc.name}` });
  }

  rows.sort((a, b) => ipToInt(a.ip) - ipToInt(b.ip));
  return [...out, ...rows.map((row) => row.line)];
}

/** show ip route A.B.C.D: the route the router would use for that address. */
export function showRouteEntry(t: Topology, dev: Device, address: string) {
  if (!routesPackets(dev)) return ["% Network not in table"];
  const route = lookup(routingTable(t, dev), address);
  if (!route) return ["% Network not in table"];
  const source =
    route.code === "C" || route.code === "L"
      ? `Known via "connected", distance 0, metric 0 (connected, via interface)`
      : route.code === "B"
        ? `Known via "bgp ${dev.ios!.cfg.bgp?.asn ?? 0}", distance ${route.distance}, metric ${route.metric ?? 0}${route.distance === 20 ? "" : ", type internal"}`
      : route.code.startsWith("O")
        ? `Known via "ospf ${dev.ios!.cfg.ospf[0]?.pid ?? 1}", distance ${route.distance}, metric ${route.metric ?? 0}${route.code === "O IA" ? ", type inter area" : route.code === "O" ? ", type intra area" : ""}`
        : `Known via "static", distance ${route.distance}, metric 0${route.prefix === 0 ? ", candidate default path" : ""}`;
  const out = [`Routing entry for ${route.network}/${route.prefix}${route.prefix === 0 ? ", supernet" : ""}`, `  ${source}`];
  if (route.code.startsWith("O")) out.push(`  Last update from ${route.nextHop} on ${route.iface}, 00:01:12 ago`);
  out.push("  Routing Descriptor Blocks:");
  if (route.iface === "Null0") out.push("  * directly connected, via Null0", `      Route metric is ${route.metric ?? 0}, traffic share count is 1`);
  else if (route.nextHop) out.push(`  * ${route.nextHop}${route.iface ? `, via ${route.iface}` : ""}`, `      Route metric is ${route.metric ?? 0}, traffic share count is 1`);
  else out.push(`  * directly connected, via ${route.iface}`, "      Route metric is 0, traffic share count is 1");
  out.push("");
  return out;
}

export function showIpRoute(t: Topology, dev: Device, filter?: "connected" | "static" | "ospf" | "bgp") {
  const cfg = dev.ios!.cfg;

  if (!routesPackets(dev)) {
    return [
      cfg.defaultGateway ? `Default gateway is ${cfg.defaultGateway}` : "Default gateway is not set",
      "",
      "Host               Gateway           Last Use    Total Uses  Interface",
      "ICMP redirect cache is empty",
    ];
  }

  const keep = (code: string) =>
    !filter || (filter === "connected" ? code === "C" || code === "L" : filter === "static" ? code.startsWith("S") : filter === "bgp" ? code === "B" : code.startsWith("O"));
  const table = routingTable(t, dev).filter((entry) => keep(entry.code));
  const defaultRoute = table.find((entry) => entry.prefix === 0);
  const out = [
    "Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP",
    "       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area",
    "       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2",
    "       E1 - OSPF external type 1, E2 - OSPF external type 2, E - EGP",
    "       i - IS-IS, L1 - IS-IS level-1, L2 - IS-IS level-2, ia - IS-IS inter area",
    "       * - candidate default, U - per-user static route, o - ODR",
    "       P - periodic downloaded static route",
    "",
    defaultRoute
      ? `Gateway of last resort is ${defaultRoute.nextHop ?? "0.0.0.0"} to network 0.0.0.0`
      : "Gateway of last resort is not set",
    "",
  ];

  const describe = (entry: (typeof table)[number]) => {
    if (entry.code === "C" || entry.code === "L") return `is directly connected, ${entry.iface}`;
    if (entry.iface === "Null0") return `is a summary, 00:0${(entry.metric ?? 0) % 6}:${String(12 + (entry.prefix * 7) % 47).padStart(2, "0")}, Null0`;
    if (entry.code === "B") return `[${entry.distance}/${entry.metric ?? 0}] via ${entry.nextHop}, 00:0${entry.prefix % 6}:${String(20 + (entry.prefix * 3) % 39).padStart(2, "0")}`;
    if (entry.code.startsWith("O")) return `[${entry.distance}/${entry.metric ?? 0}] via ${entry.nextHop}, 00:0${(entry.metric ?? 0) % 6}:${String(12 + (entry.prefix * 7) % 47).padStart(2, "0")}, ${entry.iface}`;
    if (entry.nextHop) return `[${entry.distance}/0] via ${entry.nextHop}`;
    return `is directly connected, ${entry.iface}`;
  };

  const groups = new Map<string, typeof table>();
  for (const entry of table) {
    if (entry.prefix === 0) continue;
    const major = classfulPrefix(entry.network);
    const majorMask = (0xffffffff << (32 - major)) >>> 0;
    const key = String((ipToInt(entry.network) & majorMask) >>> 0) + "/" + major;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  if (defaultRoute) out.push(`${defaultRoute.code.padEnd(6)}0.0.0.0/0 ${describe(defaultRoute)}`);

  const sortedKeys = [...groups.keys()].sort((a, b) => Number(a.split("/")[0]) - Number(b.split("/")[0]));
  for (const key of sortedKeys) {
    const entries = groups.get(key)!.sort((a, b) => ipToInt(a.network) - ipToInt(b.network) || a.prefix - b.prefix);
    const major = Number(key.split("/")[1]);
    const majorNet = [24, 16, 8, 0].map((shift) => (Number(key.split("/")[0]) >>> shift) & 255).join(".");

    if (entries.length === 1 && entries[0].prefix === major) {
      out.push(`${entries[0].code.padEnd(6)}${entries[0].network}/${entries[0].prefix} ${describe(entries[0])}`);
      continue;
    }

    const masks = new Set(entries.map((entry) => entry.prefix));
    if (masks.size > 1) {
      out.push(`      ${majorNet}/${major} is variably subnetted, ${entries.length} subnets, ${masks.size} masks`);
    } else {
      out.push(`      ${majorNet}/${entries[0].prefix} is subnetted, ${entries.length} subnets`);
    }
    for (const entry of entries) {
      out.push(`${entry.code.padEnd(9)}${entry.network}/${entry.prefix} ${describe(entry)}`);
    }
  }

  return out;
}

export function showVersion(t: Topology, dev: Device, now: number) {
  return MODELS[dev.ios!.modelId].version(dev, uptimeText(now - dev.bootedAt));
}

const cdpOn = (dev: Device, ifc: Iface) => dev.ios!.cfg.cdpRun !== false && ifc.cdp !== false;

/** Neighbors heard on cabled, up Ethernet ports (CDP, or LLDP with the given test). */
function discovered(t: Topology, dev: Device, hears: (local: Iface, peerDev: Device, remote: Iface) => boolean) {
  const out: { local: Iface; peerDev: Device; remote: Iface }[] = [];
  for (const ifc of dev.ios!.cfg.ifaces) {
    if (ifc.kind !== "ethernet" || !physUp(t, dev, ifc)) continue;
    const peer = peerOf(t, dev.id, ifc.name);
    const peerDev = peer ? t.devices[peer.device] : undefined;
    const remote = peerDev?.ios ? peerDev.ios.cfg.ifaces.find((item) => item.name === peer!.iface) : undefined;
    if (peerDev && remote && hears(ifc, peerDev, remote)) out.push({ local: ifc, peerDev, remote });
  }
  return out;
}

export function showCdp(dev: Device) {
  if (dev.ios!.cfg.cdpRun === false) return ["% CDP is not enabled"];
  return [
    "Global CDP information:",
    "        Sending CDP packets every 60 seconds",
    "        Sending a holdtime value of 180 seconds",
    "        Sending CDPv2 advertisements is  enabled",
  ];
}

export function showCdpNeighbors(t: Topology, dev: Device, detail: boolean) {
  if (dev.ios!.cfg.cdpRun === false) return ["% CDP is not enabled"];
  const neighbors: { id: string; local: string; port: string; cap: string; platform: string; ip?: string; peer: Device; duplex: string }[] = [];

  for (const { local: ifc, peerDev, remote } of discovered(t, dev, (local, peerDev, remote) => cdpOn(dev, local) && cdpOn(peerDev, remote))) {
    const peer = { iface: remote.name };
    if (!peerDev.ios) continue;
    const peerIp = l3Ifaces(t, peerDev)[0]?.ip;
    neighbors.push({
      id: peerDev.ios.cfg.hostname,
      local: ifc.name,
      port: peer.iface,
      cap: peerDev.ios.family === "router" ? "R" : peerDev.ios.family === "l3switch" ? "R S I" : "S I",
      platform: MODELS[peerDev.ios.modelId].platform,
      ip: peerIp,
      peer: peerDev,
      duplex: linkMode(t, peerDev, remote)?.duplex ?? "full",
    });
  }

  if (detail) {
    const out: string[] = [];
    for (const item of neighbors) {
      out.push(
        "",
        `Device ID: ${item.id}`,
        "Entry address(es): ",
        ...(item.ip ? [`  IP address: ${item.ip}`] : []),
        `Platform: cisco ${item.peer.ios!.model}, Capabilities: ${item.cap === "R" ? "Router" : item.cap === "S I" ? "Switch IGMP" : "Router Switch IGMP"}`,
        `Interface: ${item.local}, Port ID (outgoing port): ${item.port}`,
        "Holdtime: 166",
        "",
        "Version :",
        MODELS[item.peer.ios!.modelId].version(item.peer, "")[item.peer.ios!.modelId === "4331" || item.peer.ios!.modelId === "3650" ? 1 : 0],
        "",
        "advertisement version: 2",
        `Duplex: ${item.duplex}`,
        "---------------------------"
      );
    }
    return out;
  }

  const out = [
    "Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge",
    "                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone",
    "Device ID    Local Intrfce   Holdtme    Capability   Platform    Port ID",
  ];
  for (const item of neighbors) {
    out.push(`${item.id.padEnd(13)}${cdpName(item.local).padEnd(16)}${"166".padEnd(15)}${item.cap.padEnd(9)}${item.platform.padEnd(12)}${cdpName(item.port)}`);
  }
  return out;
}

const lldpRuns = (dev: Device) => !!dev.ios?.cfg.lldpRun;

export function showLldp(dev: Device) {
  if (!lldpRuns(dev)) return ["% LLDP is not enabled"];
  return [
    "",
    "Global LLDP Information:",
    "    Status: ACTIVE",
    "    LLDP advertisements are sent every 30 seconds",
    "    LLDP hold time advertised is 120 seconds",
    "    LLDP interface reinitialisation delay is 2 seconds",
  ];
}

export function showLldpNeighbors(t: Topology, dev: Device, detail: boolean) {
  if (!lldpRuns(dev)) return ["% LLDP is not enabled"];
  const found = discovered(
    t,
    dev,
    (local, peerDev, remote) => local.lldpRx !== false && lldpRuns(peerDev) && remote.lldpTx !== false
  );
  const caps = (peer: Device) => (peer.ios!.family === "router" ? "R" : peer.ios!.family === "l3switch" ? "B,R" : "B");
  if (detail) {
    const out: string[] = ["------------------------------------------------"];
    for (const { local, peerDev, remote } of found) {
      const ip = l3Ifaces(t, peerDev)[0]?.ip;
      out.push(
        `Local Intf: ${shortName(local.name)}`,
        `Chassis id: ${remote.mac}`,
        `Port id: ${shortName(remote.name)}`,
        `Port Description: ${remote.name}`,
        `System Name: ${peerDev.ios!.cfg.hostname}`,
        "",
        "System Description: ",
        `Cisco IOS Software, ${peerDev.ios!.model}`,
        "",
        "Time remaining: 109 seconds",
        `System Capabilities: ${caps(peerDev)}`,
        `Enabled Capabilities: ${caps(peerDev)}`,
        "Management Addresses:",
        ip ? `    IP: ${ip}` : "    (none)",
        "Auto Negotiation - supported, enabled",
        "------------------------------------------------"
      );
    }
    out.push("", `Total entries displayed: ${found.length}`, "");
    return out;
  }
  const out = [
    "Capability codes:",
    "    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device",
    "    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other",
    "",
    "Device ID           Local Intf     Hold-time  Capability      Port ID",
  ];
  for (const { local, peerDev, remote } of found) {
    out.push(`${peerDev.ios!.cfg.hostname.padEnd(20)}${shortName(local.name).padEnd(15)}${"120".padEnd(11)}${caps(peerDev).padEnd(16)}${shortName(remote.name)}`);
  }
  out.push("", `Total entries displayed: ${found.length}`, "");
  return out;
}

/** show interfaces [x] switchport */
export function showSwitchport(t: Topology, dev: Device, only?: string) {
  const out: string[] = [];
  for (const ifc of dev.ios!.cfg.ifaces) {
    if (ifc.kind !== "ethernet" || (only && ifc.name !== only)) continue;
    out.push(`Name: ${shortName(ifc.name)}`);
    const sp = ifc.switchport;
    if (!sp) {
      out.push("Switchport: Disabled", "");
      continue;
    }
    const trunk = isTrunk(ifc);
    const admin = sp.mode === "access" ? "static access" : sp.mode === "trunk" ? "trunk" : sp.mode;
    const oper = !physUp(t, dev, ifc) ? "down" : trunk ? "trunk" : "static access";
    const vlanName = (id: number) => dev.ios!.cfg.vlans.find((item) => item.id === id)?.name ?? "Inactive";
    out.push(
      "Switchport: Enabled",
      `Administrative Mode: ${admin}`,
      `Operational Mode: ${oper}`,
      `Administrative Trunking Encapsulation: ${trunkEncap(dev, sp)}`,
      ...(trunk ? [`Operational Trunking Encapsulation: ${sp.encapOper ?? "dot1q"}`] : []),
      `Negotiation of Trunking: ${sp.nonegotiate || sp.mode === "access" ? "Off" : "On"}`,
      `Access Mode VLAN: ${sp.accessVlan} (${vlanName(sp.accessVlan)})`,
      `Trunking Native Mode VLAN: ${sp.nativeVlan} (${vlanName(sp.nativeVlan)})`,
      "Administrative Native VLAN tagging: enabled",
      `Voice VLAN: ${sp.voiceVlan ? `${sp.voiceVlan} (${vlanName(sp.voiceVlan)})` : "none"}`,
      "Administrative private-vlan host-association: none",
      `Trunking VLANs Enabled: ${sp.allowed === "all" ? "ALL" : sp.allowed}`,
      "Pruning VLANs Enabled: 2-1001",
      "Capture Mode Disabled",
      "Protected: false",
      "Unknown unicast blocked: disabled",
      "Unknown multicast blocked: disabled",
      "Appliance trust: none",
      ""
    );
  }
  return out;
}

export function showProtocols(t: Topology, dev: Device) {
  const out = ["Global values:", `  Internet Protocol routing is ${routesPackets(dev) ? "enabled" : "disabled"}`];
  for (const ifc of dev.ios!.cfg.ifaces) {
    const state = ifState(t, dev, ifc);
    out.push(`${ifc.name} is ${state.status}, line protocol is ${state.protocol}`);
    if (ifc.ip && ifc.mask) out.push(`  Internet address is ${ifc.ip}/${maskToPrefix(ifc.mask)}`);
  }
  return out;
}

export { ospfRouterId } from "../l3proto";
import { ospfRouterId } from "../l3proto";

export function showIpProtocols(t: Topology, dev: Device) {
  const out: string[] = [];
  for (const ospf of dev.ios!.cfg.ospf) {
    const areas = new Set(ospf.networks.map((net) => net.area));
    // With "passive-interface default", every interface is passive except those set "no passive-interface".
    const passive = ospf.passiveDefault
      ? dev.ios!.cfg.ifaces.filter((ifc) => ifc.ip && !(ospf.nonPassive ?? []).includes(ifc.name)).map((ifc) => ifc.name)
      : ospf.passive;
    out.push(
      "",
      `Routing Protocol is "ospf ${ospf.pid}"`,
      "  Outgoing update filter list for all interfaces is not set",
      "  Incoming update filter list for all interfaces is not set",
      `  Router ID ${ospfRouterId(t, dev, ospf.pid)}`,
      `  Number of areas in this router is ${areas.size}. ${areas.size} normal 0 stub 0 nssa`,
      "  Maximum path: 4",
      "  Routing for Networks:",
      ...ospf.networks.map((net) => `    ${net.address} ${net.wildcard} area ${net.area}`),
      ...(passive.length ? ["  Passive Interface(s):", ...passive.map((name) => `    ${name}`)] : []),
      "  Routing Information Sources:",
      "    Gateway         Distance      Last Update",
      ...[...new Set((dev.ospfNbrs ?? []).filter((nbr) => nbr.pid === ospf.pid).map((nbr) => nbr.routerId))].map(
        (rid) => `    ${rid.padEnd(16)}110           00:0${ipToInt(rid) % 6}:${String(10 + (ipToInt(rid) % 49)).padStart(2, "0")}`
      ),
      "  Distance: (default is 110)",
      ""
    );
  }
  return out;
}

export function showSsh(dev: Device) {
  const cfg = dev.ios!.cfg;
  if (!cfg.rsaBits) {
    return ["SSH Disabled - version 1.99", "%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2)."];
  }
  return [
    `SSH Enabled - version ${cfg.sshVersion === 2 ? "2.0" : cfg.sshVersion === 1 ? "1.5" : "1.99"}`,
    "Authentication timeout: 120 secs; Authentication retries: 3",
  ];
}

export function showFlash(dev: Device) {
  if (dev.kind === "router") {
    return [
      "",
      "System flash directory:",
      "File  Length   Name/status",
      "  3   33591768 c2900-universalk9-mz.SPA.151-4.M4.bin",
      "  2   28282    sigdef-category.xml",
      "  1   227537   sigdef-default.xml",
      "[33847587 bytes used, 221896413 available, 255744000 total]",
      "249856K bytes of processor board System flash (Read/Write)",
      "",
    ];
  }
  return [
    "Directory of flash:/",
    "",
    "    1  -rw-     4414921          <no date>  c2960-lanbasek9-mz.150-2.SE4.bin",
    "",
    "64016384 bytes total (59601463 bytes free)",
  ];
}

export function showClock(now: number, bootedAt: number, synced = false) {
  const text = iosClock(now - bootedAt);
  return [synced ? text.replace(/^\*/, "") : text];
}

export function showUsers(vty?: { user?: string; from?: string }) {
  return [
    "    Line       User       Host(s)              Idle       Location",
    `${vty ? " " : "*"}  0 con 0                idle                 00:00:00 `,
    ...(vty ? [`*  2 vty 0     ${(vty.user ?? "").padEnd(11)}idle                 00:00:00 ${vty.from ?? ""}`] : []),
    "",
    "  Interface    User               Mode         Idle     Peer Address",
  ];
}

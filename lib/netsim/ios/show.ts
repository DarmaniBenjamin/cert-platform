import type { Device, Iface, IosConfig, LineConfig, Topology } from "../types";
import {
  allowedVlans,
  cdpName,
  ifState,
  isTrunk,
  l3Ifaces,
  peerOf,
  physUp,
  portInVlan,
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
  type5,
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
  if (line.transportInput) out.push(` transport input ${line.transportInput}`);
  return out;
}

export function renderConfig(dev: Device, cfg: IosConfig): string[] {
  const ios = dev.ios!;
  const router = dev.kind === "router";
  const out: string[] = [];

  out.push(
    "!",
    `version ${router ? "15.1" : "15.0"}`,
    "no service timestamps log datetime msec",
    "no service timestamps debug datetime msec",
    cfg.servicePasswordEncryption ? "service password-encryption" : "no service password-encryption",
    "!",
    `hostname ${cfg.hostname}`,
    "!"
  );

  if (cfg.enableSecret) out.push(`enable secret 5 ${type5(cfg.enableSecret)}`);
  if (cfg.enablePassword) out.push(`enable password ${enc(cfg, cfg.enablePassword)}`);
  if (cfg.enableSecret || cfg.enablePassword) out.push("!");

  if (router) out.push("!", "!", "ip cef", "no ipv6 cef", "!");

  for (const user of cfg.users) {
    const privilege = user.privilege !== undefined ? ` privilege ${user.privilege}` : "";
    if (user.secret) out.push(`username ${user.name}${privilege} secret 5 ${type5(user.secret)}`);
    else out.push(`username ${user.name}${privilege} password ${cfg.servicePasswordEncryption ? `7 ${type7(user.password ?? "")}` : `0 ${user.password ?? ""}`}`);
  }
  if (cfg.users.length) out.push("!");

  if (router) out.push(`license udi pid ${ios.model} sn ${ios.serial}`, "!");

  if (!cfg.domainLookup) out.push("no ip domain-lookup");
  if (cfg.domainName) out.push(`ip domain-name ${cfg.domainName}`);
  if (cfg.sshVersion) out.push(`ip ssh version ${cfg.sshVersion}`);
  out.push("!", "spanning-tree mode pvst");
  if (!router) out.push("spanning-tree extend system-id");
  out.push("!");

  for (const ifc of cfg.ifaces) {
    out.push(`interface ${ifc.name}`);
    if (ifc.description) out.push(` description ${ifc.description}`);

    if (ifc.switchport) {
      const sp = ifc.switchport;
      if (sp.accessVlan !== 1) out.push(` switchport access vlan ${sp.accessVlan}`);
      if (sp.nativeVlan !== 1) out.push(` switchport trunk native vlan ${sp.nativeVlan}`);
      if (sp.allowed !== "all") out.push(` switchport trunk allowed vlan ${sp.allowed}`);
      if (sp.mode === "access" || sp.mode === "trunk") out.push(` switchport mode ${sp.mode}`);
      if (sp.mode === "dynamic desirable") out.push(" switchport mode dynamic desirable");
      if (sp.nonegotiate) out.push(" switchport nonegotiate");
      if (ifc.duplex !== "auto") out.push(` duplex ${ifc.duplex}`);
      if (ifc.speed !== "auto") out.push(` speed ${ifc.speed}`);
      if (sp.portfast) out.push(" spanning-tree portfast");
    } else {
      if (ifc.ip && ifc.mask) out.push(` ip address ${ifc.ip} ${ifc.mask}`);
      else out.push(" no ip address");
      if (ifc.kind === "ethernet") out.push(` duplex ${ifc.duplex}`, ` speed ${ifc.speed}`);
    }

    if (ifc.shutdown) out.push(" shutdown");
    out.push("!");
  }

  for (const ospf of cfg.ospf) {
    out.push(`router ospf ${ospf.pid}`);
    if (ospf.routerId) out.push(` router-id ${ospf.routerId}`);
    out.push(" log-adjacency-changes");
    for (const passive of ospf.passive) out.push(` passive-interface ${passive}`);
    for (const net of ospf.networks) out.push(` network ${net.address} ${net.wildcard} area ${net.area}`);
    out.push("!");
  }

  if (!router && cfg.defaultGateway) out.push(`ip default-gateway ${cfg.defaultGateway}`);
  out.push("ip classless");
  for (const route of cfg.routes) {
    const target = route.exitIface && route.nextHop
      ? `${route.exitIface} ${route.nextHop}`
      : route.exitIface ?? route.nextHop;
    out.push(`ip route ${route.network} ${route.mask} ${target}${route.distance !== 1 ? ` ${route.distance}` : ""}`);
  }
  out.push("!");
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

function hardwareLine(dev: Device, ifc: Iface) {
  if (ifc.kind === "loopback") return "  Hardware is Loopback";
  if (ifc.kind === "svi") return `  Hardware is CPU Interface, address is ${ifc.mac} (bia ${ifc.mac})`;
  return `  Hardware is ${ifc.hardware}, address is ${ifc.mac} (bia ${ifc.mac})`;
}

export function showInterface(t: Topology, dev: Device, ifc: Iface) {
  const state = ifState(t, dev, ifc);
  let suffix = "";
  if (dev.kind === "switch" && ifc.kind === "ethernet") {
    suffix = state.status === "up" ? " (connected)" : state.status === "down" ? " (notconnect)" : " (disabled)";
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
    const gig = ifc.name.startsWith("Gigabit");
    if (state.status === "up") {
      const speed = ifc.speed !== "auto" ? ifc.speed : gig ? "1000" : "100";
      const duplex = ifc.duplex === "half" ? "Half" : "Full";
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
    "     0 runts, 0 giants, 0 throttles",
    "     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored, 0 abort",
    "     0 watchdog, 0 multicast, 0 pause input",
    "     0 packets output, 0 bytes, 0 underruns",
    "     0 output errors, 0 collisions, 1 interface resets",
    "     0 unknown protocol drops",
    "     0 babbles, 0 late collision, 0 deferred",
    "     0 lost carrier, 0 no carrier, 0 pause output",
    "     0 output buffer failures, 0 output buffers swapped out"
  );
  return out;
}

export function showInterfacesStatus(t: Topology, dev: Device) {
  const out = ["Port      Name               Status       Vlan       Duplex  Speed Type"];
  for (const ifc of dev.ios!.cfg.ifaces.filter((item) => item.kind === "ethernet")) {
    const state = ifState(t, dev, ifc);
    const status = state.status === "up" ? "connected" : state.status === "down" ? "notconnect" : "disabled";
    const vlan = isTrunk(ifc) ? "trunk" : String(ifc.switchport?.accessVlan ?? 1);
    const gig = ifc.name.startsWith("Gigabit");
    const up = state.status === "up";
    const duplex = ifc.duplex !== "auto" ? ifc.duplex : up ? "a-full" : "auto";
    const speed = ifc.speed !== "auto" ? ifc.speed : up ? (gig ? "a-1000" : "a-100") : "auto";
    const type = gig ? "10/100/1000BaseTX" : "10/100BaseTX";
    out.push(
      `${shortName(ifc.name).padEnd(10)}${(ifc.description ?? "").slice(0, 18).padEnd(19)}${status.padEnd(13)}${vlan.padEnd(11)}${duplex.padStart(6)}${speed.padStart(7)} ${type}`
    );
  }
  return out;
}

export function showInterfacesTrunk(t: Topology, dev: Device) {
  const trunks = dev.ios!.cfg.ifaces.filter((ifc) => isTrunk(ifc) && physUp(t, dev, ifc));
  if (!trunks.length) return [];

  const existing = dev.ios!.cfg.vlans.map((vlan) => vlan.id).filter((id) => id < 1002);
  const out = ["Port        Mode         Encapsulation  Status        Native vlan"];
  for (const ifc of trunks) {
    out.push(`${shortName(ifc.name).padEnd(12)}${"on".padEnd(13)}${"802.1q".padEnd(15)}${"trunking".padEnd(14)}${ifc.switchport!.nativeVlan}`);
  }
  out.push("", "Port        Vlans allowed on trunk");
  for (const ifc of trunks) {
    const allowed = allowedVlans(ifc.switchport!.allowed);
    out.push(`${shortName(ifc.name).padEnd(12)}${allowed === "all" ? "1-1005" : compressVlans(allowed)}`);
  }
  out.push("", "Port        Vlans allowed and active in management domain");
  for (const ifc of trunks) {
    out.push(`${shortName(ifc.name).padEnd(12)}${compressVlans(existing.filter((id) => trunkAllows(ifc, id)))}`);
  }
  out.push("", "Port        Vlans in spanning tree forwarding state and not pruned");
  for (const ifc of trunks) {
    out.push(`${shortName(ifc.name).padEnd(12)}${compressVlans(existing.filter((id) => trunkAllows(ifc, id)))}`);
  }
  return out;
}

function vlanRows(dev: Device) {
  const cfg = dev.ios!.cfg;
  const rows: string[] = [];
  const all = [...cfg.vlans].sort((a, b) => a.id - b.id);

  for (const vlan of all) {
    const ports = cfg.ifaces
      .filter((ifc) => ifc.kind === "ethernet" && !isTrunk(ifc) && ifc.switchport?.accessVlan === vlan.id)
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

export function showMacTable(dev: Device) {
  const out = [
    "          Mac Address Table",
    "-------------------------------------------",
    "",
    "Vlan    Mac Address       Type        Ports",
    "----    -----------       --------    -----",
    "",
  ];
  const entries = [...dev.macTable].sort((a, b) => a.vlan - b.vlan || a.mac.localeCompare(b.mac));
  for (const entry of entries) {
    out.splice(out.length - 1, 0, `${String(entry.vlan).padStart(4)}    ${entry.mac}    DYNAMIC     ${entry.port}`);
  }
  return out;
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

export function showIpRoute(t: Topology, dev: Device) {
  const cfg = dev.ios!.cfg;

  if (dev.kind === "switch") {
    return [
      cfg.defaultGateway ? `Default gateway is ${cfg.defaultGateway}` : "Default gateway is not set",
      "",
      "Host               Gateway           Last Use    Total Uses  Interface",
      "ICMP redirect cache is empty",
    ];
  }

  const table = routingTable(t, dev);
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
  const ios = dev.ios!;
  const uptime = uptimeText(now - dev.bootedAt);
  const ethernet = ios.cfg.ifaces.filter((ifc) => ifc.kind === "ethernet");

  if (dev.kind === "router") {
    return [
      "Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.1(4)M4, RELEASE SOFTWARE (fc2)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 1986-2012 by Cisco Systems, Inc.",
      "Compiled Thurs 5-Jan-12 15:41 by pt_team",
      "",
      "ROM: System Bootstrap, Version 15.1(4)M4, RELEASE SOFTWARE (fc1)",
      `${ios.cfg.hostname} uptime is ${uptime}`,
      "System returned to ROM by power-on",
      'System image file is "flash0:c2900-universalk9-mz.SPA.151-1.M4.bin"',
      "Last reload type: Normal Reload",
      "",
      `Cisco ${ios.model} (revision 1.0) with 491520K/32768K bytes of memory.`,
      `Processor board ID ${ios.serial}`,
      `${ethernet.length} Gigabit Ethernet interfaces`,
      "DRAM configuration is 64 bits wide with parity disabled.",
      "255K bytes of non-volatile configuration memory.",
      "249856K bytes of ATA System CompactFlash 0 (Read/Write)",
      "",
      "License Info:",
      "",
      "License UDI:",
      "",
      "-------------------------------------------------",
      "Device#   PID                   SN",
      "-------------------------------------------------",
      `*0        ${ios.model.padEnd(22)}${ios.serial}`,
      "",
      "Technology Package License Information for Module:'c2900'",
      "",
      "----------------------------------------------------------------",
      "Technology    Technology-package          Technology-package",
      "              Current       Type          Next reboot",
      "-----------------------------------------------------------------",
      "ipbase        ipbasek9      Permanent     ipbasek9",
      "security      None          None          None",
      "uc            None          None          None",
      "data          None          None          None",
      "",
      "Configuration register is 0x2102",
    ];
  }

  const fast = ethernet.filter((ifc) => ifc.name.startsWith("Fast")).length;
  const gig = ethernet.length - fast;
  const base = ios.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ?? "000a.415b.7c01";
  const baseMac = base.replace(/\./g, "").toUpperCase().match(/.{2}/g)!.join(":");
  return [
    "Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)",
    "Technical Support: http://www.cisco.com/techsupport",
    "Copyright (c) 1986-2013 by Cisco Systems, Inc.",
    "Compiled Wed 26-Jun-13 02:49 by mnguyen",
    "",
    "ROM: Bootstrap program is C2960 boot loader",
    "BOOTLDR: C2960 Boot Loader (C2960-HBOOT-M) Version 12.2(25r)FX, RELEASE SOFTWARE (fc4)",
    "",
    `${ios.cfg.hostname} uptime is ${uptime}`,
    "System returned to ROM by power-on",
    'System image file is "flash:c2960-lanbasek9-mz.150-2.SE4.bin"',
    "",
    `cisco ${ios.model} (PowerPC405) processor (revision B0) with 65536K bytes of memory.`,
    `Processor board ID ${ios.serial}`,
    "Last reset from power-on",
    "1 Virtual Ethernet interface",
    `${fast} FastEthernet interfaces`,
    `${gig} Gigabit Ethernet interfaces`,
    "The password-recovery mechanism is enabled.",
    "",
    "64K bytes of flash-simulated non-volatile configuration memory.",
    `Base ethernet MAC Address       : ${baseMac}`,
    "Motherboard assembly number     : 73-10390-03",
    "Power supply part number        : 341-0097-02",
    "Motherboard serial number       : FOC10093R12",
    "Power supply serial number      : AZS1007032H",
    "Model revision number           : B0",
    "Motherboard revision number     : B0",
    `Model number                    : ${ios.model}`,
    `System serial number            : ${ios.serial}`,
    "Top Assembly Part Number        : 800-27221-02",
    "Top Assembly Revision Number    : A0",
    "Version ID                      : V02",
    "CLEI Code Number                : COM3L00BRA",
    "Hardware Board Revision Number  : 0x01",
    "",
    "",
    "Switch Ports Model              SW Version            SW Image",
    "------ ----- -----              ----------            ----------",
    `*    1 ${String(ethernet.length).padEnd(6)}${ios.model.padEnd(19)}15.0(2)SE4            C2960-LANBASEK9-M`,
    "",
    "Configuration register is 0xF",
    "",
  ];
}

export function showCdpNeighbors(t: Topology, dev: Device, detail: boolean) {
  const neighbors: { id: string; local: string; port: string; cap: string; platform: string; ip?: string; peer: Device }[] = [];

  for (const ifc of dev.ios!.cfg.ifaces) {
    if (ifc.kind !== "ethernet" || !physUp(t, dev, ifc)) continue;
    const peer = peerOf(t, dev.id, ifc.name);
    if (!peer) continue;
    const peerDev = t.devices[peer.device];
    if (!peerDev.ios) continue;
    const peerIp = l3Ifaces(t, peerDev)[0]?.ip;
    neighbors.push({
      id: peerDev.ios.cfg.hostname,
      local: ifc.name,
      port: peer.iface,
      cap: peerDev.kind === "router" ? "R" : "S",
      platform: peerDev.kind === "router" ? "C2900" : "2960",
      ip: peerIp,
      peer: peerDev,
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
        `Platform: cisco ${item.peer.ios!.model}, Capabilities: ${item.cap === "R" ? "Router" : "Switch"}`,
        `Interface: ${item.local}, Port ID (outgoing port): ${item.port}`,
        "Holdtime: 166",
        "",
        "Version :",
        item.cap === "R"
          ? "Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.1(4)M4, RELEASE SOFTWARE (fc2)"
          : "Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)",
        "",
        "advertisement version: 2",
        "Duplex: full",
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

export function showSpanningTree(t: Topology, dev: Device) {
  const cfg = dev.ios!.cfg;
  const bridge = cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ?? "000a.415b.7c01";
  const out: string[] = [];

  for (const vlan of cfg.vlans.filter((item) => item.id < 1002).sort((a, b) => a.id - b.id)) {
    const ports = cfg.ifaces.filter(
      (ifc) => ifc.kind === "ethernet" && portInVlan(ifc, vlan.id) && physUp(t, dev, ifc)
    );
    if (!ports.length) continue;
    const priority = 32768 + vlan.id;
    out.push(
      `VLAN${String(vlan.id).padStart(4, "0")}`,
      "  Spanning tree enabled protocol ieee",
      `  Root ID    Priority    ${priority}`,
      `             Address     ${bridge}`,
      "             This bridge is the root",
      "             Hello Time  2 sec  Max Age 20 sec  Forward Delay 15 sec",
      "",
      `  Bridge ID  Priority    ${priority}  (priority 32768 sys-id-ext ${vlan.id})`,
      `             Address     ${bridge}`,
      "             Hello Time  2 sec  Max Age 20 sec  Forward Delay 15 sec",
      "             Aging Time  20",
      "",
      "Interface        Role Sts Cost      Prio.Nbr Type",
      "---------------- ---- --- --------- -------- --------------------------------"
    );
    for (const port of ports) {
      const gig = port.name.startsWith("Gigabit");
      const number = Number(port.name.split("/").pop());
      const portId = gig ? 24 + number : number;
      out.push(`${shortName(port.name).padEnd(17)}Desg FWD ${String(gig ? 4 : 19).padEnd(10)}${`128.${portId}`.padEnd(9)}P2p${port.switchport?.portfast ? " Edge" : ""}`);
    }
    out.push("");
  }

  return out.length ? out : ["No spanning tree instance exists."];
}

export function showProtocols(t: Topology, dev: Device) {
  const out = ["Global values:", `  Internet Protocol routing is ${dev.kind === "router" ? "enabled" : "disabled"}`];
  for (const ifc of dev.ios!.cfg.ifaces) {
    const state = ifState(t, dev, ifc);
    out.push(`${ifc.name} is ${state.status}, line protocol is ${state.protocol}`);
    if (ifc.ip && ifc.mask) out.push(`  Internet address is ${ifc.ip}/${maskToPrefix(ifc.mask)}`);
  }
  return out;
}

export function ospfRouterId(t: Topology, dev: Device, pid: number) {
  const ospf = dev.ios!.cfg.ospf.find((item) => item.pid === pid);
  if (ospf?.routerId) return ospf.routerId;
  const ifaces = l3Ifaces(t, dev);
  const loopbacks = ifaces.filter((ifc) => ifc.name.startsWith("Loopback"));
  const pool = loopbacks.length ? loopbacks : ifaces;
  if (!pool.length) return "0.0.0.0";
  return pool.map((ifc) => ifc.ip).sort((a, b) => ipToInt(b) - ipToInt(a))[0];
}

export function showIpProtocols(t: Topology, dev: Device) {
  const out: string[] = [];
  for (const ospf of dev.ios!.cfg.ospf) {
    const areas = new Set(ospf.networks.map((net) => net.area));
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
      ...(ospf.passive.length ? ["  Passive Interface(s):", ...ospf.passive.map((name) => `    ${name}`)] : []),
      "  Routing Information Sources:",
      "    Gateway         Distance      Last Update",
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

export function showClock(now: number, bootedAt: number) {
  return [iosClock(now - bootedAt)];
}

export function showUsers() {
  return [
    "    Line       User       Host(s)              Idle       Location",
    "*  0 con 0                idle                 00:00:00 ",
    "",
    "  Interface    User               Mode         Idle     Peer Address",
  ];
}

import type { LabDeviceSpec, LabSpec } from "./labs";
import {
  accessPort,
  aclApplied,
  aclKindIs,
  all,
  allowedExactly,
  blocked,
  bundled,
  defaultRoute,
  dhcpExcludes,
  dhcpLeased,
  dhcpPool,
  dhcpPoolDns,
  domainAndKeys,
  edgeGuarded,
  enableSecretSet,
  ipv6Route,
  ipv6Routing,
  localUser,
  loggingHost,
  natOverload,
  natRole,
  nativeVlan,
  ntpSynced,
  ospfFull,
  ospfP2p,
  ospfPassive,
  ospfRid,
  portSecurity,
  rapidPvst,
  reaches,
  routeIs,
  snoopTrusted,
  snoopingOn,
  sshV2,
  staticRoute,
  stpRootIs,
  trunk,
  vlanNamed,
  vtySshOnly,
  dot1q,
  ifaceIp,
  ifaceUp,
  ipRouting,
  ipv6Addr,
  reaches6,
  resolves,
  portReaches,
  ftpWorks,
  ftpBlocked,
  aclEntryCount,
  type Check,
} from "./checks";

/**
 * Exam labs: simulations inside the timed mock exams, like the configuration
 * questions on the real CCNA. They use the same simulator as the practice labs
 * but are not in the lab catalogue, have no hints, and are only marked when the
 * exam is submitted. Each task is worth one mark, so a half-finished lab still
 * earns the tasks that are right.
 */
export type ExamLabSpec = LabSpec & {
  /** The exam domain the marks count towards, e.g. "2.0". */
  domain: string;
};

const pc = (id: string, label: string, ip: string, gateway: string, mask = "255.255.255.0"): LabDeviceSpec => ({ id, label, model: "pc", ip, mask, gateway });
const dhcpPc = (id: string, label: string): LabDeviceSpec => ({ id, label, model: "pc", ip: "", mask: "", gateway: "", dhcp: true });

const MASK24 = "255.255.255.0";
const ROUTER_LINK = "255.255.255.252";

/* ------------------------------------------------ ACL and DNS troubleshooting */

// Bluewater Freight: HQ (R1, the DNS server, and the server LAN) and a branch (R2) with three
// departments on one LAN. R2 filters the branch inbound on Gi0/0 with BRANCH-IN. Five faults:
// R1's domain name, and BRANCH-IN: DNS over the wrong protocol, the wrong web port, ICMP
// replies instead of requests, and passive FTP (control and data) open to the whole branch.
const BW_ACL = [
  "ip access-list extended BRANCH-IN",
  "10 permit tcp 172.20.10.0 0.0.0.255 host 172.20.50.1 eq domain",
  "20 permit icmp 172.20.10.0 0.0.0.255 host 172.20.50.10 echo-reply",
  "30 permit tcp 172.20.10.0 0.0.0.255 host 172.20.50.10 eq 8080",
  "40 permit tcp 172.20.10.0 0.0.0.255 host 172.20.50.21 eq ftp",
  "50 permit tcp 172.20.10.0 0.0.0.255 host 172.20.50.21 gt 1023",
  "exit",
];

/** BRANCH-IN still has exactly its five entries, numbered 10 to 50 (no new lines, no renumbering). */
const branchAclIntact: Check = (t) => {
  const acl = t.devices.r2?.ios?.cfg.acls.find((item) => item.name === "BRANCH-IN");
  const seqs = acl?.entries.filter((entry) => entry.action !== "remark").map((entry) => entry.seq);
  return JSON.stringify(seqs) === JSON.stringify([10, 20, 30, 40, 50]);
};

const BW_PCS = ["dev1", "sales1", "acct1"] as const;

export const EXAM_ACL_TROUBLESHOOT: ExamLabSpec = {
  id: "exam-acl-dns-ftp",
  domain: "5.0",
  title: "Exam lab (hard): DNS, HTTP and FTP through an ACL",
  level: "CCNA",
  topic: "Security",
  difficulty: "Hard",
  minutes: 18,
  summary: "Nine devices, one ACL and a DNS server: repair name lookups, ping, web access and passive FTP without adding a single ACL entry.",
  scenario:
    "You look after the Bluewater Freight network. R1 at head office is the company's DNS server (domain bluewater.lab) and connects the server LAN 172.20.50.0/24: WWW 172.20.50.10 is the web server (HTTP) and FTP 172.20.50.21 is the file server, which only the Design team may use. R2 connects the branch LAN 172.20.10.0/24 (DESIGN-1 .10, SALES-1 .20, ACCOUNTS-1 .30, all using 172.20.50.1 as their DNS server) and filters it with an extended ACL. Users report that nobody at the branch can reach the web server by name, the full name never works anywhere, the web page never loads, pings fail and the FTP server isn't as private as it should be. Rules: change only what's needed; don't add entries to any ACL, don't remove or renumber entries, and don't rename the ACL (you may replace an entry using its existing sequence number).",
  flagWord: "exam_acl_dns",
  tasks: [
    {
      title: "Names",
      detail: "Every branch PC resolves the web server by host name (www) and by FQDN (www.bluewater.lab).",
      check: all(...BW_PCS.flatMap((id) => [resolves(id, "www", "172.20.50.10"), resolves(id, "www.bluewater.lab", "172.20.50.10")])),
    },
    {
      title: "Ping",
      detail: "Every branch PC can ping the web server.",
      check: all(...BW_PCS.map((id) => reaches(id, "172.20.50.10"))),
    },
    {
      title: "The web",
      detail: "Every branch PC can open the web site over HTTP.",
      check: all(...BW_PCS.map((id) => portReaches(id, "172.20.50.10", 80))),
    },
    {
      title: "Files",
      detail: "DESIGN-1 can use passive FTP on the file server. SALES-1 and ACCOUNTS-1 can't.",
      check: all(ftpWorks("dev1", "172.20.50.21"), ftpBlocked("sales1", "172.20.50.21"), ftpBlocked("acct1", "172.20.50.21")),
    },
    {
      title: "Within the rules",
      detail: "Everything above works, the ACL is still applied where it was, and it still has exactly its original five entries with their original sequence numbers.",
      check: all(
        branchAclIntact,
        aclEntryCount("r2", "BRANCH-IN", 5),
        aclApplied("r2", "GigabitEthernet0/0", "in", "BRANCH-IN"),
        ...BW_PCS.map((id) => portReaches(id, "172.20.50.10", 80)),
        ftpWorks("dev1", "172.20.50.21"),
        ftpBlocked("sales1", "172.20.50.21")
      ),
    },
  ],
  devices: [
    {
      id: "r1",
      label: "R1",
      model: "2911",
      preset: [
        "hostname R1",
        "interface gigabitethernet0/0",
        "ip address 172.20.50.1 255.255.255.0",
        "no shutdown",
        "interface gigabitethernet0/1",
        "ip address 10.0.0.1 255.255.255.252",
        "no shutdown",
        "exit",
        "ip route 172.20.10.0 255.255.255.0 10.0.0.2",
        "ip domain-name bluewater.local",
        "ip host www 172.20.50.10",
        "ip host ftp 172.20.50.21",
        "ip dns server",
      ],
    },
    {
      id: "r2",
      label: "R2",
      model: "2911",
      preset: [
        "hostname R2",
        "interface gigabitethernet0/0",
        "ip address 172.20.10.1 255.255.255.0",
        "no shutdown",
        "interface gigabitethernet0/1",
        "ip address 10.0.0.2 255.255.255.252",
        "no shutdown",
        "exit",
        "ip route 172.20.50.0 255.255.255.0 10.0.0.1",
        ...BW_ACL,
        "interface gigabitethernet0/0",
        "ip access-group BRANCH-IN in",
        "exit",
      ],
    },
    { id: "sw1", label: "SW1", model: "2960", preset: ["hostname SW1"] },
    { id: "sw2", label: "SW2", model: "2960", preset: ["hostname SW2"] },
    { id: "www", label: "WWW", model: "pc", ip: "172.20.50.10", mask: MASK24, gateway: "172.20.50.1", services: [80] },
    { id: "ftp", label: "FTP", model: "pc", ip: "172.20.50.21", mask: MASK24, gateway: "172.20.50.1", services: [21] },
    { id: "dev1", label: "DESIGN-1", model: "pc", ip: "172.20.10.10", mask: MASK24, gateway: "172.20.10.1", dns: "172.20.50.1" },
    { id: "sales1", label: "SALES-1", model: "pc", ip: "172.20.10.20", mask: MASK24, gateway: "172.20.10.1", dns: "172.20.50.1" },
    { id: "acct1", label: "ACCOUNTS-1", model: "pc", ip: "172.20.10.30", mask: MASK24, gateway: "172.20.10.1", dns: "172.20.50.1" },
  ],
  links: [
    ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/1"],
    ["r1", "GigabitEthernet0/0", "sw1", "GigabitEthernet0/1"],
    ["r2", "GigabitEthernet0/0", "sw2", "GigabitEthernet0/1"],
    ["www", "FastEthernet0", "sw1", "FastEthernet0/1"],
    ["ftp", "FastEthernet0", "sw1", "FastEthernet0/2"],
    ["dev1", "FastEthernet0", "sw2", "FastEthernet0/1"],
    ["sales1", "FastEthernet0", "sw2", "FastEthernet0/2"],
    ["acct1", "FastEthernet0", "sw2", "FastEthernet0/3"],
  ],
  start: "r2",
};

export const EXAM_LABS: ExamLabSpec[] = [
  {
    id: "exam-access-layer",
    domain: "2.0",
    title: "Exam lab: VLANs, trunk and port security",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Medium",
    minutes: 12,
    summary: "Two access switches: create the VLANs, assign the ports, build a restricted trunk and secure a port.",
    scenario:
      "SW1 and SW2 are joined by Gi0/1. On each switch, Fa0/1 is a Sales PC and Fa0/2 is an HR PC. Sales PCs are in 192.168.10.0/24 and HR PCs in 192.168.20.0/24. Nothing has been configured yet except the hostnames.",
    flagWord: "exam_access",
    tasks: [
      {
        title: "VLANs",
        detail: "On both switches, create VLAN 10 named SALES and VLAN 20 named HR.",
        check: all(vlanNamed("sw1", 10, "SALES"), vlanNamed("sw1", 20, "HR"), vlanNamed("sw2", 10, "SALES"), vlanNamed("sw2", 20, "HR")),
      },
      {
        title: "Access ports",
        detail: "On both switches, make Fa0/1 a static access port in VLAN 10 and Fa0/2 a static access port in VLAN 20.",
        check: all(
          accessPort("sw1", "FastEthernet0/1", 10),
          accessPort("sw1", "FastEthernet0/2", 20),
          accessPort("sw2", "FastEthernet0/1", 10),
          accessPort("sw2", "FastEthernet0/2", 20)
        ),
      },
      {
        title: "Trunk",
        detail: "Make Gi0/1 on both switches a static 802.1Q trunk with native VLAN 99 that allows only VLANs 10, 20 and 99.",
        check: all(
          trunk("sw1", "GigabitEthernet0/1"),
          trunk("sw2", "GigabitEthernet0/1"),
          nativeVlan("sw1", "GigabitEthernet0/1", 99),
          nativeVlan("sw2", "GigabitEthernet0/1", 99),
          allowedExactly("sw1", "GigabitEthernet0/1", [10, 20, 99]),
          allowedExactly("sw2", "GigabitEthernet0/1", [10, 20, 99])
        ),
      },
      {
        title: "Port security",
        detail: "On SW1 Fa0/1, enable port security with a maximum of 2 MAC addresses, sticky learning and violation mode shutdown.",
        check: portSecurity("sw1", "FastEthernet0/1", { max: 2, sticky: true, violation: "shutdown" }),
      },
      {
        title: "Connectivity",
        detail: "Each Sales PC must reach the other Sales PC (192.168.10.11 ↔ 192.168.10.12), and each HR PC the other HR PC (192.168.20.11 ↔ 192.168.20.12).",
        // Only counts once the traffic really crosses the VLANs and the trunk (everything works in VLAN 1 at the start).
        check: all(
          accessPort("sw1", "FastEthernet0/1", 10),
          accessPort("sw2", "FastEthernet0/2", 20),
          trunk("sw1", "GigabitEthernet0/1"),
          reaches("pc1", "192.168.10.12"),
          reaches("pc2", "192.168.20.12")
        ),
      },
    ],
    devices: [
      pc("pc1", "SALES-1", "192.168.10.11", "192.168.10.1"),
      pc("pc2", "HR-1", "192.168.20.11", "192.168.20.1"),
      pc("pc3", "SALES-2", "192.168.10.12", "192.168.10.1"),
      pc("pc4", "HR-2", "192.168.20.12", "192.168.20.1"),
      { id: "sw1", label: "SW1", model: "2960", preset: ["hostname SW1"] },
      { id: "sw2", label: "SW2", model: "2960", preset: ["hostname SW2"] },
    ],
    links: [
      ["sw1", "GigabitEthernet0/1", "sw2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "sw1", "FastEthernet0/2"],
      ["pc3", "FastEthernet0", "sw2", "FastEthernet0/1"],
      ["pc4", "FastEthernet0", "sw2", "FastEthernet0/2"],
    ],
    start: "sw1",
  },
  {
    id: "exam-etherchannel-stp",
    domain: "2.0",
    title: "Exam lab: EtherChannel and spanning tree",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Medium",
    minutes: 12,
    summary: "Bundle two uplinks with LACP, trunk the bundle, choose the root bridge and protect an edge port.",
    scenario:
      "SW1 (distribution) and SW2 (access) are joined by Fa0/23 and Fa0/24. VLAN 10 already exists on both switches and PC1 (SW1 Fa0/1) and PC2 (SW2 Fa0/1) are access ports in VLAN 10. Right now spanning tree blocks one of the two uplinks.",
    flagWord: "exam_bundle",
    tasks: [
      {
        title: "Rapid PVST+",
        detail: "Run Rapid PVST+ on both switches.",
        check: all(rapidPvst("sw1"), rapidPvst("sw2")),
      },
      {
        title: "LACP bundle",
        detail: "Put Fa0/23 and Fa0/24 on both switches into port-channel 1 using LACP, so that both links are bundled.",
        check: all(bundled("sw1", 1, 2, "LACP"), bundled("sw2", 1, 2, "LACP")),
      },
      {
        title: "Trunk the bundle",
        detail: "Make Port-channel 1 a static 802.1Q trunk on both switches.",
        check: all(trunk("sw1", "Port-channel1"), trunk("sw2", "Port-channel1"), bundled("sw1", 1, 2), bundled("sw2", 1, 2)),
      },
      {
        title: "Root bridge",
        detail: "Make SW1 the root bridge for VLAN 10. SW2 must agree that SW1 is the root.",
        check: all(stpRootIs("sw2", 10, "sw1"), stpRootIs("sw1", 10, "sw1")),
      },
      {
        title: "Edge port",
        detail: "On SW2 Fa0/1, enable PortFast and BPDU Guard.",
        check: edgeGuarded("sw2", "FastEthernet0/1"),
      },
      {
        title: "Connectivity",
        detail: "PC1 (192.168.10.11) must reach PC2 (192.168.10.12).",
        check: reaches("pc1", "192.168.10.12"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.11", "192.168.10.1"),
      pc("pc2", "PC2", "192.168.10.12", "192.168.10.1"),
      {
        id: "sw1",
        label: "SW1",
        model: "2960",
        preset: ["hostname SW1", "vlan 10", "name USERS", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10"],
      },
      {
        id: "sw2",
        label: "SW2",
        model: "2960",
        preset: ["hostname SW2", "spanning-tree vlan 10 priority 4096", "vlan 10", "name USERS", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10"],
      },
    ],
    links: [
      ["sw1", "FastEthernet0/23", "sw2", "FastEthernet0/23"],
      ["sw1", "FastEthernet0/24", "sw2", "FastEthernet0/24"],
      ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "sw2", "FastEthernet0/1"],
    ],
    start: "sw1",
  },
  {
    id: "exam-ospf",
    domain: "3.0",
    title: "Exam lab: single-area OSPF",
    level: "CCNA",
    topic: "Routing",
    difficulty: "Medium",
    minutes: 12,
    summary: "Bring up OSPF area 0 across three routers, silence the LANs and share the internet default route.",
    scenario:
      "R1, R2 and R3 are in a line: R1 Gi0/1 – Gi0/0 R2 on 10.0.12.0/30 and R2 Gi0/1 – Gi0/1 R3 on 10.0.23.0/30. R1's LAN (192.168.1.0/24, Gi0/0) has PC1. R3 Gi0/0 connects to the ISP on 203.0.113.0/30, and the ISP already routes 192.168.0.0/16 back to R3. All interfaces are addressed and up; no routing is configured.",
    flagWord: "exam_ospf",
    tasks: [
      {
        title: "Router IDs",
        detail: "Start OSPF process 1 on R1, R2 and R3 with router IDs 1.1.1.1, 2.2.2.2 and 3.3.3.3.",
        check: all(ospfRid("r1", "1.1.1.1"), ospfRid("r2", "2.2.2.2"), ospfRid("r3", "3.3.3.3")),
      },
      {
        title: "Area 0 adjacencies",
        detail: "Advertise R1's LAN and the two router-to-router links in area 0 (not the ISP link). R2 must have full adjacencies with R1 and R3.",
        check: all(ospfFull("r2", 2), routeIs("r3", "192.168.1.0", 24, "O")),
      },
      {
        title: "Passive LAN",
        detail: "Stop OSPF hellos on R1's LAN interface Gi0/0 while still advertising its network.",
        check: all(ospfPassive("r1", "GigabitEthernet0/0"), routeIs("r3", "192.168.1.0", 24, "O")),
      },
      {
        title: "Point-to-point",
        detail: "Set the OSPF network type to point-to-point on both ends of the R1–R2 link.",
        check: all(ospfP2p("r1", "GigabitEthernet0/1"), ospfP2p("r2", "GigabitEthernet0/0"), ospfFull("r2", 2)),
      },
      {
        title: "Default route",
        detail: "On R3, add a default route to the ISP (203.0.113.1) and advertise it into OSPF. R1 must learn it as an OSPF external route.",
        check: all(defaultRoute("r3"), routeIs("r1", "0.0.0.0", 0, "O*E2")),
      },
      {
        title: "Connectivity",
        detail: "PC1 must reach the ISP's server at 8.8.8.8.",
        check: reaches("pc1", "8.8.8.8"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: ["hostname R1", "interface gigabitethernet0/0", "ip address 192.168.1.1 255.255.255.0", "no shutdown", "interface gigabitethernet0/1", "ip address 10.0.12.1 255.255.255.252", "no shutdown"],
      },
      {
        id: "r2",
        label: "R2",
        model: "2911",
        preset: ["hostname R2", "interface gigabitethernet0/0", "ip address 10.0.12.2 255.255.255.252", "no shutdown", "interface gigabitethernet0/1", "ip address 10.0.23.1 255.255.255.252", "no shutdown"],
      },
      {
        id: "r3",
        label: "R3",
        model: "2911",
        preset: ["hostname R3", "interface gigabitethernet0/1", "ip address 10.0.23.2 255.255.255.252", "no shutdown", "interface gigabitethernet0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown"],
      },
      {
        id: "isp",
        label: "ISP",
        model: "4331",
        preset: [
          "hostname ISP",
          "interface gigabitethernet0/0/0",
          "ip address 203.0.113.1 255.255.255.252",
          "no shutdown",
          "interface loopback 0",
          "ip address 8.8.8.8 255.255.255.255",
          "ip route 192.168.0.0 255.255.0.0 203.0.113.2",
          "ip route 10.0.0.0 255.0.0.0 203.0.113.2",
        ],
      },
    ],
    links: [
      ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/0"],
      ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/0"],
      ["r2", "GigabitEthernet0/1", "r3", "GigabitEthernet0/1"],
      ["r3", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
    ],
    start: "r1",
  },
  {
    id: "exam-static-routing",
    domain: "3.0",
    title: "Exam lab: static and floating static routes (IPv4 and IPv6)",
    level: "CCNA",
    topic: "Routing",
    difficulty: "Medium",
    minutes: 10,
    summary: "Route between two sites over a primary and a backup link, with a floating static route and IPv6 routes.",
    scenario:
      "R1 and R2 are joined by two links: the primary on Gi0/1 (10.1.1.0/30, R1 is .1) and the backup on Gi0/2 (10.2.2.0/30, R1 is .1). PC1 is on R1's LAN 192.168.1.0/24 and PC2 on R2's LAN 192.168.2.0/24. IPv6 is addressed: the primary link is 2001:db8:12::/64 (R1 ::1, R2 ::2) and R2's LAN is 2001:db8:2::/64. No routes are configured.",
    flagWord: "exam_static",
    tasks: [
      {
        title: "Primary route",
        detail: "On R1, add a static route to 192.168.2.0/24 through R2's primary address 10.1.1.2.",
        check: staticRoute("r1", "192.168.2.0", MASK24, "10.1.1.2"),
      },
      {
        title: "Floating static route",
        detail: "On R1, add a backup route to 192.168.2.0/24 through 10.2.2.2 with administrative distance 5, so it is only used if the primary fails.",
        check: all(staticRoute("r1", "192.168.2.0", MASK24, "10.2.2.2", 5), routeIs("r1", "192.168.2.0", 24, "S")),
      },
      {
        title: "Default route",
        detail: "On R2, add a default route through R1's primary address 10.1.1.1.",
        check: staticRoute("r2", "0.0.0.0", "0.0.0.0", "10.1.1.1"),
      },
      {
        title: "IPv6 route",
        detail: "Enable IPv6 routing on R1 and add a static route to 2001:db8:2::/64 through 2001:db8:12::2.",
        check: all(ipv6Routing("r1"), ipv6Route("r1", "2001:db8:2::", 64, "2001:db8:12::2")),
      },
      {
        title: "Connectivity",
        detail: "PC1 (192.168.1.10) must reach PC2 (192.168.2.10).",
        check: reaches("pc1", "192.168.2.10"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.2.10", "192.168.2.1"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: [
          "hostname R1",
          "interface gigabitethernet0/0",
          "ip address 192.168.1.1 255.255.255.0",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.1.1.1 255.255.255.252",
          "ipv6 address 2001:db8:12::1/64",
          "no shutdown",
          "interface gigabitethernet0/2",
          "ip address 10.2.2.1 255.255.255.252",
          "no shutdown",
        ],
      },
      {
        id: "r2",
        label: "R2",
        model: "2911",
        preset: [
          "hostname R2",
          "ipv6 unicast-routing",
          "interface gigabitethernet0/0",
          "ip address 192.168.2.1 255.255.255.0",
          "ipv6 address 2001:db8:2::1/64",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.1.1.2 255.255.255.252",
          "ipv6 address 2001:db8:12::2/64",
          "no shutdown",
          "interface gigabitethernet0/2",
          "ip address 10.2.2.2 255.255.255.252",
          "no shutdown",
        ],
      },
    ],
    links: [
      ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/0"],
      ["pc2", "FastEthernet0", "r2", "GigabitEthernet0/0"],
      ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/1"],
      ["r1", "GigabitEthernet0/2", "r2", "GigabitEthernet0/2"],
    ],
    start: "r1",
  },
  {
    id: "exam-ip-services",
    domain: "4.0",
    title: "Exam lab: DHCP, NAT, NTP and syslog",
    level: "CCNA",
    topic: "Services",
    difficulty: "Medium",
    minutes: 12,
    summary: "Make the branch router the DHCP server, translate the LAN with PAT, sync its clock and send logs to a server.",
    scenario:
      "R1 Gi0/0 is the LAN (192.168.10.1/24) with two DHCP client PCs, and Gi0/1 connects to the ISP (203.0.113.2/30). R1 already has a default route to the ISP at 203.0.113.1, which is also an NTP server. The ISP only routes public addresses.",
    flagWord: "exam_services",
    tasks: [
      {
        title: "DHCP pool",
        detail: "On R1, create a DHCP pool for 192.168.10.0/24 with default router 192.168.10.1 and DNS server 8.8.8.8. Exclude 192.168.10.1 to 192.168.10.10 from the pool.",
        check: all(dhcpPool("r1", "192.168.10.0", "192.168.10.1"), dhcpPoolDns("r1", "192.168.10.0", "8.8.8.8"), dhcpExcludes("r1", "192.168.10.1"), dhcpExcludes("r1", "192.168.10.10")),
      },
      {
        title: "Clients get addresses",
        detail: "Both PCs must lease an address from 192.168.10.0/24 (run ipconfig /renew on each PC).",
        check: all(dhcpLeased("pc1", "192.168.10.0", MASK24), dhcpLeased("pc2", "192.168.10.0", MASK24)),
      },
      {
        title: "PAT",
        detail: "Translate 192.168.10.0/24 to R1's Gi0/1 address with NAT overload (Gi0/0 inside, Gi0/1 outside).",
        check: all(natRole("r1", "GigabitEthernet0/0", "inside"), natRole("r1", "GigabitEthernet0/1", "outside"), natOverload("r1")),
      },
      {
        title: "NTP",
        detail: "Make R1 an NTP client of 203.0.113.1. Its clock must be synchronised.",
        check: ntpSynced("r1"),
      },
      {
        title: "Syslog",
        detail: "Send R1's log messages to the syslog server at 192.168.10.50.",
        check: loggingHost("r1", "192.168.10.50"),
      },
      {
        title: "Connectivity",
        detail: "Both PCs must reach 8.8.8.8.",
        check: all(reaches("pc1", "8.8.8.8"), reaches("pc2", "8.8.8.8")),
      },
    ],
    devices: [
      dhcpPc("pc1", "PC1"),
      dhcpPc("pc2", "PC2"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: [
          "hostname R1",
          "interface gigabitethernet0/0",
          "ip address 192.168.10.1 255.255.255.0",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 203.0.113.2 255.255.255.252",
          "no shutdown",
          "ip route 0.0.0.0 0.0.0.0 203.0.113.1",
        ],
      },
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      {
        id: "isp",
        label: "ISP",
        model: "4331",
        preset: [
          "hostname ISP",
          "interface gigabitethernet0/0/0",
          "ip address 203.0.113.1 255.255.255.252",
          "no shutdown",
          "interface loopback 0",
          "ip address 8.8.8.8 255.255.255.255",
          "ntp master 3",
        ],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/1", "isp", "GigabitEthernet0/0/0"],
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
    ],
    start: "r1",
  },
  {
    id: "exam-device-security",
    domain: "5.0",
    title: "Exam lab: device access, ACL and Layer 2 security",
    level: "CCNA",
    topic: "Security",
    difficulty: "Hard",
    minutes: 14,
    summary: "Lock down management access with SSH, filter one host with an extended ACL and secure the access switch.",
    scenario:
      "R1 Gi0/0 is the user LAN (192.168.1.0/24) behind switch S1, and Gi0/1 is the server LAN (192.168.2.0/24) with the file server at 192.168.2.100. PC1 is 192.168.1.11 on S1 Fa0/1 and PC2 is 192.168.1.12 on S1 Fa0/2. S1's uplink to R1 is Gi0/1. Everything is addressed; nothing is secured.",
    flagWord: "exam_security",
    tasks: [
      {
        title: "Privileged access",
        detail: "On R1, set an enable secret and create local user admin with a secret password.",
        check: all(enableSecretSet("r1"), localUser("r1", "admin")),
      },
      {
        title: "SSH only",
        detail: "On R1, set domain name passpath.lab, generate RSA keys of at least 1024 bits, use SSH version 2, and allow only SSH with local login on the VTY lines.",
        check: all(domainAndKeys("r1"), sshV2("r1"), vtySshOnly("r1")),
      },
      {
        title: "Extended ACL",
        detail: "Create named extended ACL BLOCK-PC2 on R1 that denies PC2 (192.168.1.12) from reaching the server LAN 192.168.2.0/24 and permits all other traffic. Apply it inbound on Gi0/0.",
        check: all(aclKindIs("r1", "BLOCK-PC2", "extended"), aclApplied("r1", "GigabitEthernet0/0", "in", "BLOCK-PC2"), blocked("pc2", "192.168.2.100"), reaches("pc1", "192.168.2.100")),
      },
      {
        title: "Port security",
        detail: "On S1 Fa0/1 and Fa0/2, make each a static access port and enable port security: maximum 1 address, sticky learning, violation mode restrict.",
        check: all(
          portSecurity("s1", "FastEthernet0/1", { max: 1, sticky: true, violation: "restrict" }),
          portSecurity("s1", "FastEthernet0/2", { max: 1, sticky: true, violation: "restrict" })
        ),
      },
      {
        title: "DHCP snooping",
        detail: "On S1, enable DHCP snooping for VLAN 1 and trust only the uplink Gi0/1.",
        check: all(snoopingOn("s1", 1), snoopTrusted("s1", "GigabitEthernet0/1")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.11", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.1.12", "192.168.1.1"),
      pc("srv", "FILE-SRV", "192.168.2.100", "192.168.2.1"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: ["hostname R1", "interface gigabitethernet0/0", "ip address 192.168.1.1 255.255.255.0", "no shutdown", "interface gigabitethernet0/1", "ip address 192.168.2.1 255.255.255.0", "no shutdown"],
      },
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
      ["srv", "FastEthernet0", "r1", "GigabitEthernet0/1"],
    ],
    start: "r1",
  },

  /* ---------------- Addressing (domain 1.0) ---------------- */
  {
    id: "exam-addressing",
    domain: "1.0",
    title: "Exam lab: subnet and address a router (IPv4 and IPv6)",
    level: "CCNA",
    topic: "Fundamentals",
    difficulty: "Medium",
    minutes: 12,
    summary: "Work out the subnets from the host counts, address the router's interfaces with the first usable address, and add IPv6.",
    scenario:
      "You have 172.16.10.0/24 to share between three networks, allocated in this order from the start of the block, each as small as possible: LAN A (R1 Gi0/0) needs 100 hosts, LAN B (R1 Gi0/1) needs 50 hosts, and the link to R2 (R1 Gi0/2) is the last /30 in the block. R1 always takes the first usable address on each LAN; on the link, R1 takes the first usable and R2 already has the second. The PCs are already addressed. For IPv6, LAN A is 2001:db8:a::/64 and LAN B is 2001:db8:b::/64.",
    flagWord: "exam_subnets",
    tasks: [
      {
        title: "LAN A",
        detail: "Address R1 Gi0/0 with the first usable address of LAN A's subnet and bring it up.",
        check: all(ifaceIp("r1", "GigabitEthernet0/0", "172.16.10.1", "255.255.255.128"), ifaceUp("r1", "GigabitEthernet0/0")),
      },
      {
        title: "LAN B",
        detail: "Address R1 Gi0/1 with the first usable address of LAN B's subnet and bring it up.",
        check: all(ifaceIp("r1", "GigabitEthernet0/1", "172.16.10.129", "255.255.255.192"), ifaceUp("r1", "GigabitEthernet0/1")),
      },
      {
        title: "Link to R2",
        detail: "Address R1 Gi0/2 on the last /30 of the block and bring it up. R1 must reach R2.",
        check: all(ifaceIp("r1", "GigabitEthernet0/2", "172.16.10.253", "255.255.255.252"), reaches("pca", "172.16.10.254")),
      },
      {
        title: "IPv6",
        detail: "Enable IPv6 routing on R1. Give Gi0/0 2001:db8:a::1/64, and give Gi0/1 an address in 2001:db8:b::/64 built with EUI-64.",
        check: all(ipv6Routing("r1"), ipv6Addr("r1", "GigabitEthernet0/0", "2001:db8:a::1", 64), ipv6Addr("r1", "GigabitEthernet0/1", "2001:db8:b::", 64, true)),
      },
      {
        title: "Connectivity",
        detail: "PC-A must reach PC-B over IPv4 (172.16.10.140) and over IPv6 (SLAAC).",
        check: all(reaches("pca", "172.16.10.140"), reaches6("pca", "pcb")),
      },
    ],
    devices: [
      pc("pca", "PC-A", "172.16.10.10", "172.16.10.1", "255.255.255.128"),
      pc("pcb", "PC-B", "172.16.10.140", "172.16.10.129", "255.255.255.192"),
      { id: "r1", label: "R1", model: "2911", preset: ["hostname R1"] },
      {
        id: "r2",
        label: "R2",
        model: "2911",
        preset: ["hostname R2", "interface gigabitethernet0/0", "ip address 172.16.10.254 255.255.255.252", "no shutdown", "exit", "ip route 172.16.10.0 255.255.255.0 172.16.10.253"],
      },
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      { id: "s2", label: "S2", model: "2960", preset: ["hostname S2"] },
    ],
    links: [
      ["r1", "GigabitEthernet0/2", "r2", "GigabitEthernet0/0"],
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["r1", "GigabitEthernet0/1", "s2", "GigabitEthernet0/1"],
      ["pca", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pcb", "FastEthernet0", "s2", "FastEthernet0/1"],
    ],
    start: "r1",
  },

  /* ---------------- Hard: campus (domain 2.0) ---------------- */
  {
    id: "exam-hard-campus",
    domain: "2.0",
    title: "Exam lab (hard): campus switching with a Layer 3 core",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Hard",
    minutes: 18,
    summary: "Two access switches and a Layer 3 core: VLANs, an LACP bundle, trunks with a native VLAN, the root bridge, SVIs and port security.",
    scenario:
      "DSW1 is a Catalyst 3650 core. ASW1 connects to it with two links (ASW1 Gi0/1–2 to DSW1 Gi1/0/1–2) and ASW2 with one (ASW2 Gi0/1 to DSW1 Gi1/0/3). PC1 is on ASW1 Fa0/1 in VLAN 10 (192.168.10.10, gateway .1) and PC2 is on ASW2 Fa0/1 in VLAN 20 (192.168.20.10, gateway .1). VLAN 99 is the native VLAN on every trunk. Nothing is configured except the hostnames.",
    flagWord: "exam_campus",
    tasks: [
      {
        title: "VLANs",
        detail: "On all three switches, create VLAN 10 (USERS), VLAN 20 (VOICE) and VLAN 99 (NATIVE). Make ASW1 Fa0/1 an access port in VLAN 10 and ASW2 Fa0/1 an access port in VLAN 20.",
        check: all(
          vlanNamed("dsw1", 10, "USERS"),
          vlanNamed("dsw1", 20, "VOICE"),
          vlanNamed("dsw1", 99, "NATIVE"),
          vlanNamed("asw1", 10, "USERS"),
          vlanNamed("asw2", 20, "VOICE"),
          vlanNamed("asw1", 99, "NATIVE"),
          vlanNamed("asw2", 99, "NATIVE"),
          accessPort("asw1", "FastEthernet0/1", 10),
          accessPort("asw2", "FastEthernet0/1", 20)
        ),
      },
      {
        title: "LACP bundle",
        detail: "Bundle the two DSW1–ASW1 links into port-channel 1 with LACP (both links in the bundle).",
        check: all(bundled("dsw1", 1, 2, "LACP"), bundled("asw1", 1, 2, "LACP")),
      },
      {
        title: "Trunks",
        detail: "Make Port-channel 1 (both ends) and the DSW1–ASW2 link (both ends) static 802.1Q trunks with native VLAN 99, allowing only VLANs 10, 20 and 99.",
        check: all(
          trunk("dsw1", "Port-channel1"),
          trunk("asw1", "Port-channel1"),
          trunk("dsw1", "GigabitEthernet1/0/3"),
          trunk("asw2", "GigabitEthernet0/1"),
          nativeVlan("dsw1", "Port-channel1", 99),
          nativeVlan("asw1", "Port-channel1", 99),
          nativeVlan("dsw1", "GigabitEthernet1/0/3", 99),
          nativeVlan("asw2", "GigabitEthernet0/1", 99),
          allowedExactly("dsw1", "Port-channel1", [10, 20, 99]),
          allowedExactly("dsw1", "GigabitEthernet1/0/3", [10, 20, 99])
        ),
      },
      {
        title: "Root bridge",
        detail: "Make DSW1 the root bridge for VLANs 10 and 20. Both access switches must agree.",
        check: all(stpRootIs("asw1", 10, "dsw1"), stpRootIs("asw2", 20, "dsw1")),
      },
      {
        title: "Inter-VLAN routing",
        detail: "On DSW1, enable IP routing and create SVIs 192.168.10.1/24 (VLAN 10) and 192.168.20.1/24 (VLAN 20).",
        check: all(ipRouting("dsw1"), ifaceIp("dsw1", "Vlan10", "192.168.10.1", MASK24), ifaceIp("dsw1", "Vlan20", "192.168.20.1", MASK24), ifaceUp("dsw1", "Vlan20")),
      },
      {
        title: "Port security",
        detail: "On ASW2 Fa0/1: port security with at most 1 MAC address, sticky, violation mode protect.",
        check: portSecurity("asw2", "FastEthernet0/1", { max: 1, sticky: true, violation: "protect" }),
      },
      {
        title: "Connectivity",
        detail: "PC1 must reach PC2 (192.168.20.10).",
        check: all(reaches("pc1", "192.168.20.10"), bundled("dsw1", 1, 2), accessPort("asw2", "FastEthernet0/1", 20)),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.10", "192.168.10.1"),
      pc("pc2", "PC2", "192.168.20.10", "192.168.20.1"),
      { id: "dsw1", label: "DSW1", model: "3650", preset: ["hostname DSW1"] },
      { id: "asw1", label: "ASW1", model: "2960", preset: ["hostname ASW1"] },
      { id: "asw2", label: "ASW2", model: "2960", preset: ["hostname ASW2"] },
    ],
    links: [
      ["dsw1", "GigabitEthernet1/0/1", "asw1", "GigabitEthernet0/1"],
      ["dsw1", "GigabitEthernet1/0/2", "asw1", "GigabitEthernet0/2"],
      ["dsw1", "GigabitEthernet1/0/3", "asw2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "asw1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "asw2", "FastEthernet0/1"],
    ],
    start: "dsw1",
  },

  /* ---------------- Hard: routing (domain 3.0) ---------------- */
  {
    id: "exam-hard-routing",
    domain: "3.0",
    title: "Exam lab (hard): OSPF with a backup path and IPv6 routes",
    level: "CCNA",
    topic: "Routing",
    difficulty: "Hard",
    minutes: 18,
    summary: "OSPF on three routers with router IDs, point-to-point links, a passive LAN and a shared default route, plus a floating static backup and IPv6 static routes.",
    scenario:
      "R1 connects to R2 (R1 Gi0/1 10.0.12.1/30 – R2 Gi0/0 10.0.12.2) and to R3 (R1 Gi0/2 10.0.13.1/30 – R3 Gi0/0 10.0.13.2). R2 connects to R3 (R2 Gi0/1 10.0.23.1/30 – R3 Gi0/1 10.0.23.2). R1's LAN is 192.168.1.0/24 on Gi0/0 with PC1. R3 Gi0/2 (203.0.113.2/30) goes to the ISP (203.0.113.1), which hosts 8.8.8.8 and routes 192.168.0.0/16 and 10.0.0.0/8 back to R3. IPv6 runs on the R1–R2 link (2001:db8:12::1 and ::2) and on R1's LAN (2001:db8:1::1/64), and R2 has a loopback 2001:db8:22::22/128. All interfaces are addressed and up; nothing else is configured.",
    flagWord: "exam_backbone",
    tasks: [
      {
        title: "OSPF everywhere",
        detail: "Run OSPF process 1 in area 0 on R1, R2 and R3 with router IDs 1.1.1.1, 2.2.2.2 and 3.3.3.3. Advertise every 10.0.x.x link and R1's LAN (not the ISP link). Every router must have two FULL neighbors.",
        check: all(ospfRid("r1", "1.1.1.1"), ospfRid("r2", "2.2.2.2"), ospfRid("r3", "3.3.3.3"), ospfFull("r1", 2), ospfFull("r2", 2), ospfFull("r3", 2)),
      },
      {
        title: "Tune the links",
        detail: "Make R1's LAN interface passive, and set the OSPF network type to point-to-point on both ends of the R1–R3 link.",
        check: all(ospfPassive("r1", "GigabitEthernet0/0"), ospfP2p("r1", "GigabitEthernet0/2"), ospfP2p("r3", "GigabitEthernet0/0"), ospfFull("r1", 2)),
      },
      {
        title: "Share the default route",
        detail: "Give R3 a default route to the ISP and advertise it into OSPF. R1 must learn it as O*E2.",
        check: all(routeIs("r1", "0.0.0.0", 0, "O*E2"), staticRoute("r3", "0.0.0.0", "0.0.0.0", "203.0.113.1")),
      },
      {
        title: "Floating static backup",
        detail: "On R1, add a backup default route through R2 (10.0.12.2) with administrative distance 250, so it's only used if OSPF loses the default route.",
        check: all(staticRoute("r1", "0.0.0.0", "0.0.0.0", "10.0.12.2", 250), routeIs("r1", "0.0.0.0", 0, "O*E2")),
      },
      {
        title: "IPv6 static routes",
        detail: "Enable IPv6 routing on R1 and R2. On R1, add a static route to 2001:db8:22::22/128 through 2001:db8:12::2; on R2, add a static route to 2001:db8:1::/64 through 2001:db8:12::1.",
        check: all(ipv6Routing("r1"), ipv6Routing("r2"), ipv6Route("r1", "2001:db8:22::22", 128, "2001:db8:12::2"), ipv6Route("r2", "2001:db8:1::", 64, "2001:db8:12::1")),
      },
      {
        title: "Connectivity",
        detail: "PC1 must reach 8.8.8.8.",
        check: reaches("pc1", "8.8.8.8"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: [
          "hostname R1",
          "interface gigabitethernet0/0",
          "ip address 192.168.1.1 255.255.255.0",
          "ipv6 address 2001:db8:1::1/64",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.0.12.1 255.255.255.252",
          "ipv6 address 2001:db8:12::1/64",
          "no shutdown",
          "interface gigabitethernet0/2",
          "ip address 10.0.13.1 255.255.255.252",
          "no shutdown",
        ],
      },
      {
        id: "r2",
        label: "R2",
        model: "2911",
        preset: [
          "hostname R2",
          "interface gigabitethernet0/0",
          "ip address 10.0.12.2 255.255.255.252",
          "ipv6 address 2001:db8:12::2/64",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.0.23.1 255.255.255.252",
          "no shutdown",
          "interface loopback 0",
          "ipv6 address 2001:db8:22::22/128",
        ],
      },
      {
        id: "r3",
        label: "R3",
        model: "2911",
        preset: [
          "hostname R3",
          "interface gigabitethernet0/0",
          "ip address 10.0.13.2 255.255.255.252",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.0.23.2 255.255.255.252",
          "no shutdown",
          "interface gigabitethernet0/2",
          "ip address 203.0.113.2 255.255.255.252",
          "no shutdown",
        ],
      },
      {
        id: "isp",
        label: "ISP",
        model: "4331",
        preset: [
          "hostname ISP",
          "interface gigabitethernet0/0/0",
          "ip address 203.0.113.1 255.255.255.252",
          "no shutdown",
          "interface loopback 0",
          "ip address 8.8.8.8 255.255.255.255",
          "exit",
          "ip route 192.168.0.0 255.255.0.0 203.0.113.2",
          "ip route 10.0.0.0 255.0.0.0 203.0.113.2",
        ],
      },
    ],
    links: [
      ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/0"],
      ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/0"],
      ["r1", "GigabitEthernet0/2", "r3", "GigabitEthernet0/0"],
      ["r2", "GigabitEthernet0/1", "r3", "GigabitEthernet0/1"],
      ["r3", "GigabitEthernet0/2", "isp", "GigabitEthernet0/0/0"],
    ],
    start: "r1",
  },

  /* ---------------- Hard: edge services (domain 4.0) ---------------- */
  {
    id: "exam-hard-edge",
    domain: "4.0",
    title: "Exam lab (hard): branch edge with router-on-a-stick, DHCP and PAT",
    level: "CCNA",
    topic: "Services",
    difficulty: "Hard",
    minutes: 18,
    summary: "One router does it all: routes two VLANs on subinterfaces, serves DHCP to both, translates both to the internet, syncs its clock and logs to a server.",
    scenario:
      "R1 Gi0/0 is a trunk to S1, which has PC1 on Fa0/1 (VLAN 10) and PC2 on Fa0/2 (VLAN 20); both PCs use DHCP. VLAN 10 is 192.168.10.0/24 and VLAN 20 is 192.168.20.0/24, with R1 as .1 in each. R1 Gi0/1 (203.0.113.2/30) goes to the ISP (203.0.113.1), which hosts 8.8.8.8 and is also an NTP server; the ISP only routes public addresses. The syslog server will be 192.168.10.50. Only the hostnames are configured.",
    flagWord: "exam_edge",
    tasks: [
      {
        title: "Switch side",
        detail: "On S1, create VLANs 10 and 20, put Fa0/1 in VLAN 10 and Fa0/2 in VLAN 20, and make Gi0/1 a static trunk.",
        check: all(accessPort("s1", "FastEthernet0/1", 10), accessPort("s1", "FastEthernet0/2", 20), trunk("s1", "GigabitEthernet0/1")),
      },
      {
        title: "Router-on-a-stick",
        detail: "On R1, create subinterfaces Gi0/0.10 and Gi0/0.20 for VLANs 10 and 20 with addresses .1 in each subnet, and bring Gi0/0 up.",
        check: all(
          dot1q("r1", "GigabitEthernet0/0.10", 10),
          dot1q("r1", "GigabitEthernet0/0.20", 20),
          ifaceIp("r1", "GigabitEthernet0/0.10", "192.168.10.1", MASK24),
          ifaceIp("r1", "GigabitEthernet0/0.20", "192.168.20.1", MASK24),
          ifaceUp("r1", "GigabitEthernet0/0.20")
        ),
      },
      {
        title: "DHCP for both VLANs",
        detail: "Create a DHCP pool for each VLAN (default router .1, DNS 8.8.8.8) and exclude .1 to .20 in each. Both PCs must lease an address (ipconfig /renew).",
        check: all(
          dhcpPool("r1", "192.168.10.0", "192.168.10.1"),
          dhcpPool("r1", "192.168.20.0", "192.168.20.1"),
          dhcpExcludes("r1", "192.168.10.20"),
          dhcpExcludes("r1", "192.168.20.20"),
          dhcpLeased("pc1", "192.168.10.0", MASK24),
          dhcpLeased("pc2", "192.168.20.0", MASK24)
        ),
      },
      {
        title: "PAT",
        detail: "Address Gi0/1 (203.0.113.2/30), add a default route to the ISP, and translate both VLANs to Gi0/1's address with NAT overload.",
        check: all(ifaceIp("r1", "GigabitEthernet0/1", "203.0.113.2", ROUTER_LINK), natRole("r1", "GigabitEthernet0/1", "outside"), natRole("r1", "GigabitEthernet0/0.10", "inside"), natRole("r1", "GigabitEthernet0/0.20", "inside"), natOverload("r1")),
      },
      {
        title: "NTP and syslog",
        detail: "Make R1 an NTP client of 203.0.113.1 (its clock must be synchronised) and send its logs to 192.168.10.50.",
        check: all(ntpSynced("r1"), loggingHost("r1", "192.168.10.50")),
      },
      {
        title: "Connectivity",
        detail: "Both PCs must reach 8.8.8.8.",
        check: all(reaches("pc1", "8.8.8.8"), reaches("pc2", "8.8.8.8")),
      },
    ],
    devices: [
      dhcpPc("pc1", "PC1"),
      dhcpPc("pc2", "PC2"),
      { id: "r1", label: "R1", model: "2911", preset: ["hostname R1"] },
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      {
        id: "isp",
        label: "ISP",
        model: "4331",
        preset: ["hostname ISP", "interface gigabitethernet0/0/0", "ip address 203.0.113.1 255.255.255.252", "no shutdown", "interface loopback 0", "ip address 8.8.8.8 255.255.255.255", "exit", "ntp master 3"],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/1", "isp", "GigabitEthernet0/0/0"],
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
    ],
    start: "r1",
  },
  EXAM_ACL_TROUBLESHOOT,
];

export function findExamLab(id: string) {
  return EXAM_LABS.find((lab) => lab.id === id);
}

import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, dhcpPc, type Draft } from "./kit";
import type { LabDeviceSpec } from "../labs";

const PLAN =
  "Plan (IPv4 / IPv6). R1 Gi0/0 to the ISP: 203.0.113.2/30 and 2001:db8:ffff::2/64 (ISP is .1 and ::1). R1 Gi0/1 to R2 Gi0/0: 10.0.12.1/30 – 10.0.12.2/30 and 2001:db8:12::1/64 – 2001:db8:12::2/64. Campus A on R1 Gi0/2: 192.168.1.1/24 and 2001:db8:a::1/64, through SW-A (Gi0/1 to R1, PC-A on Fa0/1). Campus B on R2 Gi0/1: 192.168.2.1/24 and 2001:db8:b::1/64, through SW-B (Gi0/1 to R2, PC-B on Fa0/1). Every router interface also gets a fixed link-local address: FE80::1 on R1, FE80::2 on R2. PCs get IPv4 by DHCP from their own router and IPv6 by SLAAC. OSPFv2 and OSPFv3 both use process 1, area 0, router IDs 1.1.1.1 (R1) and 2.2.2.2 (R2).";

const LINKS: LabSpec["links"] = [
  ["r1", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/0"],
  ["r1", "GigabitEthernet0/2", "swa", "GigabitEthernet0/1"],
  ["r2", "GigabitEthernet0/1", "swb", "GigabitEthernet0/1"],
  ["pca", "FastEthernet0", "swa", "FastEthernet0/1"],
  ["pcb", "FastEthernet0", "swb", "FastEthernet0/1"],
];

const ISP: LabDeviceSpec = {
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: [
    "hostname ISP",
    "ipv6 unicast-routing",
    "interface gigabitethernet0/0/0",
    "ip address 203.0.113.1 255.255.255.252",
    "ipv6 address 2001:db8:ffff::1/64",
    "no shutdown",
    "interface loopback 0",
    "ip address 8.8.8.8 255.255.255.255",
    "exit",
    "ipv6 route 2001:db8::/32 2001:db8:ffff::2",
  ],
};
const PCS = [dhcpPc("pca", "PC-A"), dhcpPc("pcb", "PC-B")];
const ALL = ["r1", "r2", "swa", "swb"];

export const DUALSTACK: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-dualstack-build",
    title: "Mega build: the university goes dual-stack",
    difficulty: "Hard",
    minutes: 75,
    summary: "IPv4 and IPv6 side by side on two routers: OSPFv2 and OSPFv3, DHCP and SLAAC, EUI-free link-locals, PAT for IPv4 and plain routing for IPv6.",
    scenario: `The university's two campuses are moving to IPv6 without giving up IPv4. Both must work end to end: each campus reaches the other and the ISP over both protocols. Every device is at factory defaults; the ISP is live on both. ${PLAN}`,
    flagWord: "campus_dual_stack",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name the devices R1, R2, SW-A and SW-B, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("r1", "R1"), c.hostname("r2", "R2"), c.hostname("swa", "SW-A"), c.hostname("swb", "SW-B"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "IPv4 addressing",
        detail: "Give every router interface its IPv4 address from the plan and bring it up.",
        check: c.all(c.ifaceIp("r1", "GigabitEthernet0/0", "203.0.113.2", MASK30), c.ifaceIp("r1", "GigabitEthernet0/1", "10.0.12.1", MASK30), c.ifaceIp("r1", "GigabitEthernet0/2", "192.168.1.1", MASK24), c.ifaceIp("r2", "GigabitEthernet0/0", "10.0.12.2", MASK30), c.ifaceIp("r2", "GigabitEthernet0/1", "192.168.2.1", MASK24), c.reaches("r1", "10.0.12.2")),
      },
      {
        title: "OSPFv2, a way out and PAT",
        detail: "Run OSPF 1 in area 0 on both routers with the plan's router IDs, LANs passive. R1 gets a default route to the ISP, advertises it into OSPF, and PATs 192.168.0.0/16 (access list 1) to Gi0/0.",
        check: c.all(c.ospfNbrFull("r1", "2.2.2.2"), c.ospfPassive("r2", "GigabitEthernet0/1"), c.routeIs("r2", "0.0.0.0", 0, "O*E2"), c.routeIs("r1", "192.168.2.0", 24, "O"), c.natOverload("r1")),
      },
      {
        title: "DHCP for IPv4",
        detail: "R1 serves pool CAMPUS-A and R2 pool CAMPUS-B (router .1, DNS 8.8.8.8, .1–.10 excluded). Renew on PC-A and PC-B.",
        check: c.all(c.dhcpPool("r1", "192.168.1.0", "192.168.1.1"), c.dhcpPool("r2", "192.168.2.0", "192.168.2.1"), c.dhcpLeased("pca", "192.168.1.0", MASK24), c.dhcpLeased("pcb", "192.168.2.0", MASK24), c.reaches("pca", "8.8.8.8"), c.reaches("pcb", "192.168.1.1")),
      },
      {
        title: "IPv6 addressing",
        detail: "Turn on IPv6 routing on both routers and give every router interface its global IPv6 address from the plan.",
        check: c.all(
          c.ipv6Routing("r1"),
          c.ipv6Routing("r2"),
          c.ipv6Addr("r1", "GigabitEthernet0/0", "2001:db8:ffff::2", 64),
          c.ipv6Addr("r1", "GigabitEthernet0/1", "2001:db8:12::1", 64),
          c.ipv6Addr("r1", "GigabitEthernet0/2", "2001:db8:a::1", 64),
          c.ipv6Addr("r2", "GigabitEthernet0/0", "2001:db8:12::2", 64),
          c.ipv6Addr("r2", "GigabitEthernet0/1", "2001:db8:b::1", 64)
        ),
      },
      {
        title: "Readable link-locals",
        detail: "Set the link-local address of every router interface: FE80::1 on all of R1's, FE80::2 on all of R2's.",
        check: c.all(...["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2"].map((name) => c.ipv6LinkLocal("r1", name, "fe80::1")), c.ipv6LinkLocal("r2", "GigabitEthernet0/0", "fe80::2"), c.ipv6LinkLocal("r2", "GigabitEthernet0/1", "fe80::2")),
      },
      {
        title: "OSPFv3",
        detail: "Run OSPFv3 process 1 (router IDs as in the plan) on R1 Gi0/1 and Gi0/2 and R2 Gi0/0 and Gi0/1, all in area 0, with the LAN interfaces passive.",
        check: c.all(c.ospf6Rid("r1", "1.1.1.1"), c.ospf6Full("r1", "2.2.2.2"), c.ospf6Passive("r2", "GigabitEthernet0/1"), c.ospf6Route("r1", "2001:db8:b::", 64), c.ospf6Route("r2", "2001:db8:a::", 64)),
      },
      {
        title: "IPv6 to the internet",
        detail: "R1 gets an IPv6 default route to the ISP (2001:db8:ffff::1); R2 gets one to R1 (2001:db8:12::1). Both PCs pick up IPv6 addresses by SLAAC on their own.",
        check: c.all(c.ipv6Route("r1", "::", 0, "2001:db8:ffff::1"), c.ipv6Route("r2", "::", 0, "2001:db8:12::1"), c.reaches6("pca", "pcb"), c.reaches6("pcb", "isp")),
      },
      {
        title: "Prove it and save",
        detail: "From PC-A ping 8.8.8.8 and PC-B's IPv6 address; from PC-B ping the ISP's IPv6 address (2001:db8:ffff::1). Save all four devices.",
        check: c.all(c.reaches("pca", "8.8.8.8"), c.reaches6("pca", "pcb"), c.reaches6("pcb", "isp"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("r1", "R1", "2911"), blank("r2", "R2", "2911"), blank("swa", "SW-A", "2960"), blank("swb", "SW-B", "2960"), ISP],
    links: LINKS,
    start: "r1",
  },

  /* ============ Fix ============ */
  {
    id: "mega-dualstack-fix",
    title: "Mega fix: IPv6 day one",
    difficulty: "Hard",
    minutes: 50,
    summary: "The dual-stack campus, broken in both protocols: a router that stopped routing IPv6, an OSPFv3 area mismatch, a wrong prefix length, a bad default route and a missing IPv4 network.",
    scenario: `The university switched on IPv6 this morning using the dual-stack design from the build lab, and the help desk is busy. The enable secret on every device is ${SECRET}. Campus B's PCs have no IPv6 address at all, campus A's PC has none either, nothing IPv6 leaves the campus, and on IPv4 campus A can't reach campus B. ${PLAN}`,
    flagWord: "campus_ipv6_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ipv6 interface brief and show ipv6 route on both routers, show ipv6 ospf neighbor on R1 and show ip route on R1.",
        check: c.all(c.ran("r1", /^show ipv6 interface brief$/), c.ran("r2", /^show ipv6 interface brief$/), c.ran("r1", /^show ipv6 route/), c.ran("r1", /^show ipv6 ospf neighbor$/), c.ran("r1", /^show ip route/)),
      },
      {
        title: "Campus B has no IPv6",
        detail: "R2 has IPv6 addresses but sends no router advertisements and forwards nothing. Fix it.",
        check: c.all(c.ipv6Routing("r2"), c.reaches6("pcb", "r2")),
      },
      {
        title: "Campus A has no IPv6",
        detail: "PC-A can't build a SLAAC address from what R1 advertises. Fix R1's campus A address.",
        check: c.all(c.ipv6Addr("r1", "GigabitEthernet0/2", "2001:db8:a::1", 64), c.not(c.ipv6Addr("r1", "GigabitEthernet0/2", "2001:db8:a::1", 63)), c.reaches6("pca", "r1")),
      },
      {
        title: "No OSPFv3 neighbours",
        detail: "R1 and R2 never become OSPFv3 neighbours. Find the mismatch and fix it.",
        check: c.all(c.ospf6Full("r1", "2.2.2.2"), c.reaches6("pca", "pcb")),
      },
      {
        title: "IPv6 can't leave",
        detail: "Inside traffic works; nothing reaches the ISP over IPv6. Fix R1's default route.",
        check: c.all(c.ipv6Route("r1", "::", 0, "2001:db8:ffff::1"), c.reaches6("pcb", "isp")),
      },
      {
        title: "IPv4: A can't reach B",
        detail: "Over IPv4, campus A reaches the internet but not campus B. Fix the routing.",
        check: c.all(c.routeIs("r1", "192.168.2.0", 24, "O"), c.reaches("pca", "192.168.2.1")),
      },
      {
        title: "Prove it and save",
        detail: "From PC-A ping 8.8.8.8 and PC-B over IPv6; from PC-B ping 2001:db8:ffff::1. Save both routers.",
        check: c.all(c.reaches("pca", "8.8.8.8"), c.reaches6("pca", "pcb"), c.reaches6("pcb", "isp"), c.saved("r1"), c.saved("r2")),
      },
    ],
    devices: [...PCS, derived("r1", "R1", "2911"), derived("r2", "R2", "2911"), derived("swa", "SW-A", "2960"), derived("swb", "SW-B", "2960"), ISP],
    links: LINKS,
    start: "r2",
  },
];

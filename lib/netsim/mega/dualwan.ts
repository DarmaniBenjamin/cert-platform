import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK30, SECRET, blank, derived, dhcpPc, pc, type Draft } from "./kit";

const MASK25 = "255.255.255.128";
const PLAN =
  "Plan (IPv4 / IPv6). The company owns 192.0.2.0/24 and 2001:db8:100::/48, so there is no NAT. EDGE (2911) Gi0/0 is the fibre line: 203.0.113.2/30 and 2001:db8:f::2/64 (ISP .1 and ::1). EDGE Gi0/2 is the backup LTE line: 198.51.100.2/30 and 2001:db8:e::2/64 (ISP .1 and ::1). EDGE Gi0/1 trunks to SW Gi0/1: VLAN 10 STAFF 192.0.2.0/25 and 2001:db8:100:10::/64, VLAN 20 SERVERS 192.0.2.128/25 and 2001:db8:100:20::/64 (EDGE is .1 / .129 and ::1). SW: STAFF-PC on Fa0/1 (DHCP and SLAAC), the BACKUP-SRV on Fa0/2 at 192.0.2.130 (gateway .129, SLAAC). Out on the internet: 8.8.8.8 and 2001:4860:4860::8888, and the off-site backup service 9.9.9.9.";

const LINKS: LabSpec["links"] = [
  ["edge", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["edge", "GigabitEthernet0/2", "isp", "GigabitEthernet0/0/1"],
  ["edge", "GigabitEthernet0/1", "sw", "GigabitEthernet0/1"],
  ["staff", "FastEthernet0", "sw", "FastEthernet0/1"],
  ["srv", "FastEthernet0", "sw", "FastEthernet0/2"],
];

const ISP: LabDeviceSpec = {
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: [
    "hostname ISP",
    "ipv6 unicast-routing",
    "interface gigabitethernet0/0/0",
    "description FIBRE to the customer",
    "ip address 203.0.113.1 255.255.255.252",
    "ipv6 address 2001:db8:f::1/64",
    "no shutdown",
    "interface gigabitethernet0/0/1",
    "description LTE backup to the customer",
    "ip address 198.51.100.1 255.255.255.252",
    "ipv6 address 2001:db8:e::1/64",
    "no shutdown",
    "interface loopback 0",
    "ip address 8.8.8.8 255.255.255.255",
    "ipv6 address 2001:4860:4860::8888/128",
    "interface loopback 1",
    "ip address 9.9.9.9 255.255.255.255",
    "exit",
    "ip route 192.0.2.0 255.255.255.0 203.0.113.2",
    "ip route 192.0.2.0 255.255.255.0 198.51.100.2 5",
    "ipv6 route 2001:db8:100::/48 2001:db8:f::2",
    "ipv6 route 2001:db8:100::/48 2001:db8:e::2 5",
  ],
};
const HOSTS = [dhcpPc("staff", "STAFF-PC"), pc("srv", "BACKUP-SRV", "192.0.2.130", "192.0.2.129", MASK25)];

export const DUALWAN: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-dualwan-build",
    title: "Mega build: fibre with an LTE backup, on both protocols",
    difficulty: "Hard",
    minutes: 60,
    summary: "Two internet lines and two IP versions: primary and floating static default routes for IPv4 and IPv6, a host route that pins backup traffic to one line, router-on-a-stick dual stack with DHCP and SLAAC, and a real failover test.",
    scenario: `An architecture firm can't afford to be offline, so it pays for fibre plus an LTE backup from the same provider, and it has its own public IPv4 and IPv6 blocks. Traffic normally uses the fibre; if the fibre dies, everything must move to LTE by itself, on both protocols. The nightly off-site backups go over LTE on purpose so they never slow the fibre. EDGE and SW are at factory defaults; the ISP is live. ${PLAN}`,
    flagWord: "never_offline",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name EDGE and SW, set the enable secret ${SECRET} and turn off DNS lookups on both.`,
        check: c.all(c.hostname("edge", "EDGE"), c.hostname("sw", "SW"), c.enableSecretSet("edge"), c.enableSecretSet("sw")),
      },
      {
        title: "The switch",
        detail: "On SW: VLAN 10 STAFF and VLAN 20 SERVERS, Fa0/1 access VLAN 10, Fa0/2 access VLAN 20, Gi0/1 a trunk.",
        check: c.all(c.vlanNamed("sw", 10, "STAFF"), c.vlanNamed("sw", 20, "SERVERS"), c.accessPort("sw", "FastEthernet0/1", 10), c.accessPort("sw", "FastEthernet0/2", 20), c.trunk("sw", "GigabitEthernet0/1")),
      },
      {
        title: "Both internet lines, both protocols",
        detail: "Turn on IPv6 routing on EDGE and give Gi0/0 and Gi0/2 their IPv4 and IPv6 addresses. Describe them FIBRE and LTE BACKUP.",
        check: c.all(
          c.ipv6Routing("edge"),
          c.ifaceIp("edge", "GigabitEthernet0/0", "203.0.113.2", MASK30),
          c.ifaceIp("edge", "GigabitEthernet0/2", "198.51.100.2", MASK30),
          c.ipv6Addr("edge", "GigabitEthernet0/0", "2001:db8:f::2", 64),
          c.ipv6Addr("edge", "GigabitEthernet0/2", "2001:db8:e::2", 64),
          c.reaches("edge", "198.51.100.1")
        ),
      },
      {
        title: "Dual-stack gateways",
        detail: "EDGE Gi0/1.10 and Gi0/1.20 with both addresses from the plan. A DHCP pool STAFF for VLAN 10 (router .1, DNS 8.8.8.8, .1–.10 excluded). Renew on STAFF-PC; it should also get an IPv6 address by SLAAC.",
        check: c.all(c.dot1q("edge", "GigabitEthernet0/1.20", 20), c.ipv6Addr("edge", "GigabitEthernet0/1.10", "2001:db8:100:10::1", 64), c.ipv6Addr("edge", "GigabitEthernet0/1.20", "2001:db8:100:20::1", 64), c.dhcpLeased("staff", "192.0.2.0", MASK25), c.reaches("staff", "192.0.2.130")),
      },
      {
        title: "Fibre first, LTE if it fails",
        detail: "IPv4: a default route via the fibre (203.0.113.1) and a floating default via LTE (198.51.100.1) with distance 10. IPv6: the same, ::/0 via 2001:db8:f::1 and a floating ::/0 via 2001:db8:e::1 with distance 10.",
        check: c.all(
          c.staticRoute("edge", "0.0.0.0", "0.0.0.0", "203.0.113.1"),
          c.staticRoute("edge", "0.0.0.0", "0.0.0.0", "198.51.100.1", 10),
          c.ipv6RouteDist("edge", "::", 0, "2001:db8:f::1", 1),
          c.ipv6RouteDist("edge", "::", 0, "2001:db8:e::1", 10),
          c.reaches("staff", "8.8.8.8"),
          c.reaches6Ip("staff", "2001:4860:4860::8888")
        ),
      },
      {
        title: "Backups always ride LTE",
        detail: "Add a host route so traffic to the backup service 9.9.9.9 always uses the LTE line, even when the fibre is up.",
        check: c.all(c.staticRoute("edge", "9.9.9.9", "255.255.255.255", "198.51.100.1"), c.reaches("srv", "9.9.9.9")),
      },
      {
        title: "Pull the fibre",
        detail: "Test it for real: shut Gi0/0, check show ip route and show ipv6 route, ping 8.8.8.8 and 2001:4860:4860::8888 from STAFF-PC, then bring Gi0/0 back up.",
        check: c.all(
          c.survivesShut("edge", "GigabitEthernet0/0", "staff", "8.8.8.8"),
          c.survivesShut("edge", "GigabitEthernet0/0", "staff", "2001:4860:4860::8888", true),
          c.ran("edge", /^show ipv6 route/),
          c.ifaceEnabled("edge", "GigabitEthernet0/0")
        ),
      },
      {
        title: "Prove it and save",
        detail: "From STAFF-PC ping 8.8.8.8 and 2001:4860:4860::8888, from BACKUP-SRV ping 9.9.9.9, then save EDGE and SW.",
        check: c.all(c.reaches("staff", "8.8.8.8"), c.reaches6Ip("staff", "2001:4860:4860::8888"), c.reaches("srv", "9.9.9.9"), c.saved("edge"), c.saved("sw")),
      },
    ],
    devices: [...HOSTS, blank("edge", "EDGE", "2911"), blank("sw", "SW", "2960"), ISP],
    links: LINKS,
    start: "edge",
  },

  /* ============ Fix ============ */
  {
    id: "mega-dualwan-fix",
    title: "Mega fix: the firm is paying for fibre and using LTE",
    difficulty: "Hard",
    minutes: 40,
    summary: "The fibre-plus-LTE office with four faults: a primary route that lost to the floating one, an IPv6 backup route that can never work, backups going over the fibre, and a server VLAN missing from the trunk and a staff LAN with no IPv6.",
    scenario: `The firm's LTE bill tripled last month and the provider says all their traffic comes over LTE. Staff also say IPv6 sites don't work, and the backup server is unreachable. The enable secret on both devices is ${SECRET}. ${PLAN}`,
    flagWord: "fibre_first",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip route and show ipv6 route on EDGE, and show interfaces trunk on SW.",
        check: c.all(c.ran("edge", /^show ip route/), c.ran("edge", /^show ipv6 route/), c.ran("sw", /^show interfaces trunk$/)),
      },
      {
        title: "Everything goes out LTE",
        detail: "The fibre default route was given a worse distance than the LTE one. Put it back to the normal distance so the fibre wins.",
        check: c.all(c.staticRoute("edge", "0.0.0.0", "0.0.0.0", "203.0.113.1", 1), c.not(c.staticRoute("edge", "0.0.0.0", "0.0.0.0", "203.0.113.1", 20)), c.routeIs("edge", "0.0.0.0", 0)),
      },
      {
        title: "No IPv6 for staff",
        detail: "STAFF-PC has no IPv6 address. Find out why and fix it.",
        check: c.all(c.ipv6Addr("edge", "GigabitEthernet0/1.10", "2001:db8:100:10::1", 64), c.reaches6Ip("staff", "2001:4860:4860::8888")),
      },
      {
        title: "The server is unreachable",
        detail: "BACKUP-SRV can't even reach its gateway. Fix it.",
        check: c.all(c.allowedIncludes("sw", "GigabitEthernet0/1", [20]), c.reaches("srv", "192.0.2.129")),
      },
      {
        title: "Backups go over the fibre",
        detail: "The host route for 9.9.9.9 points at the wrong line.",
        check: c.all(c.staticRoute("edge", "9.9.9.9", "255.255.255.255", "198.51.100.1"), c.not(c.staticRoute("edge", "9.9.9.9", "255.255.255.255", "203.0.113.1"))),
      },
      {
        title: "IPv6 would never fail over",
        detail: "The floating IPv6 default route can never be used. Find out why (shut Gi0/0 and look) and fix it; leave Gi0/0 up when you finish.",
        check: c.all(c.ipv6RouteDist("edge", "::", 0, "2001:db8:e::1", 10), c.survivesShut("edge", "GigabitEthernet0/0", "staff", "2001:4860:4860::8888", true), c.ifaceEnabled("edge", "GigabitEthernet0/0")),
      },
      {
        title: "Prove it and save",
        detail: "From STAFF-PC ping 8.8.8.8 and 2001:4860:4860::8888, from BACKUP-SRV ping 9.9.9.9, then save EDGE and SW.",
        check: c.all(c.reaches("staff", "8.8.8.8"), c.reaches6Ip("staff", "2001:4860:4860::8888"), c.reaches("srv", "9.9.9.9"), c.saved("edge"), c.saved("sw")),
      },
    ],
    devices: [...HOSTS, derived("edge", "EDGE", "2911"), derived("sw", "SW", "2960"), ISP],
    links: LINKS,
    start: "edge",
  },
];

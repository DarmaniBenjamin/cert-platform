import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK30, SECRET, blank, derived, dhcpPc, pc, type Draft } from "./kit";

const MASK25 = "255.255.255.128";
const PLAN =
  "Plan. The marina owns 192.0.2.0/24: VLAN 10 OFFICE 192.0.2.0/25 (gateway .1) and VLAN 20 GUEST 192.0.2.128/25 (gateway .129). EDGE (2911) Gi0/0 to ISP-A: 203.0.113.2/30 (ISP-A is .1). EDGE Gi0/2 to ISP-B: 198.51.100.2/30 (ISP-B is .1). EDGE Gi0/1 trunks to SW Gi0/1. SW: OFFICE-PC on Fa0/1 (VLAN 10, DHCP), GUEST-PHONE on Fa0/2 (VLAN 20, DHCP), the PRINTER on Fa0/3 at 192.0.2.50 (VLAN 10). The internet beyond both ISPs answers on 8.8.8.8.";

const LINKS: LabSpec["links"] = [
  ["edge", "GigabitEthernet0/0", "ispa", "GigabitEthernet0/0/0"],
  ["edge", "GigabitEthernet0/2", "ispb", "GigabitEthernet0/0/0"],
  ["edge", "GigabitEthernet0/1", "sw", "GigabitEthernet0/1"],
  ["ispa", "GigabitEthernet0/0/1", "cloud", "GigabitEthernet0/0/0"],
  ["ispb", "GigabitEthernet0/0/1", "cloud", "GigabitEthernet0/0/1"],
  ["office", "FastEthernet0", "sw", "FastEthernet0/1"],
  ["guest", "FastEthernet0", "sw", "FastEthernet0/2"],
  ["printer", "FastEthernet0", "sw", "FastEthernet0/3"],
];

const PROVIDERS: LabDeviceSpec[] = [
  {
    id: "ispa",
    label: "ISP-A",
    model: "4331",
    preset: ["hostname ISP-A", "interface gigabitethernet0/0/0", "ip address 203.0.113.1 255.255.255.252", "no shutdown", "interface gigabitethernet0/0/1", "ip address 10.255.1.1 255.255.255.252", "no shutdown", "exit", "ip route 192.0.2.0 255.255.255.0 203.0.113.2", "ip route 0.0.0.0 0.0.0.0 10.255.1.2"],
  },
  {
    id: "ispb",
    label: "ISP-B",
    model: "4331",
    preset: ["hostname ISP-B", "interface gigabitethernet0/0/0", "ip address 198.51.100.1 255.255.255.252", "no shutdown", "interface gigabitethernet0/0/1", "ip address 10.255.2.1 255.255.255.252", "no shutdown", "exit", "ip route 192.0.2.0 255.255.255.0 198.51.100.2", "ip route 0.0.0.0 0.0.0.0 10.255.2.2"],
  },
  {
    id: "cloud",
    label: "INTERNET",
    model: "4331",
    preset: [
      "hostname INTERNET",
      "interface gigabitethernet0/0/0",
      "ip address 10.255.1.2 255.255.255.252",
      "no shutdown",
      "interface gigabitethernet0/0/1",
      "ip address 10.255.2.2 255.255.255.252",
      "no shutdown",
      "interface loopback 0",
      "ip address 8.8.8.8 255.255.255.255",
      "exit",
      "ip route 192.0.2.0 255.255.255.128 10.255.1.1",
      "ip route 192.0.2.128 255.255.255.128 10.255.2.1",
    ],
  },
];
const HOSTS = [dhcpPc("office", "OFFICE-PC"), dhcpPc("guest", "GUEST-PHONE"), pc("printer", "PRINTER", "192.0.2.50", "192.0.2.1", MASK25)];

export const PBR: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-pbr-build",
    title: "Mega build: guests on their own internet line",
    difficulty: "Hard",
    minutes: 60,
    summary: "Two ISPs and policy-based routing: the office uses ISP-A, guest traffic is forced out ISP-B by a route map, a floating default keeps everyone online, and an extended ACL keeps guests out of the office VLAN.",
    scenario: `A marina gives berth holders free Wi-Fi. Management wants guest traffic on a cheap second line (ISP-B) so it never touches the office's business line (ISP-A), and guests must never reach office devices. If ISP-A fails, the office should fall back to ISP-B. EDGE and SW are at factory defaults; both ISPs are live. ${PLAN}`,
    flagWord: "guests_on_b",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name EDGE and SW, set the enable secret ${SECRET} and turn off DNS lookups on both.`,
        check: c.all(c.hostname("edge", "EDGE"), c.hostname("sw", "SW"), c.enableSecretSet("edge"), c.enableSecretSet("sw")),
      },
      {
        title: "The switch",
        detail: "VLAN 10 OFFICE and VLAN 20 GUEST. Fa0/1 and Fa0/3 in VLAN 10, Fa0/2 in VLAN 20, Gi0/1 a trunk.",
        check: c.all(c.vlanNamed("sw", 20, "GUEST"), c.accessPort("sw", "FastEthernet0/1", 10), c.accessPort("sw", "FastEthernet0/2", 20), c.accessPort("sw", "FastEthernet0/3", 10), c.trunk("sw", "GigabitEthernet0/1")),
      },
      {
        title: "Two providers",
        detail: "Address Gi0/0 (ISP-A) and Gi0/2 (ISP-B) and bring them up.",
        check: c.all(c.ifaceIp("edge", "GigabitEthernet0/0", "203.0.113.2", MASK30), c.ifaceIp("edge", "GigabitEthernet0/2", "198.51.100.2", MASK30), c.reaches("edge", "203.0.113.1"), c.reaches("edge", "198.51.100.1")),
      },
      {
        title: "Gateways and DHCP",
        detail: "Gi0/1.10 and Gi0/1.20 from the plan. Pools OFFICE and GUEST (router .1 / .129, DNS 8.8.8.8; exclude .1–.60 in the office and .129–.140 in the guest range). Renew on both DHCP clients.",
        check: c.all(c.dot1q("edge", "GigabitEthernet0/1.20", 20), c.dhcpLeased("office", "192.0.2.0", MASK25), c.dhcpLeased("guest", "192.0.2.128", MASK25), c.reaches("office", "192.0.2.50")),
      },
      {
        title: "Normal routing",
        detail: "A default route via ISP-A and a floating default via ISP-B with distance 10. The office now reaches 8.8.8.8 through ISP-A.",
        check: c.all(c.staticRoute("edge", "0.0.0.0", "0.0.0.0", "203.0.113.1"), c.staticRoute("edge", "0.0.0.0", "0.0.0.0", "198.51.100.1", 10), c.pathVia("office", "8.8.8.8", "203.0.113.1")),
      },
      {
        title: "Guests take ISP-B",
        detail: "Extended ACL GUEST-TRAFFIC permits ip from 192.0.2.128/25 to any. Route map GUEST-VIA-B, sequence 10, matches it and sets next hop 198.51.100.1. Apply it as a policy on Gi0/1.20 and check show route-map.",
        check: c.all(c.routeMapHas("edge", "GUEST-VIA-B", { matchAcl: "GUEST-TRAFFIC", nextHop: "198.51.100.1" }), c.policyOn("edge", "GigabitEthernet0/1.20", "GUEST-VIA-B"), c.pathVia("guest", "8.8.8.8", "198.51.100.1"), c.pathVia("office", "8.8.8.8", "203.0.113.1")),
      },
      {
        title: "Guests stay out of the office",
        detail: "Extended ACL GUEST-IN: deny ip 192.0.2.128/25 to 192.0.2.0/25, permit everything else. Apply it inbound on Gi0/1.20.",
        check: c.all(c.aclApplied("edge", "GigabitEthernet0/1.20", "in", "GUEST-IN"), c.blocked("guest", "192.0.2.50"), c.reaches("guest", "8.8.8.8")),
      },
      {
        title: "Prove it and save",
        detail: "Traceroute 8.8.8.8 from OFFICE-PC and GUEST-PHONE (tracert) to see the two paths, ping 8.8.8.8 from both, then save EDGE and SW.",
        check: c.all(c.pathVia("office", "8.8.8.8", "203.0.113.1"), c.pathVia("guest", "8.8.8.8", "198.51.100.1"), c.blocked("guest", "192.0.2.50"), c.saved("edge"), c.saved("sw")),
      },
    ],
    devices: [...HOSTS, blank("edge", "EDGE", "2911"), blank("sw", "SW", "2960"), ...PROVIDERS],
    links: LINKS,
    start: "edge",
  },

  /* ============ Fix ============ */
  {
    id: "mega-pbr-fix",
    title: "Mega fix: the guests are on the business line",
    difficulty: "Hard",
    minutes: 40,
    summary: "The two-ISP marina with four faults: a policy ACL that matches the office instead of guests, a primary default route that can never be used, a guest ACL facing the wrong way and a guest port in the office VLAN.",
    scenario: `ISP-A's usage graph spiked during the regatta, and a berth holder printed a page on the office printer from their phone. The enable secret on both devices is ${SECRET}. ${PLAN}`,
    flagWord: "lines_split",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip route, show route-map and show access-lists on EDGE, and show vlan brief on SW.",
        check: c.all(c.ran("edge", /^show ip route/), c.ran("edge", /^show route-map/), c.ran("edge", /^show access-lists/), c.ran("sw", /^show vlan brief$/)),
      },
      {
        title: "The guest is in the office",
        detail: "GUEST-PHONE gets an office address. Fix its port and renew.",
        check: c.all(c.accessPort("sw", "FastEthernet0/2", 20), c.dhcpLeased("guest", "192.0.2.128", MASK25)),
      },
      {
        title: "The office uses ISP-B",
        detail: "The default route via ISP-A is in the config but never in the routing table. Fix it.",
        check: c.all(c.staticRoute("edge", "0.0.0.0", "0.0.0.0", "203.0.113.1"), c.routeIs("edge", "0.0.0.0", 0, "S*")),
      },
      {
        title: "The policy picks the wrong people",
        detail: "GUEST-TRAFFIC matches the wrong subnet. Make it match the guests only.",
        check: c.all(c.pathVia("guest", "8.8.8.8", "198.51.100.1"), c.pathVia("office", "8.8.8.8", "203.0.113.1")),
      },
      {
        title: "Guests can print",
        detail: "GUEST-IN is applied, but the wrong way. Fix it.",
        check: c.all(c.aclApplied("edge", "GigabitEthernet0/1.20", "in", "GUEST-IN"), c.not(c.aclApplied("edge", "GigabitEthernet0/1.20", "out")), c.blocked("guest", "192.0.2.50")),
      },
      {
        title: "Prove it and save",
        detail: "Traceroute 8.8.8.8 from OFFICE-PC and GUEST-PHONE, ping 8.8.8.8 from both, then save EDGE and SW.",
        check: c.all(c.pathVia("office", "8.8.8.8", "203.0.113.1"), c.pathVia("guest", "8.8.8.8", "198.51.100.1"), c.blocked("guest", "192.0.2.50"), c.saved("edge"), c.saved("sw")),
      },
    ],
    devices: [...HOSTS, derived("edge", "EDGE", "2911"), derived("sw", "SW", "2960"), ...PROVIDERS],
    links: LINKS,
    start: "edge",
  },
];

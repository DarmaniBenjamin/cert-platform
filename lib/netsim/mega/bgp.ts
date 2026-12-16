import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, pc, type Draft } from "./kit";

const PLAN =
  "Plan. The company is AS 65100 and owns 192.0.2.0/24. CE (2911) Gi0/0 to ISP-A (AS 64500): 203.0.113.2/30, ISP-A is .1. CE Gi0/2 to ISP-B (AS 64600): 198.51.100.2/30, ISP-B is .1. CE Gi0/1 to SW Gi0/1: 192.0.2.1/24. SW (2960) manages on VLAN 1 at 192.0.2.2 and the WEB server is 192.0.2.10 on SW Fa0/1. CE's BGP router ID is 192.0.2.1. Both ISPs connect to the wider internet (AS 64700), which answers on 8.8.8.8; ISP-A's own portal is 100.64.0.1 and ISP-B's is 100.65.0.1.";

const LINKS: LabSpec["links"] = [
  ["ce", "GigabitEthernet0/0", "ispa", "GigabitEthernet0/0/0"],
  ["ce", "GigabitEthernet0/2", "ispb", "GigabitEthernet0/0/0"],
  ["ce", "GigabitEthernet0/1", "sw", "GigabitEthernet0/1"],
  ["ispa", "GigabitEthernet0/0/1", "net", "GigabitEthernet0/0/0"],
  ["ispb", "GigabitEthernet0/0/1", "net", "GigabitEthernet0/0/1"],
  ["web", "FastEthernet0", "sw", "FastEthernet0/1"],
];

const provider = (id: string, name: string, as: number, ce: string, own: string, linkSide: string, loop: string): LabDeviceSpec => ({
  id,
  label: name,
  model: "4331",
  preset: [
    `hostname ${name}`,
    "interface gigabitethernet0/0/0",
    `ip address ${own} 255.255.255.252`,
    "no shutdown",
    "interface gigabitethernet0/0/1",
    `ip address ${linkSide} 255.255.255.252`,
    "no shutdown",
    "interface loopback 0",
    `ip address ${loop} 255.255.255.255`,
    `router bgp ${as}`,
    `bgp router-id ${loop}`,
    `neighbor ${ce} remote-as 65100`,
    `neighbor ${linkSide.replace(/\.1$/, ".2")} remote-as 64700`,
    `network ${loop} mask 255.255.255.255`,
  ],
});

const PROVIDERS: LabDeviceSpec[] = [
  provider("ispa", "ISP-A", 64500, "203.0.113.2", "203.0.113.1", "10.255.1.1", "100.64.0.1"),
  provider("ispb", "ISP-B", 64600, "198.51.100.2", "198.51.100.1", "10.255.2.1", "100.65.0.1"),
  {
    id: "net",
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
      "router bgp 64700",
      "bgp router-id 8.8.8.8",
      "neighbor 10.255.1.1 remote-as 64500",
      "neighbor 10.255.2.1 remote-as 64600",
      "network 8.8.8.8 mask 255.255.255.255",
    ],
  },
];
const HOSTS = [pc("web", "WEB", "192.0.2.10", "192.0.2.1")];

export const BGP: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-bgp-build",
    title: "Mega build: dual-homed to two providers with BGP",
    difficulty: "Hard",
    minutes: 75,
    summary: "eBGP to two ISPs from one edge router: advertise your own block, stop becoming a transit network with a prefix list, send traffic out ISP-A with local preference, pull it back in through ISP-A with AS-path prepending, and prove failover.",
    scenario: `An online shop has its own AS number and address block and buys internet from two providers. Its WEB server must stay reachable if either provider fails. ISP-A is the faster contract, so traffic should use it in both directions, and the shop must never carry traffic between the two providers. CE and SW are at factory defaults; the providers are live and already configured for you. ${PLAN}`,
    flagWord: "two_providers_one_as",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name CE and SW, set the enable secret ${SECRET} and turn off DNS lookups on both.`,
        check: c.all(c.hostname("ce", "CE"), c.hostname("sw", "SW"), c.enableSecretSet("ce"), c.enableSecretSet("sw")),
      },
      {
        title: "Addressing",
        detail: "Address CE's three interfaces and bring them up. SW gets 192.0.2.2 on VLAN 1 with default gateway 192.0.2.1.",
        check: c.all(c.ifaceIp("ce", "GigabitEthernet0/0", "203.0.113.2", MASK30), c.ifaceIp("ce", "GigabitEthernet0/2", "198.51.100.2", MASK30), c.ifaceIp("ce", "GigabitEthernet0/1", "192.0.2.1", MASK24), c.ifaceIp("sw", "Vlan1", "192.0.2.2", MASK24), c.defaultGateway("sw", "192.0.2.1"), c.reaches("web", "192.0.2.2")),
      },
      {
        title: "Peer with both providers",
        detail: "router bgp 65100 with router ID 192.0.2.1, a neighbor for each ISP, and advertise 192.0.2.0/24. Check show ip bgp summary.",
        check: c.all(c.bgpRid("ce", "192.0.2.1"), c.bgpUp("ce", "203.0.113.1"), c.bgpUp("ce", "198.51.100.1"), c.bgpNetwork("ce", "192.0.2.0", MASK24), c.routeIs("net", "192.0.2.0", 24, "B"), c.reaches("web", "8.8.8.8")),
      },
      {
        title: "Don't become a transit network",
        detail: "Right now CE passes each provider's routes to the other. Prefix list OUR-NETS permits only 192.0.2.0/24; apply it outbound to both neighbors.",
        check: c.all(
          c.prefixListHas("ce", "OUR-NETS", "permit", "192.0.2.0", 24),
          c.not(c.bgpPathFrom("ispb", "100.64.0.1", 32, "198.51.100.2")),
          c.not(c.bgpPathFrom("ispa", "100.65.0.1", 32, "203.0.113.2")),
          c.bgpPathFrom("ispa", "192.0.2.0", 24, "203.0.113.2")
        ),
      },
      {
        title: "Leave through ISP-A",
        detail: "Route map PREFER-A (permit 10) sets local preference 200. Apply it inbound from ISP-A, so every route learned from ISP-A wins.",
        check: c.all(c.routeMapHas("ce", "PREFER-A", { localPref: 200 }), c.bgpNeighborMap("ce", "203.0.113.1", "PREFER-A", "in"), c.bgpBest("ce", "8.8.8.8", 32, { nextHop: "203.0.113.1", localPref: 200 }), c.pathVia("web", "8.8.8.8", "203.0.113.1")),
      },
      {
        title: "Come back through ISP-A",
        detail: "The internet could still come in either way. Route map PREPEND-B (permit 10) prepends 65100 twice; apply it outbound to ISP-B, so the path through ISP-B looks longer.",
        check: c.all(c.routeMapHas("ce", "PREPEND-B", { prepend: [65100, 65100] }), c.bgpNeighborMap("ce", "198.51.100.1", "PREPEND-B", "out"), c.bgpBest("net", "192.0.2.0", 24, { asPath: [64500, 65100] }), c.bgpPathFrom("ispb", "192.0.2.0", 24, "198.51.100.2", [65100, 65100, 65100])),
      },
      {
        title: "Lose a provider",
        detail: "Shut Gi0/0, watch show ip bgp and ping 8.8.8.8 from WEB through ISP-B, then bring Gi0/0 back up.",
        check: c.all(c.survivesShut("ce", "GigabitEthernet0/0", "web", "8.8.8.8", false, true), c.ran("ce", /^show ip bgp/), c.ifaceEnabled("ce", "GigabitEthernet0/0"), c.bgpUp("ce", "203.0.113.1")),
      },
      {
        title: "Prove it and save",
        detail: "From WEB ping 8.8.8.8 and traceroute it, then save CE and SW.",
        check: c.all(c.reaches("web", "8.8.8.8"), c.pathVia("web", "8.8.8.8", "203.0.113.1"), c.saved("ce"), c.saved("sw")),
      },
    ],
    devices: [...HOSTS, blank("ce", "CE", "2911"), blank("sw", "SW", "2960"), ...PROVIDERS],
    links: LINKS,
    start: "ce",
  },

  /* ============ Fix ============ */
  {
    id: "mega-bgp-fix",
    title: "Mega fix: the shop that became a transit provider",
    difficulty: "Hard",
    minutes: 45,
    summary: "The dual-homed BGP shop with four faults: a peer with the wrong AS, a missing outbound filter, a local preference that makes the wrong provider win and a network statement with the wrong mask.",
    scenario: `ISP-B phoned: the shop is advertising ISP-A's routes to them. ISP-A says they no longer see the shop's prefix at all, and the shop's own traffic goes out ISP-B. The enable secret on both devices is ${SECRET}. ${PLAN}`,
    flagWord: "bgp_behaves",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip bgp summary, show ip bgp and show running-config | section bgp on CE.",
        check: c.all(c.ran("ce", /^show ip bgp summary$/), c.ran("ce", /^show ip bgp$/), c.ran("ce", /^show running-config/)),
      },
      {
        title: "One session never comes up",
        detail: "The session to ISP-B stays in Idle/Active. Check the AS you told CE to expect.",
        check: c.bgpUp("ce", "198.51.100.1"),
      },
      {
        title: "Nobody sees the shop",
        detail: "192.0.2.0/24 isn't being advertised. BGP only advertises a network that matches the routing table exactly.",
        check: c.all(c.bgpNetwork("ce", "192.0.2.0", MASK24), c.routeIs("net", "192.0.2.0", 24, "B")),
      },
      {
        title: "Traffic leaves through ISP-B",
        detail: "Routes from ISP-A get a local preference, but the wrong one. Higher wins.",
        check: c.all(c.bgpBest("ce", "8.8.8.8", 32, { nextHop: "203.0.113.1", localPref: 200 }), c.pathVia("web", "8.8.8.8", "203.0.113.1")),
      },
      {
        title: "A transit network again",
        detail: "Now that ISP-A's routes win, look at show ip bgp neighbors 198.51.100.1 advertised-routes: CE offers ISP-B everything it learned from ISP-A. One neighbor lost its outbound filter. Put it back.",
        check: c.all(c.bgpNeighborPrefixList("ce", "198.51.100.1", "OUR-NETS", "out"), c.bgpNeighborPrefixList("ce", "203.0.113.1", "OUR-NETS", "out"), c.not(c.bgpPathFrom("ispb", "100.64.0.1", 32, "198.51.100.2")), c.not(c.bgpPathFrom("ispb", "8.8.8.8", 32, "198.51.100.2"))),
      },
      {
        title: "Prove it and save",
        detail: "From WEB ping 8.8.8.8 and traceroute it, then save CE and SW.",
        check: c.all(c.reaches("web", "8.8.8.8"), c.pathVia("web", "8.8.8.8", "203.0.113.1"), c.bgpBest("net", "192.0.2.0", 24, { asPath: [64500, 65100] }), c.saved("ce"), c.saved("sw")),
      },
    ],
    devices: [...HOSTS, derived("ce", "CE", "2911"), derived("sw", "SW", "2960"), ...PROVIDERS],
    links: LINKS,
    start: "ce",
  },
];

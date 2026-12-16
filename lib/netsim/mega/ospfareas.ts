import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, isp, pc, type Draft } from "./kit";

const PLAN =
  "Plan. HQ (ISR 4331) is the backbone router: Gi0/0/0 203.0.113.2/30 to the ISP (203.0.113.1), Gi0/0/1 10.0.1.1/30 to NORTH Gi0/0 (10.0.1.2/30) and Gi0/0/2 10.0.2.1/30 to SOUTH Gi0/0 (10.0.2.2/30). Both WAN links are area 0 and point-to-point. NORTH is the border router for area 1: its office LAN 10.1.1.0/24 (Gi0/1, .1, PC-N 10.1.1.10) and two more office networks simulated by Loopback1 10.1.2.1/24 and Loopback2 10.1.3.1/24. SOUTH is the border router for area 2: LAN 10.2.1.0/24 (Gi0/1, .1, PC-S 10.2.1.10), Loopback1 10.2.2.1/24 and Loopback2 10.2.3.1/24. Router IDs come from Loopback0: HQ 1.1.1.1, NORTH 2.2.2.2, SOUTH 3.3.3.3 (all area 0). OSPF process 1 everywhere.";

const LINKS: LabSpec["links"] = [
  ["hq", "GigabitEthernet0/0/0", "isp", "GigabitEthernet0/0/0"],
  ["hq", "GigabitEthernet0/0/1", "north", "GigabitEthernet0/0"],
  ["hq", "GigabitEthernet0/0/2", "south", "GigabitEthernet0/0"],
  ["pcn", "FastEthernet0", "north", "GigabitEthernet0/1"],
  ["pcs", "FastEthernet0", "south", "GigabitEthernet0/1"],
];

const PCS = [pc("pcn", "PC-N", "10.1.1.10", "10.1.1.1"), pc("pcs", "PC-S", "10.2.1.10", "10.2.1.1")];
const ALL = ["hq", "north", "south"];

export const OSPF_AREAS: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-ospf-areas-build",
    title: "Mega build: a three-area OSPF network",
    difficulty: "Hard",
    minutes: 70,
    summary: "Multi-area OSPF from scratch: loopback router IDs, point-to-point links, passive-interface default, ABR summarization, a default route from the backbone and PAT.",
    scenario: `A shipping company is splitting its growing OSPF network into areas so a flapping link in one office doesn't upset the rest. All three routers are at factory defaults; the ISP is live. Each area must reach the others through area 0 as one summary per area, and everyone reaches the internet through HQ. ${PLAN}`,
    flagWord: "three_areas_up",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name the routers HQ, NORTH and SOUTH, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("hq", "HQ"), c.hostname("north", "NORTH"), c.hostname("south", "SOUTH"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "Interfaces and loopbacks",
        detail: "Address every interface from the plan, including Loopback0 on each router and the two extra loopbacks on NORTH and SOUTH. Bring the physical interfaces up.",
        check: c.all(
          c.ifaceIp("hq", "Loopback0", "1.1.1.1", "255.255.255.255"),
          c.ifaceIp("north", "Loopback2", "10.1.3.1", MASK24),
          c.ifaceIp("south", "Loopback1", "10.2.2.1", MASK24),
          c.ifaceIp("hq", "GigabitEthernet0/0/2", "10.0.2.1", MASK30),
          c.reaches("hq", "10.0.1.2"),
          c.reaches("hq", "10.0.2.2"),
          c.reaches("pcn", "10.1.1.1")
        ),
      },
      {
        title: "Area 0",
        detail: "Start OSPF 1 on all three routers (router IDs from Loopback0, set explicitly). Put the two WAN links and every Loopback0 in area 0, and make the WAN links point-to-point on both ends.",
        check: c.all(c.ospfRid("north", "2.2.2.2"), c.ospfNbrFull("hq", "2.2.2.2"), c.ospfNbrFull("hq", "3.3.3.3"), c.ospfP2p("hq", "GigabitEthernet0/0/1"), c.ospfP2p("south", "GigabitEthernet0/0"), c.ospfAreaIs("north", "GigabitEthernet0/0", "0")),
      },
      {
        title: "Areas 1 and 2",
        detail: "On NORTH, put Gi0/1, Loopback1 and Loopback2 in area 1; on SOUTH, the same interfaces in area 2. Make the extra loopbacks point-to-point so they're advertised as /24s.",
        check: c.all(c.ospfAreaIs("north", "Loopback1", "1"), c.ospfAreaIs("south", "GigabitEthernet0/1", "2"), c.reaches("north", "10.2.2.1"), c.reaches("south", "10.1.3.1")),
      },
      {
        title: "Quiet where it should be",
        detail: "On NORTH and SOUTH use passive-interface default, then un-passive only the WAN link to HQ. No OSPF hellos may go out to the office LANs or loopbacks.",
        check: c.all(c.ospfPassive("north", "GigabitEthernet0/1"), c.ospfPassive("south", "GigabitEthernet0/1"), c.not(c.ospfPassive("north", "GigabitEthernet0/0")), c.ospfNbrFull("hq", "3.3.3.3")),
      },
      {
        title: "One summary per area",
        detail: "Summarize area 1 as 10.1.0.0/16 on NORTH and area 2 as 10.2.0.0/16 on SOUTH. HQ must see only the two /16s, not the /24s.",
        check: c.all(c.ospfRangeIs("north", "1", "10.1.0.0", "255.255.0.0"), c.ospfRangeIs("south", "2", "10.2.0.0", "255.255.0.0"), c.routeIs("hq", "10.1.0.0", 16, "O IA"), c.noRoute("hq", "10.2.3.0", 24)),
      },
      {
        title: "The way out",
        detail: "HQ: default route to the ISP, advertised into OSPF, and PAT for 10.0.0.0/8 (access list 1) on Gi0/0/0. Both WAN links are inside.",
        check: c.all(c.routeIs("south", "0.0.0.0", 0, "O*E2"), c.natOverload("hq"), c.reaches("pcn", "8.8.8.8"), c.reaches("pcs", "8.8.8.8")),
      },
      {
        title: "Prove it and save",
        detail: "From PC-N ping PC-S and 8.8.8.8, from PC-S ping 8.8.8.8, and save all three routers.",
        check: c.all(c.reaches("pcn", "10.2.1.10"), c.reaches("pcn", "8.8.8.8"), c.reaches("pcs", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("hq", "HQ", "4331"), blank("north", "NORTH", "2911"), blank("south", "SOUTH", "2911"), isp()],
    links: LINKS,
    start: "hq",
  },

  /* ============ Fix ============ */
  {
    id: "mega-ospf-areas-fix",
    title: "Mega fix: the areas that won't talk",
    difficulty: "Hard",
    minutes: 50,
    summary: "The three-area OSPF network with five faults: an area mismatch, a passive WAN link, a hello timer, a summary with the wrong mask and a missing default route.",
    scenario: `The shipping company's three-area OSPF network from the build lab isn't converging after a maintenance weekend. The enable secret on every router is ${SECRET}. NORTH can't see HQ at all, SOUTH comes and goes, HQ's routing table is full of /24s it shouldn't have, and nobody reaches the internet. ${PLAN}`,
    flagWord: "three_areas_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip ospf neighbor and show ip route ospf on HQ, show ip ospf interface brief on NORTH and SOUTH, and show ip protocols on HQ.",
        check: c.all(c.ran("hq", /^show ip ospf neighbor$/), c.ran("hq", /^show ip route ospf$/), c.ran("north", /^show ip ospf interface brief$/), c.ran("south", /^show ip ospf interface brief$/), c.ran("hq", /^show ip protocols$/)),
      },
      {
        title: "NORTH can't see HQ",
        detail: "Both ends of the HQ–NORTH link run OSPF, but they don't agree on something both must agree on. Fix NORTH.",
        check: c.all(c.ospfAreaIs("north", "GigabitEthernet0/0", "0"), c.ospfNbrFull("hq", "2.2.2.2")),
      },
      {
        title: "SOUTH comes and goes",
        detail: "Two things stop the HQ–SOUTH adjacency: SOUTH won't send hellos on the link, and the two ends disagree on a timer. Fix both on SOUTH (OSPF defaults are the standard).",
        check: c.all(c.not(c.ospfPassive("south", "GigabitEthernet0/0")), c.ospfHelloIs("south", "GigabitEthernet0/0", 10), c.ospfNbrFull("hq", "3.3.3.3")),
      },
      {
        title: "Too many routes",
        detail: "HQ sees area 1's /24s instead of one /16. Fix NORTH's summary.",
        check: c.all(c.ospfRangeIs("north", "1", "10.1.0.0", "255.255.0.0"), c.routeIs("hq", "10.1.0.0", 16, "O IA"), c.noRoute("hq", "10.1.2.0", 24)),
      },
      {
        title: "No internet",
        detail: "HQ has its default route but the other routers never hear about it. Fix that.",
        check: c.all(c.routeIs("north", "0.0.0.0", 0, "O*E2"), c.reaches("pcn", "8.8.8.8"), c.reaches("pcs", "8.8.8.8")),
      },
      {
        title: "Prove it and save",
        detail: "From PC-N ping PC-S and 8.8.8.8, then save all three routers.",
        check: c.all(c.reaches("pcn", "10.2.1.10"), c.reaches("pcn", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, derived("hq", "HQ", "4331"), derived("north", "NORTH", "2911"), derived("south", "SOUTH", "2911"), isp()],
    links: LINKS,
    start: "hq",
  },
];

import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, dev, ifc, on, pc, type Practice } from "./kit";

/*
 * OSPF practice on a triangle of routers with an ISP behind R1:
 *
 *            ISP (8.8.8.8)
 *             |
 *            R1
 *      10.1.12/30  10.1.13/30
 *         R2 ───10.1.23/30─── R3
 *   192.168.2.0/24      192.168.3.0/24
 */

const R1_IF = [...ifc("gigabitethernet0/0", "10.1.12.1", MASK30), ...ifc("gigabitethernet0/1", "10.1.13.1", MASK30), ...ifc("gigabitethernet0/2", "203.0.113.2", MASK30), "exit"];
const R2_IF = [...ifc("gigabitethernet0/0", "10.1.12.2", MASK30), ...ifc("gigabitethernet0/1", "10.1.23.1", MASK30), ...ifc("gigabitethernet0/2", "192.168.2.1", MASK24), "exit"];
const R3_IF = [...ifc("gigabitethernet0/0", "10.1.13.2", MASK30), ...ifc("gigabitethernet0/1", "10.1.23.2", MASK30), ...ifc("gigabitethernet0/2", "192.168.3.1", MASK24), "exit"];

/** The finished single-area OSPF from the first lab, used as the starting point of later ones. */
const OSPF1 = ["router ospf 1", "router-id 1.1.1.1", "network 10.1.12.0 0.0.0.3 area 0", "network 10.1.13.0 0.0.0.3 area 0", "exit"];
const OSPF2 = ["router ospf 1", "router-id 2.2.2.2", "network 10.1.12.0 0.0.0.3 area 0", "network 10.1.23.0 0.0.0.3 area 0", "network 192.168.2.0 0.0.0.255 area 0", "passive-interface gigabitethernet0/2", "exit"];
const OSPF3 = ["router ospf 1", "router-id 3.3.3.3", "network 10.1.13.0 0.0.0.3 area 0", "network 10.1.23.0 0.0.0.3 area 0", "network 192.168.3.0 0.0.0.255 area 0", "passive-interface gigabitethernet0/2", "exit"];

const ISP: LabDeviceSpec = {
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: [
    "hostname ISP",
    ...ifc("gigabitethernet0/0/0", "203.0.113.1", MASK30),
    "interface loopback 0",
    "ip address 8.8.8.8 255.255.255.255",
    "exit",
    "ip route 10.0.0.0 255.0.0.0 203.0.113.2",
    "ip route 192.168.0.0 255.255.0.0 203.0.113.2",
    "ip route 172.16.0.0 255.240.0.0 203.0.113.2",
  ],
};

const PLAN =
  "Network. R1 Gi0/0 to R2 Gi0/0 is 10.1.12.0/30, R1 Gi0/1 to R3 Gi0/0 is 10.1.13.0/30 and R2 Gi0/1 to R3 Gi0/1 is 10.1.23.0/30 (the lower router number has .1). R2 Gi0/2 is LAN 192.168.2.0/24 (PC2 .10) and R3 Gi0/2 is LAN 192.168.3.0/24 (PC3 .10). R1 Gi0/2 goes to the ISP (203.0.113.0/30, ISP .1), which hosts 8.8.8.8 and already routes the company's networks back to R1. Router IDs: R1 1.1.1.1, R2 2.2.2.2, R3 3.3.3.3. Every interface is GigabitEthernet.";

const devices = (r1: string[] = [], r2: string[] = [], r3: string[] = []): LabDeviceSpec[] => [
  pc("pc2", "PC2", "192.168.2.10", "192.168.2.1"),
  pc("pc3", "PC3", "192.168.3.10", "192.168.3.1"),
  dev("r1", "R1", "2911", [...R1_IF, ...r1]),
  dev("r2", "R2", "2911", [...R2_IF, ...r2]),
  dev("r3", "R3", "2911", [...R3_IF, ...r3]),
  ISP,
];

const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/0", "r2", "GigabitEthernet0/0"],
  ["r1", "GigabitEthernet0/1", "r3", "GigabitEthernet0/0"],
  ["r2", "GigabitEthernet0/1", "r3", "GigabitEthernet0/1"],
  ["r1", "GigabitEthernet0/2", "isp", "GigabitEthernet0/0/0"],
  ["pc2", "FastEthernet0", "r2", "GigabitEthernet0/2"],
  ["pc3", "FastEthernet0", "r3", "GigabitEthernet0/2"],
];

const base = { student: ["r1", "r2", "r3"], links, start: "r1" };
const G0 = "GigabitEthernet0/0";
const G1 = "GigabitEthernet0/1";
const G2 = "GigabitEthernet0/2";
const ALL = ["r1", "r2", "r3"];

/* The DR/BDR lab uses its own topology: three routers on one Ethernet segment. */
const SEG_PLAN =
  "Network. R1, R2 and R3 share one Ethernet segment through SW1: 10.0.0.0/24, with each router's Gi0/0 at .1, .2 and .3. Each router also has a LAN on Gi0/1: 192.168.1.0/24, 192.168.2.0/24 and 192.168.3.0/24 (router .1). OSPF area 0 already runs everywhere with router IDs 1.1.1.1, 2.2.2.2 and 3.3.3.3.";
const segRouter = (n: number, extra: string[] = []) =>
  dev(`r${n}`, `R${n}`, "2911", [
    ...ifc("gigabitethernet0/0", `10.0.0.${n}`, MASK24),
    ...ifc("gigabitethernet0/1", `192.168.${n}.1`, MASK24),
    "exit",
    "router ospf 1",
    `router-id ${n}.${n}.${n}.${n}`,
    "network 10.0.0.0 0.0.0.255 area 0",
    `network 192.168.${n}.0 0.0.0.255 area 0`,
    "passive-interface gigabitethernet0/1",
    "exit",
    ...extra,
  ]);
const segDevices = (extra: Record<number, string[]> = {}): LabDeviceSpec[] => [
  pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
  pc("pc3", "PC3", "192.168.3.10", "192.168.3.1"),
  segRouter(1, extra[1]),
  segRouter(2, extra[2]),
  segRouter(3, extra[3]),
  dev("sw1", "SW1", "2960"),
];
const segLinks: Practice["links"] = [
  ["r1", "GigabitEthernet0/0", "sw1", "GigabitEthernet0/1"],
  ["r2", "GigabitEthernet0/0", "sw1", "GigabitEthernet0/2"],
  ["r3", "GigabitEthernet0/0", "sw1", "FastEthernet0/1"],
  ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/1"],
  ["pc3", "FastEthernet0", "r3", "GigabitEthernet0/1"],
];

const clear = (id: string) => on(id, "clear ip ospf process", "yes");

export const OSPF_PRACTICE: Practice[] = [
  /* ---------- 1. Single area from scratch ---------- */
  {
    ...base,
    id: "p-ospf-single",
    topic: "Routing",
    devices: devices(),
    build: {
      title: "OSPF practice: single area from scratch",
      difficulty: "Easy",
      minutes: 20,
      summary: "Turn on OSPF on three routers: router IDs, network statements with exact wildcards, passive LAN interfaces, then read the neighbor and route tables.",
      scenario: `The three routers have their addresses but no routing. Run OSPF process 1 in area 0 everywhere so both LANs can reach each other. ${PLAN}`,
      flagWord: "ospf_single",
      tasks: [
        {
          title: "R1",
          detail: "router ospf 1, router-id 1.1.1.1, and a network statement for each /30 link (wildcard 0.0.0.3) in area 0. R1's ISP link stays out of OSPF.",
          check: c.all(c.ospfRid("r1", "1.1.1.1"), c.ospfAreaIs("r1", G0, "0"), c.ospfAreaIs("r1", G1, "0"), c.not(c.ospfAreaIs("r1", G2, "0"))),
          do: on("r1", ...OSPF1),
        },
        {
          title: "R2",
          detail: "Router ID 2.2.2.2, both links and the LAN 192.168.2.0 0.0.0.255 in area 0. Make Gi0/2 passive: the LAN gets advertised, but no hellos go to the PCs.",
          check: c.all(c.ospfRid("r2", "2.2.2.2"), c.ospfNbrFull("r2", "1.1.1.1"), c.ospfPassive("r2", G2)),
          do: on("r2", ...OSPF2),
        },
        {
          title: "R3",
          detail: "The same on R3 with router ID 3.3.3.3 and LAN 192.168.3.0/24.",
          check: c.all(c.ospfRid("r3", "3.3.3.3"), c.ospfNbrFull("r3", "1.1.1.1"), c.ospfNbrFull("r3", "2.2.2.2"), c.ospfPassive("r3", G2)),
          do: on("r3", ...OSPF3),
        },
        {
          title: "Verify",
          detail: "On R1 run show ip ospf neighbor (two FULL neighbors) and show ip route ospf (both LANs as O routes). Then ping PC3 (192.168.3.10) from PC2.",
          check: c.all(c.ran("r1", /^show ip ospf neighbor/), c.routeIs("r1", "192.168.2.0", 24, "O"), c.routeIs("r1", "192.168.3.0", 24, "O"), c.reaches("pc2", "192.168.3.10")),
          do: [...on("r1", "show ip ospf neighbor", "show ip route ospf"), ...on("pc2", "ping 192.168.3.10")],
        },
      ],
    },
    fix: {
      title: "OSPF troubleshooting: three routers, three problems",
      difficulty: "Easy",
      minutes: 20,
      summary: "Single-area OSPF with a passive transit link, an area mismatch and a LAN that's never advertised.",
      scenario: `OSPF area 0 should run on all three routers with both LANs advertised. R1 has only one neighbor, R2 and R3 don't talk, and nobody can reach PC3. ${PLAN}`,
      flagWord: "ospf_single_fixed",
      faults: [
        { device: "r1", add: ["router ospf 1", "passive-interface gigabitethernet0/0"] },
        { device: "r2", find: "network 10.1.23.0 0.0.0.3 area 0", with: ["network 10.1.23.0 0.0.0.3 area 1"] },
        { device: "r3", find: "network 192.168.3.0 0.0.0.255 area 0", with: ["network 192.168.30.0 0.0.0.255 area 0"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show ip ospf neighbor on all three routers and show ip protocols on R1.",
          check: c.all(...ALL.map((id) => c.ran(id, /^show ip ospf neighbor/)), c.ran("r1", /^show ip protocols/)),
          do: [...on("r1", "show ip ospf neighbor", "show ip protocols"), ...on("r2", "show ip ospf neighbor"), ...on("r3", "show ip ospf neighbor")],
        },
        {
          title: "R1 and R2 aren't neighbors",
          detail: "A passive interface sends no hellos, so no neighbor can form on it. Only LAN interfaces should be passive.",
          check: c.all(c.not(c.ospfPassive("r1", G0)), c.ospfNbrFull("r1", "2.2.2.2")),
          do: on("r1", "router ospf 1", "no passive-interface g0/0"),
        },
        {
          title: "R2 and R3 aren't neighbors",
          detail: "Compare show ip ospf interface g0/1 on both: their hellos disagree on something that must match.",
          check: c.all(c.ospfAreaIs("r2", G1, "0"), c.ospfNbrFull("r2", "3.3.3.3")),
          do: on("r2", "do show ip ospf interface g0/1", "router ospf 1", "no network 10.1.23.0 0.0.0.3 area 1", "network 10.1.23.0 0.0.0.3 area 0"),
        },
        {
          title: "PC3's LAN is missing",
          detail: "R3's network statement doesn't match its LAN interface's address.",
          check: c.all(c.routeIs("r1", "192.168.3.0", 24, "O"), c.ospfAreaIs("r3", G2, "0")),
          do: on("r3", "router ospf 1", "no network 192.168.30.0 0.0.0.255 area 0", "network 192.168.3.0 0.0.0.255 area 0"),
        },
        {
          title: "Verify",
          detail: "From PC2 ping PC3 (192.168.3.10), and on R1 confirm two FULL neighbors.",
          check: c.all(c.reaches("pc2", "192.168.3.10"), c.ospfNbrFull("r1", "2.2.2.2"), c.ospfNbrFull("r1", "3.3.3.3")),
          do: [...on("pc2", "ping 192.168.3.10"), ...on("r1", "show ip ospf neighbor")],
        },
      ],
    },
  },

  /* ---------- 2. Default route ---------- */
  {
    ...base,
    id: "p-ospf-default",
    topic: "Routing",
    devices: devices(OSPF1, OSPF2, OSPF3),
    build: {
      title: "OSPF practice: hand out the default route",
      difficulty: "Easy",
      minutes: 15,
      summary: "Give the edge router a static default route and let OSPF advertise it to everyone with default-information originate.",
      scenario: `OSPF already runs on all three routers, but only R1 connects to the internet. Rather than a static default on every router, R1 should advertise its own default route through OSPF. ${PLAN}`,
      flagWord: "ospf_default",
      tasks: [
        {
          title: "R1's own default route",
          detail: "On R1: ip route 0.0.0.0 0.0.0.0 203.0.113.1.",
          check: c.all(c.staticRoute("r1", "0.0.0.0", "0.0.0.0", "203.0.113.1"), c.reaches("r1", "8.8.8.8")),
          do: on("r1", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"),
        },
        {
          title: "Advertise it",
          detail: "Under router ospf 1 on R1: default-information originate. R1 only advertises a default while it has one itself (add always to advertise it regardless).",
          check: c.all(c.ospfOriginates("r1"), c.hasDefaultRoute("r2"), c.hasDefaultRoute("r3")),
          do: on("r1", "router ospf 1", "default-information originate"),
        },
        {
          title: "Verify",
          detail: "On R2, show ip route shows O*E2 0.0.0.0/0. From PC2 and PC3 ping 8.8.8.8.",
          check: c.all(c.ran("r2", /^show ip route/), c.reaches("pc2", "8.8.8.8"), c.reaches("pc3", "8.8.8.8")),
          do: [...on("r2", "show ip route"), ...on("pc2", "ping 8.8.8.8"), ...on("pc3", "ping 8.8.8.8")],
        },
      ],
    },
    fix: {
      title: "OSPF troubleshooting: no way out",
      difficulty: "Easy",
      minutes: 15,
      summary: "The default route never reaches the branches: the wrong router originates it and the edge router's own default points nowhere.",
      scenario: `R1 should have a static default to the ISP and advertise it into OSPF so PC2 and PC3 can reach 8.8.8.8. None of the routers can reach it. ${PLAN}`,
      flagWord: "ospf_default_fixed",
      faults: [
        { device: "r1", find: "ip route 0.0.0.0 0.0.0.0 203.0.113.1", with: ["ip route 0.0.0.0 0.0.0.0 203.0.113.5"] },
        { device: "r1", find: "default-information originate", with: [] },
        { device: "r2", add: ["router ospf 1", "default-information originate"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show ip route on R1 and R2, and show running-config | section ospf on both.",
          check: c.all(c.ran("r1", /^show ip route/), c.ran("r2", /^show ip route/)),
          do: [...on("r1", "show ip route", "show running-config | section ospf"), ...on("r2", "show ip route", "show running-config | section ospf")],
        },
        {
          title: "R1 has no default",
          detail: "R1's static default points at an address that isn't on any of its subnets, so it never enters the routing table.",
          check: c.all(c.staticRoute("r1", "0.0.0.0", "0.0.0.0", "203.0.113.1"), c.reaches("r1", "8.8.8.8")),
          do: on("r1", "no ip route 0.0.0.0 0.0.0.0 203.0.113.5", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"),
        },
        {
          title: "The wrong router originates it",
          detail: "R2 has no default route of its own to advertise. Move default-information originate to the router that connects to the ISP.",
          check: c.all(c.ospfOriginates("r1"), c.not(c.ospfOriginates("r2")), c.hasDefaultRoute("r3")),
          do: [...on("r2", "router ospf 1", "no default-information originate"), ...on("r1", "router ospf 1", "default-information originate")],
        },
        {
          title: "Verify",
          detail: "From PC2 and PC3 ping 8.8.8.8.",
          check: c.all(c.reaches("pc2", "8.8.8.8"), c.reaches("pc3", "8.8.8.8")),
          do: [...on("pc2", "ping 8.8.8.8"), ...on("pc3", "ping 8.8.8.8")],
        },
      ],
    },
  },

  /* ---------- 3. Costs and path selection ---------- */
  {
    ...base,
    id: "p-ospf-cost",
    topic: "Routing",
    devices: devices(OSPF1, OSPF2, OSPF3),
    build: {
      title: "OSPF practice: choose the path with cost",
      difficulty: "Medium",
      minutes: 25,
      summary: "Fix the reference bandwidth so gigabit links don't all cost 1, then make a link a backup with ip ospf cost on both ends.",
      scenario: `The R2–R3 link is a cheap backup line that should only carry traffic if R1 fails. Today PC2 and PC3 talk straight across it. Also, with the default 100 Mb/s reference, every gigabit link costs 1, so OSPF can't tell fast from faster: raise the reference to 10 Gb/s on every router. ${PLAN}`,
      flagWord: "ospf_cost",
      tasks: [
        {
          title: "See the current path",
          detail: "From PC2, tracert 192.168.3.10: it goes R2 → R3 directly. On R2, show ip ospf interface brief shows cost 1 everywhere.",
          check: c.all(c.ran("pc2", /^tracert 192\.168\.3\.10/), c.ran("r2", /^show ip ospf interface brief/)),
          do: [...on("pc2", "tracert 192.168.3.10"), ...on("r2", "show ip ospf interface brief")],
        },
        {
          title: "A sensible reference bandwidth",
          detail: "Under router ospf 1 on all three routers: auto-cost reference-bandwidth 10000. Gigabit links now cost 10. Set it on every router, or they'll compute costs differently.",
          check: c.all(...ALL.map((id) => c.ospfRefBw(id, 10000)), c.ospfIfCost("r1", G0, 10)),
          do: [...on("r1", "router ospf 1", "auto-cost reference-bandwidth 10000"), ...on("r2", "router ospf 1", "auto-cost reference-bandwidth 10000"), ...on("r3", "router ospf 1", "auto-cost reference-bandwidth 10000")],
        },
        {
          title: "Make the R2–R3 link the backup",
          detail: "ip ospf cost 100 on R2 Gi0/1 and on R3 Gi0/1. Cost is applied by each router to its own outgoing interface, so set both ends or traffic will come back the other way.",
          check: c.all(c.ospfIfCost("r2", G1, 100), c.ospfIfCost("r3", G1, 100), c.pathVia("pc2", "192.168.3.10", "10.1.12.1"), c.pathVia("pc3", "192.168.2.10", "10.1.13.1")),
          do: [...on("r2", "interface g0/1", "ip ospf cost 100"), ...on("r3", "interface g0/1", "ip ospf cost 100")],
        },
        {
          title: "Verify",
          detail: "tracert 192.168.3.10 from PC2 and tracert 192.168.2.10 from PC3: both go through R1. On R2, show ip route 192.168.3.0 shows cost 30 (10 + 10 + R3's LAN at 10).",
          check: c.all(c.pathVia("pc2", "192.168.3.10", "10.1.12.1"), c.pathVia("pc3", "192.168.2.10", "10.1.13.1"), c.reaches("pc2", "192.168.3.10")),
          do: [...on("pc2", "tracert 192.168.3.10", "ping 192.168.3.10"), ...on("pc3", "tracert 192.168.2.10"), ...on("r2", "show ip route 192.168.3.0")],
        },
      ],
    },
    fix: {
      title: "OSPF troubleshooting: traffic goes one way and comes back another",
      difficulty: "Medium",
      minutes: 25,
      summary: "Asymmetric routing from costs set on the wrong interface and on one end only, plus an inconsistent reference bandwidth.",
      scenario: `The R2–R3 link should be a backup (cost 100 on both ends), every router should use a 10 Gb/s reference bandwidth, and PC2–PC3 traffic should go through R1 in both directions. Traceroutes show R2 sends straight across, and the auditor also flagged one router's reference bandwidth. ${PLAN}`,
      flagWord: "ospf_cost_fixed",
      faults: [
        { device: "r2", after: "interface g0/1", find: "ip ospf cost 100", with: [] },
        { device: "r2", add: ["interface gigabitethernet0/0", "ip ospf cost 100"] },
        { device: "r3", after: "router ospf 1", find: "auto-cost reference-bandwidth 10000", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "tracert between the PCs in both directions, then show ip ospf interface brief on all three routers.",
          check: c.all(c.ran("pc2", /^tracert/), c.ran("pc3", /^tracert/), ...ALL.map((id) => c.ran(id, /^show ip ospf interface brief/))),
          do: [...on("pc2", "tracert 192.168.3.10"), ...on("pc3", "tracert 192.168.2.10"), ...ALL.flatMap((id) => on(id, "show ip ospf interface brief"))],
        },
        {
          title: "R2's cost is on the wrong link",
          detail: "R2 made its link to R1 expensive instead of its link to R3.",
          check: c.all(c.ospfIfCost("r2", G1, 100), c.ospfIfCost("r2", G0, 10), c.pathVia("pc2", "192.168.3.10", "10.1.12.1")),
          do: on("r2", "interface g0/0", "no ip ospf cost", "interface g0/1", "ip ospf cost 100"),
        },
        {
          title: "R3 computes different costs",
          detail: "One router still uses the 100 Mb/s reference. Make all three agree.",
          check: c.all(...ALL.map((id) => c.ospfRefBw(id, 10000)), c.ospfIfCost("r3", G0, 10)),
          do: on("r3", "router ospf 1", "auto-cost reference-bandwidth 10000"),
        },
        {
          title: "Verify",
          detail: "tracert in both directions goes through R1.",
          check: c.all(c.pathVia("pc2", "192.168.3.10", "10.1.12.1"), c.pathVia("pc3", "192.168.2.10", "10.1.13.1"), c.reaches("pc3", "192.168.2.10")),
          do: [...on("pc2", "tracert 192.168.3.10"), ...on("pc3", "tracert 192.168.2.10", "ping 192.168.2.10")],
        },
      ],
    },
  },

  /* ---------- 4. Timers and network type ---------- */
  {
    ...base,
    id: "p-ospf-timers",
    topic: "Routing",
    devices: devices(OSPF1, OSPF2, OSPF3),
    build: {
      title: "OSPF practice: timers and point-to-point links",
      difficulty: "Medium",
      minutes: 20,
      summary: "Faster hellos for quicker failure detection on one link, and point-to-point network type on the /30s so no DR election happens.",
      scenario: `R1–R2 carries the payroll traffic: lose it and OSPF should notice within 20 seconds, not 40. And all three links are /30s between two routers, where a DR election is pointless. ${PLAN}`,
      flagWord: "ospf_timers",
      tasks: [
        {
          title: "Faster hellos on R1–R2",
          detail: "On R1 Gi0/0 and R2 Gi0/0: ip ospf hello-interval 5 and ip ospf dead-interval 20. Both ends must match or the neighbors drop.",
          check: c.all(c.ospfHelloIs("r1", G0, 5), c.ospfHelloIs("r2", G0, 5), c.ospfNbrFull("r1", "2.2.2.2")),
          do: [...on("r1", "interface g0/0", "ip ospf hello-interval 5", "ip ospf dead-interval 20"), ...on("r2", "interface g0/0", "ip ospf hello-interval 5", "ip ospf dead-interval 20")],
        },
        {
          title: "Point-to-point everywhere",
          detail: "ip ospf network point-to-point on both ends of all three links (R1 Gi0/0 and Gi0/1, R2 Gi0/0 and Gi0/1, R3 Gi0/0 and Gi0/1).",
          check: c.all(c.ospfP2p("r1", G0), c.ospfP2p("r1", G1), c.ospfP2p("r2", G0), c.ospfP2p("r2", G1), c.ospfP2p("r3", G0), c.ospfP2p("r3", G1)),
          do: [
            ...on("r1", "interface g0/0", "ip ospf network point-to-point", "interface g0/1", "ip ospf network point-to-point"),
            ...on("r2", "interface g0/0", "ip ospf network point-to-point", "interface g0/1", "ip ospf network point-to-point"),
            ...on("r3", "interface g0/0", "ip ospf network point-to-point", "interface g0/1", "ip ospf network point-to-point"),
          ],
        },
        {
          title: "Verify",
          detail: "show ip ospf neighbor on R1: both neighbors FULL/ - (no DR or BDR). show ip ospf interface g0/0 on R1 shows Hello 5, Dead 20, POINT_TO_POINT. PC2 pings PC3.",
          check: c.all(c.ospfNbrFull("r1", "2.2.2.2"), c.ospfNbrFull("r1", "3.3.3.3"), c.ran("r1", /^show ip ospf interface/), c.reaches("pc2", "192.168.3.10")),
          do: [...on("r1", "show ip ospf neighbor", "show ip ospf interface g0/0"), ...on("pc2", "ping 192.168.3.10")],
        },
      ],
    },
    fix: {
      title: "OSPF troubleshooting: neighbors that never meet",
      difficulty: "Medium",
      minutes: 20,
      summary: "Hello and dead timer mismatches that silently stop two adjacencies.",
      scenario: `R1–R2 should use hello 5 / dead 20; the other links use the defaults. All links are point-to-point. Since a change, R1 has lost R2 and R2 has lost R3. ${PLAN}`,
      flagWord: "ospf_timers_fixed",
      faults: [
        { device: "r2", after: "interface g0/0", find: "ip ospf hello-interval 5", with: [] },
        { device: "r2", after: "interface g0/0", find: "ip ospf dead-interval 20", with: [] },
        { device: "r3", add: ["interface gigabitethernet0/1", "ip ospf dead-interval 30"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip ospf neighbor on all routers, then compare show ip ospf interface on both ends of the broken links (look at the Timer intervals line).",
          check: c.all(...ALL.map((id) => c.ran(id, /^show ip ospf neighbor/)), c.ran("r2", /^show ip ospf interface/)),
          do: [...ALL.flatMap((id) => on(id, "show ip ospf neighbor")), ...on("r2", "show ip ospf interface g0/0", "show ip ospf interface g0/1")],
        },
        {
          title: "R1 and R2",
          detail: "R2's end uses the default timers. Match R1's hello 5 and dead 20.",
          check: c.all(c.ospfHelloIs("r2", G0, 5), c.ospfNbrFull("r2", "1.1.1.1")),
          do: on("r2", "interface g0/0", "ip ospf hello-interval 5", "ip ospf dead-interval 20"),
        },
        {
          title: "R2 and R3",
          detail: "One end of this link has a dead interval nobody asked for. Put it back to the default.",
          check: c.ospfNbrFull("r2", "3.3.3.3"),
          do: on("r3", "interface g0/1", "no ip ospf dead-interval"),
        },
        {
          title: "Verify",
          detail: "Every router has two FULL neighbors, and PC2 pings PC3.",
          check: c.all(c.ospfNbrFull("r1", "2.2.2.2"), c.ospfNbrFull("r1", "3.3.3.3"), c.ospfNbrFull("r2", "3.3.3.3"), c.reaches("pc2", "192.168.3.10")),
          do: [...on("r1", "show ip ospf neighbor"), ...on("pc2", "ping 192.168.3.10")],
        },
      ],
    },
  },

  /* ---------- 5. DR and BDR ---------- */
  {
    id: "p-ospf-dr",
    topic: "Routing",
    student: ["r1", "r2", "r3"],
    devices: segDevices(),
    links: segLinks,
    start: "r1",
    build: {
      title: "OSPF practice: pick the DR and BDR",
      difficulty: "Medium",
      minutes: 20,
      summary: "Control the DR election on a shared segment with interface priorities, then reset OSPF because elections aren't pre-emptive.",
      scenario: `R1 is the most powerful router, so it should be the DR on the shared segment, with R2 as BDR. R3 is a small branch router that must never take either role. Right now R3 is the DR because it has the highest router ID. ${SEG_PLAN}`,
      flagWord: "ospf_dr",
      tasks: [
        {
          title: "See who won",
          detail: "show ip ospf neighbor on R1 shows R3 as DR and R2 as BDR.",
          check: c.ran("r1", /^show ip ospf neighbor/),
          do: on("r1", "show ip ospf neighbor"),
        },
        {
          title: "Set the priorities",
          detail: "On Gi0/0: R1 ip ospf priority 255, R2 ip ospf priority 100, R3 ip ospf priority 0 (0 means never DR or BDR).",
          check: c.all(c.ospfPriorityIs("r1", G0, 255), c.ospfPriorityIs("r2", G0, 100), c.ospfPriorityIs("r3", G0, 0)),
          do: [...on("r1", "interface g0/0", "ip ospf priority 255"), ...on("r2", "interface g0/0", "ip ospf priority 100"), ...on("r3", "interface g0/0", "ip ospf priority 0")],
        },
        {
          title: "Hold a new election",
          detail: "Nothing changes yet: an elected DR keeps its job until it goes away. Run clear ip ospf process (answer yes) on R3, R2 and R1.",
          check: c.all(c.ospfRole("r1", G0, "DR"), c.ospfRole("r2", G0, "BDR"), c.ospfRole("r3", G0, "DROTHER")),
          do: [...clear("r3"), ...clear("r2"), ...clear("r1")],
        },
        {
          title: "Verify",
          detail: "show ip ospf interface g0/0 on R3 shows it as DROTHER with R1 as DR and R2 as BDR. PC1 pings PC3.",
          check: c.all(c.ospfRole("r1", G0, "DR"), c.ospfRole("r3", G0, "DROTHER"), c.ran("r3", /^show ip ospf interface/), c.reaches("pc1", "192.168.3.10")),
          do: [...on("r3", "show ip ospf interface g0/0"), ...on("pc1", "ping 192.168.3.10")],
        },
      ],
    },
    fix: {
      title: "OSPF troubleshooting: the wrong DR",
      difficulty: "Medium",
      minutes: 20,
      summary: "DR priorities on the wrong interface and on the wrong router, so the election goes to the branch router.",
      scenario: `On the shared segment R1 should be DR (priority 255), R2 BDR (priority 100) and R3 never either (priority 0). R3 is DR again. Remember the election only reruns when OSPF restarts. ${SEG_PLAN}`,
      flagWord: "ospf_dr_fixed",
      faults: [
        { device: "r1", find: "ip ospf priority 255", with: [] },
        { device: "r1", add: ["interface gigabitethernet0/1", "ip ospf priority 255"] },
        { device: "r3", find: "ip ospf priority 0", with: ["ip ospf priority 200"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip ospf interface brief and show ip ospf neighbor on all three routers.",
          check: c.all(...["r1", "r2", "r3"].map((id) => c.ran(id, /^show ip ospf (interface brief|neighbor)/))),
          do: ["r1", "r2", "r3"].flatMap((id) => on(id, "show ip ospf interface brief", "show ip ospf neighbor")),
        },
        {
          title: "R1's priority is on its LAN",
          detail: "A priority only matters on the segment where the election happens.",
          check: c.all(c.ospfPriorityIs("r1", G0, 255), c.ospfPriorityIs("r1", G1, 1)),
          do: on("r1", "interface g0/1", "no ip ospf priority", "interface g0/0", "ip ospf priority 255"),
        },
        {
          title: "R3 wants the job",
          detail: "R3 must never be DR or BDR.",
          check: c.ospfPriorityIs("r3", G0, 0),
          do: on("r3", "interface g0/0", "ip ospf priority 0"),
        },
        {
          title: "Re-run the election and verify",
          detail: "clear ip ospf process on R3, R2 and R1, then check R1 is DR, R2 BDR and R3 DROTHER. PC1 pings PC3.",
          check: c.all(c.ospfRole("r1", G0, "DR"), c.ospfRole("r2", G0, "BDR"), c.ospfRole("r3", G0, "DROTHER"), c.reaches("pc1", "192.168.3.10")),
          do: [...clear("r3"), ...clear("r2"), ...clear("r1"), ...on("r1", "show ip ospf neighbor"), ...on("pc1", "ping 192.168.3.10")],
        },
      ],
    },
  },

  /* ---------- 6. Multi-area and summarization ---------- */
  {
    ...base,
    id: "p-ospf-areas",
    topic: "Routing",
    devices: devices(
      [],
      ["interface gigabitethernet0/1", "shutdown", "exit"],
      [
        "interface gigabitethernet0/1",
        "shutdown",
        ...[0, 1, 2, 3].flatMap((n) => [`interface loopback ${n + 1}`, `ip address 172.16.${n}.1 255.255.255.0`, "ip ospf network point-to-point"]),
        "exit",
      ]
    ),
    build: {
      title: "OSPF practice: two areas and a summary",
      difficulty: "Hard",
      minutes: 30,
      summary: "Build a two-area design with R1 as the ABR, then summarize area 1's four networks into one route for area 0.",
      scenario: `The company is splitting OSPF into a backbone and a branch area. R1–R2 and R2's LAN are area 0. R1–R3, R3's LAN and R3's four lab networks (loopbacks 1 to 4, 172.16.0.0/24 to 172.16.3.0/24) are area 1. The R2–R3 link is shut down for this design. R2 should see area 1's lab networks as one summary. ${PLAN}`,
      flagWord: "ospf_areas",
      tasks: [
        {
          title: "R1, the ABR",
          detail: "router ospf 1, router-id 1.1.1.1, network 10.1.12.0 0.0.0.3 area 0 and network 10.1.13.0 0.0.0.3 area 1. With interfaces in two areas, R1 is an area border router.",
          check: c.all(c.ospfAreaIs("r1", G0, "0"), c.ospfAreaIs("r1", G1, "1"), c.ospfRid("r1", "1.1.1.1")),
          do: on("r1", "router ospf 1", "router-id 1.1.1.1", "network 10.1.12.0 0.0.0.3 area 0", "network 10.1.13.0 0.0.0.3 area 1"),
        },
        {
          title: "R2 in area 0",
          detail: "Router ID 2.2.2.2; the link to R1 and the LAN in area 0, LAN passive.",
          check: c.all(c.ospfNbrFull("r2", "1.1.1.1"), c.ospfAreaIs("r2", G2, "0"), c.ospfPassive("r2", G2)),
          do: on("r2", "router ospf 1", "router-id 2.2.2.2", "network 10.1.12.0 0.0.0.3 area 0", "network 192.168.2.0 0.0.0.255 area 0", "passive-interface g0/2"),
        },
        {
          title: "R3 in area 1",
          detail: "Router ID 3.3.3.3; the link to R1, the LAN and 172.16.0.0 0.0.3.255 (all four loopbacks in one statement) in area 1, LAN passive.",
          check: c.all(c.ospfNbrFull("r3", "1.1.1.1"), c.ospfAreaIs("r3", G2, "1"), c.ospfAreaIs("r3", "Loopback3", "1"), c.routeIs("r2", "192.168.3.0", 24, "O IA")),
          do: on("r3", "router ospf 1", "router-id 3.3.3.3", "network 10.1.13.0 0.0.0.3 area 1", "network 192.168.3.0 0.0.0.255 area 1", "network 172.16.0.0 0.0.3.255 area 1", "passive-interface g0/2"),
        },
        {
          title: "Summarize at the ABR",
          detail: "On R2, show ip route ospf lists four O IA routes for 172.16.x.0. On R1: area 1 range 172.16.0.0 255.255.252.0, so area 0 gets one /22 instead.",
          check: c.all(c.ospfRangeIs("r1", "1", "172.16.0.0", "255.255.252.0"), c.routeIs("r2", "172.16.0.0", 22, "O IA"), c.noRoute("r2", "172.16.1.0", 24)),
          do: [...on("r2", "show ip route ospf"), ...on("r1", "router ospf 1", "area 1 range 172.16.0.0 255.255.252.0")],
        },
        {
          title: "Verify",
          detail: "On R2, show ip route ospf: one O IA 172.16.0.0/22 and O IA 192.168.3.0/24. PC2 pings 172.16.3.1 and PC3.",
          check: c.all(c.routeIs("r2", "172.16.0.0", 22, "O IA"), c.routeIs("r2", "192.168.3.0", 24, "O IA"), c.reaches("pc2", "172.16.3.1"), c.reaches("pc2", "192.168.3.10")),
          do: [...on("r2", "show ip route ospf"), ...on("pc2", "ping 172.16.3.1", "ping 192.168.3.10")],
        },
      ],
    },
    fix: {
      title: "OSPF troubleshooting: the area that won't join",
      difficulty: "Hard",
      minutes: 25,
      summary: "A two-area design with an area mismatch on the ABR link and a summary that only covers half the networks.",
      scenario: `R1 should be the ABR between area 0 (R1–R2 and R2's LAN) and area 1 (R1–R3, R3's LAN and 172.16.0.0/24 to 172.16.3.0/24, summarized as 172.16.0.0/22 into area 0). R1 and R3 aren't neighbors, and the summary looks wrong. ${PLAN}`,
      flagWord: "ospf_areas_fixed",
      faults: [
        { device: "r3", find: "network 10.1.13.0 0.0.0.3 area 1", with: ["network 10.1.13.0 0.0.0.3 area 0"] },
        { device: "r1", find: "area 1 range 172.16.0.0 255.255.252.0", with: ["area 1 range 172.16.0.0 255.255.254.0"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip ospf neighbor and show ip ospf interface brief on R1 and R3.",
          check: c.all(c.ran("r1", /^show ip ospf interface brief/), c.ran("r3", /^show ip ospf interface brief/)),
          do: [...on("r1", "show ip ospf neighbor", "show ip ospf interface brief"), ...on("r3", "show ip ospf neighbor", "show ip ospf interface brief")],
        },
        {
          title: "R1 and R3 disagree on the area",
          detail: "Both ends of a link must be in the same area. The design puts R1–R3 in area 1.",
          check: c.all(c.ospfAreaIs("r3", G0, "1"), c.ospfNbrFull("r1", "3.3.3.3")),
          do: on("r3", "router ospf 1", "no network 10.1.13.0 0.0.0.3 area 0", "network 10.1.13.0 0.0.0.3 area 1"),
        },
        {
          title: "Half a summary",
          detail: "R2 sees 172.16.0.0/23 plus 172.16.2.0 and 172.16.3.0 separately. A /23 covers only two /24s; four need a /22.",
          check: c.all(c.ospfRangeIs("r1", "1", "172.16.0.0", "255.255.252.0"), c.routeIs("r2", "172.16.0.0", 22, "O IA"), c.noRoute("r2", "172.16.3.0", 24)),
          do: on("r1", "router ospf 1", "no area 1 range 172.16.0.0 255.255.254.0", "area 1 range 172.16.0.0 255.255.252.0"),
        },
        {
          title: "Verify",
          detail: "PC2 pings 172.16.3.1 and PC3.",
          check: c.all(c.reaches("pc2", "172.16.3.1"), c.reaches("pc2", "192.168.3.10")),
          do: on("pc2", "ping 172.16.3.1", "ping 192.168.3.10"),
        },
      ],
    },
  },

  /* ---------- 7. Router IDs and MTU ---------- */
  {
    ...base,
    id: "p-ospf-rid-mtu",
    topic: "Routing",
    devices: devices(
      ["interface loopback 0", "ip address 1.1.1.1 255.255.255.255", "exit", "router ospf 1", "network 10.1.12.0 0.0.0.3 area 0", "network 10.1.13.0 0.0.0.3 area 0", "exit"],
      ["interface loopback 0", "ip address 2.2.2.2 255.255.255.255", "exit", "router ospf 1", "network 10.1.12.0 0.0.0.3 area 0", "network 10.1.23.0 0.0.0.3 area 0", "network 192.168.2.0 0.0.0.255 area 0", "passive-interface gigabitethernet0/2", "exit"],
      ["interface loopback 0", "ip address 3.3.3.3 255.255.255.255", "exit", "router ospf 1", "network 10.1.13.0 0.0.0.3 area 0", "network 10.1.23.0 0.0.0.3 area 0", "network 192.168.3.0 0.0.0.255 area 0", "passive-interface gigabitethernet0/2", "exit"]
    ),
    build: {
      title: "OSPF practice: router IDs, loopbacks and MTU",
      difficulty: "Medium",
      minutes: 20,
      summary: "Pin each router ID with router-id, advertise the loopbacks, and set a matching IP MTU on a link that runs over a provider tunnel.",
      scenario: `OSPF runs, but the router IDs were picked automatically, and the loopbacks (used for management) aren't advertised. The R1–R3 link is being moved onto a provider service that only carries 1400-byte packets, so both ends need ip mtu 1400. ${PLAN}`,
      flagWord: "ospf_rid_mtu",
      tasks: [
        {
          title: "Where the IDs came from",
          detail: "show ip protocols on R1: with no router-id command, OSPF took the highest loopback address. Set router-id 1.1.1.1, 2.2.2.2 and 3.3.3.3 explicitly so a new loopback can never change them, then clear ip ospf process (yes) on each router.",
          check: c.all(c.ospfRid("r1", "1.1.1.1"), c.ospfRid("r2", "2.2.2.2"), c.ospfRid("r3", "3.3.3.3")),
          do: [...on("r1", "show ip protocols"), ...on("r1", "router ospf 1", "router-id 1.1.1.1"), ...clear("r1"), ...on("r2", "router ospf 1", "router-id 2.2.2.2"), ...clear("r2"), ...on("r3", "router ospf 1", "router-id 3.3.3.3"), ...clear("r3")],
        },
        {
          title: "Advertise the loopbacks",
          detail: "On each router: network <its loopback> 0.0.0.0 area 0 (a 0.0.0.0 wildcard matches exactly one address).",
          check: c.all(c.routeIs("r1", "2.2.2.2", 32, "O"), c.routeIs("r1", "3.3.3.3", 32, "O"), c.routeIs("r2", "1.1.1.1", 32, "O")),
          do: [...on("r1", "router ospf 1", "network 1.1.1.1 0.0.0.0 area 0"), ...on("r2", "router ospf 1", "network 2.2.2.2 0.0.0.0 area 0"), ...on("r3", "router ospf 1", "network 3.3.3.3 0.0.0.0 area 0")],
        },
        {
          title: "Match the MTU",
          detail: "ip mtu 1400 on R1 Gi0/1 and R3 Gi0/0. OSPF compares MTUs in its database exchange; if the ends differ, the neighbors stick in EXSTART/EXCHANGE.",
          check: c.all(c.ifaceMtu("r1", G1, 1400), c.ifaceMtu("r3", G0, 1400), c.ospfNbrFull("r1", "3.3.3.3")),
          do: [...on("r1", "interface g0/1", "ip mtu 1400"), ...on("r3", "interface g0/0", "ip mtu 1400")],
        },
        {
          title: "Verify",
          detail: "show ip ospf neighbor on R1: 2.2.2.2 and 3.3.3.3 FULL. PC2 pings 3.3.3.3 and PC3.",
          check: c.all(c.ospfNbrFull("r1", "2.2.2.2"), c.ospfNbrFull("r1", "3.3.3.3"), c.reaches("pc2", "3.3.3.3"), c.reaches("pc2", "192.168.3.10")),
          do: [...on("r1", "show ip ospf neighbor"), ...on("pc2", "ping 3.3.3.3", "ping 192.168.3.10")],
        },
      ],
    },
    fix: {
      title: "OSPF troubleshooting: EXSTART and a twin",
      difficulty: "Hard",
      minutes: 20,
      summary: "Two adjacencies that never reach FULL: an MTU mismatch stuck in EXSTART and two routers with the same router ID.",
      scenario: `Router IDs should be 1.1.1.1, 2.2.2.2 and 3.3.3.3, and the R1–R3 link uses ip mtu 1400 at both ends. R1 shows R3 stuck in EXSTART, R2 and R3 won't become neighbors, and R3's console keeps logging a duplicate router-id. ${PLAN}`,
      flagWord: "ospf_rid_mtu_fixed",
      faults: [
        { device: "r3", find: "ip mtu 1400", with: [] },
        { device: "r3", find: "router-id 3.3.3.3", with: ["router-id 2.2.2.2"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip ospf neighbor on R1 and R3, and show ip protocols on R2 and R3.",
          check: c.all(c.ran("r1", /^show ip ospf neighbor/), c.ran("r3", /^show ip protocols/)),
          do: [...on("r1", "show ip ospf neighbor"), ...on("r3", "show ip ospf neighbor", "show ip protocols"), ...on("r2", "show ip protocols")],
        },
        {
          title: "Stuck in EXSTART",
          detail: "Compare show interfaces (or show ip interface) for the IP MTU on R1 Gi0/1 and R3 Gi0/0.",
          check: c.all(c.ifaceMtu("r3", G0, 1400), c.ospfNbrFull("r1", "2.2.2.2")),
          do: on("r3", "interface g0/0", "ip mtu 1400"),
        },
        {
          title: "Two routers called 2.2.2.2",
          detail: "R3 uses R2's router ID, so they refuse to become neighbors. Give R3 its own ID back and restart its OSPF process.",
          check: c.all(c.ospfRid("r3", "3.3.3.3"), c.ospfNbrFull("r2", "3.3.3.3"), c.ospfNbrFull("r1", "3.3.3.3")),
          do: [...on("r3", "router ospf 1", "router-id 3.3.3.3"), ...clear("r3")],
        },
        {
          title: "Verify",
          detail: "Every router has two FULL neighbors. PC2 pings 3.3.3.3 and PC3.",
          check: c.all(c.ospfNbrFull("r1", "3.3.3.3"), c.ospfNbrFull("r2", "3.3.3.3"), c.reaches("pc2", "3.3.3.3"), c.reaches("pc2", "192.168.3.10")),
          do: [...on("r1", "show ip ospf neighbor"), ...on("pc2", "ping 3.3.3.3", "ping 192.168.3.10")],
        },
      ],
    },
  },

  /* ---------- 8. Interface mode and passive-interface default ---------- */
  {
    ...base,
    id: "p-ospf-interface",
    topic: "Routing",
    devices: devices(),
    build: {
      title: "OSPF practice: interface mode and passive by default",
      difficulty: "Medium",
      minutes: 20,
      summary: "Enable OSPF per interface with ip ospf 1 area 0 instead of network statements, and make every interface passive unless it needs a neighbor.",
      scenario: `The new standard says: no network statements (enable OSPF on each interface), and every interface is passive by default, with exceptions only for links to other routers. ${PLAN}`,
      flagWord: "ospf_interface",
      tasks: [
        {
          title: "Processes and passive by default",
          detail: "On each router: router ospf 1, its router ID, and passive-interface default.",
          check: c.all(c.ospfRid("r1", "1.1.1.1"), c.ospfRid("r2", "2.2.2.2"), c.ospfRid("r3", "3.3.3.3"), ...ALL.map((id) => c.ran(id, /^passive-interface default/))),
          do: ALL.flatMap((id, index) => on(id, "router ospf 1", `router-id ${index + 1}.${index + 1}.${index + 1}.${index + 1}`, "passive-interface default")),
        },
        {
          title: "Enable OSPF on the interfaces",
          detail: "ip ospf 1 area 0 on every link interface (R1 Gi0/0 and Gi0/1, R2 and R3 Gi0/0 and Gi0/1) and on the two LAN interfaces (R2 and R3 Gi0/2).",
          check: c.all(c.ospfAreaIs("r1", G0, "0"), c.ospfAreaIs("r1", G1, "0"), c.ospfAreaIs("r2", G1, "0"), c.ospfAreaIs("r2", G2, "0"), c.ospfAreaIs("r3", G0, "0"), c.ospfAreaIs("r3", G2, "0")),
          do: [
            ...on("r1", "interface g0/0", "ip ospf 1 area 0", "interface g0/1", "ip ospf 1 area 0"),
            ...on("r2", "interface g0/0", "ip ospf 1 area 0", "interface g0/1", "ip ospf 1 area 0", "interface g0/2", "ip ospf 1 area 0"),
            ...on("r3", "interface g0/0", "ip ospf 1 area 0", "interface g0/1", "ip ospf 1 area 0", "interface g0/2", "ip ospf 1 area 0"),
          ],
        },
        {
          title: "The exceptions",
          detail: "Nothing forms yet: every interface is passive. Under router ospf 1, no passive-interface for each link to another router (R1 Gi0/0 and Gi0/1; R2 and R3 Gi0/0 and Gi0/1). The LANs stay passive.",
          check: c.all(c.ospfNbrFull("r1", "2.2.2.2"), c.ospfNbrFull("r1", "3.3.3.3"), c.ospfNbrFull("r2", "3.3.3.3"), c.ospfPassive("r2", G2), c.ospfPassive("r3", G2)),
          do: [
            ...on("r1", "router ospf 1", "no passive-interface g0/0", "no passive-interface g0/1"),
            ...on("r2", "router ospf 1", "no passive-interface g0/0", "no passive-interface g0/1"),
            ...on("r3", "router ospf 1", "no passive-interface g0/0", "no passive-interface g0/1"),
          ],
        },
        {
          title: "Verify",
          detail: "show ip ospf interface brief on R2 lists three interfaces in area 0. PC2 pings PC3.",
          check: c.all(c.ran("r2", /^show ip ospf interface brief/), c.reaches("pc2", "192.168.3.10")),
          do: [...on("r2", "show ip ospf interface brief"), ...on("pc2", "ping 192.168.3.10")],
        },
      ],
    },
    fix: {
      title: "OSPF troubleshooting: passive by mistake",
      difficulty: "Medium",
      minutes: 20,
      summary: "Interface-mode OSPF with passive-interface default: a forgotten exception, a missing interface and an area mismatch.",
      scenario: `Every router uses ip ospf 1 area 0 on its interfaces and passive-interface default, with exceptions for router links. R2 and R3 aren't neighbors, R1 and R3 aren't either, and PC3's LAN is missing everywhere. ${PLAN}`,
      flagWord: "ospf_interface_fixed",
      faults: [
        { device: "r2", find: "no passive-interface g0/1", with: [] },
        { device: "r1", after: "interface g0/1", find: "ip ospf 1 area 0", with: ["ip ospf 1 area 1"] },
        { device: "r3", after: "interface g0/2", find: "ip ospf 1 area 0", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip ospf interface brief and show ip ospf neighbor on all three routers.",
          check: c.all(...ALL.map((id) => c.ran(id, /^show ip ospf interface brief/))),
          do: ALL.flatMap((id) => on(id, "show ip ospf interface brief", "show ip ospf neighbor")),
        },
        {
          title: "R2 and R3",
          detail: "R2 sends no hellos toward R3. With passive-interface default, every router link needs an exception.",
          check: c.all(c.not(c.ospfPassive("r2", G1)), c.ospfNbrFull("r2", "3.3.3.3")),
          do: on("r2", "router ospf 1", "no passive-interface g0/1"),
        },
        {
          title: "R1 and R3",
          detail: "R1's end of the link is in a different area.",
          check: c.all(c.ospfAreaIs("r1", G1, "0"), c.ospfNbrFull("r1", "3.3.3.3")),
          do: on("r1", "interface g0/1", "ip ospf 1 area 0"),
        },
        {
          title: "PC3's LAN",
          detail: "R3's LAN interface isn't in OSPF at all.",
          check: c.all(c.ospfAreaIs("r3", G2, "0"), c.routeIs("r1", "192.168.3.0", 24, "O")),
          do: on("r3", "interface g0/2", "ip ospf 1 area 0"),
        },
        {
          title: "Verify",
          detail: "PC2 pings PC3.",
          check: c.reaches("pc2", "192.168.3.10"),
          do: on("pc2", "ping 192.168.3.10"),
        },
      ],
    },
  },
];

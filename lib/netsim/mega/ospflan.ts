import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, pc, type Draft } from "./kit";

const PLAN =
  "Plan. R1, R2 and R3 (2911) share one Ethernet segment, 10.0.0.0/24, through SW (2960): R1 Gi0/0 10.0.0.1 on Fa0/1, R2 Gi0/0 10.0.0.2 on Fa0/2, R3 Gi0/0 10.0.0.3 on Fa0/3. R1 and R3 also have a direct backup link: R1 Gi0/2 10.13.0.1/30 to R3 Gi0/2 10.13.0.2/30. Each router has an office LAN on Gi0/1 (.1): R1 10.1.0.0/24 with PC-1 10.1.0.10, R2 10.2.0.0/24 with PC-2 10.2.0.10, R3 10.3.0.0/24 with PC-3 10.3.0.10. OSPF process 1, area 0, router IDs 1.1.1.1, 2.2.2.2 and 3.3.3.3.";

const LINKS: LabSpec["links"] = [
  ["r1", "GigabitEthernet0/0", "sw", "FastEthernet0/1"],
  ["r2", "GigabitEthernet0/0", "sw", "FastEthernet0/2"],
  ["r3", "GigabitEthernet0/0", "sw", "FastEthernet0/3"],
  ["r1", "GigabitEthernet0/2", "r3", "GigabitEthernet0/2"],
  ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/1"],
  ["pc2", "FastEthernet0", "r2", "GigabitEthernet0/1"],
  ["pc3", "FastEthernet0", "r3", "GigabitEthernet0/1"],
];

const PCS = [pc("pc1", "PC-1", "10.1.0.10", "10.1.0.1"), pc("pc2", "PC-2", "10.2.0.10", "10.2.0.1"), pc("pc3", "PC-3", "10.3.0.10", "10.3.0.1")];
const ROUTERS = ["r1", "r2", "r3"];

export const OSPF_LAN: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-ospf-dr-build",
    title: "Mega build: choose the DR and steer the traffic",
    difficulty: "Hard",
    minutes: 60,
    summary: "OSPF on a shared Ethernet segment: decide who becomes DR and BDR with priorities, keep one router out of the election, and use interface costs to make a direct link the backup path.",
    scenario: `A logistics company's three sites share a metro Ethernet segment, and two of them also have a direct backup link. The network team wants R2 (the biggest router) as DR, R1 as BDR, R3 never elected, and traffic between R1 and R3 to go over the shared segment unless it fails. Everything is at factory defaults. ${PLAN}`,
    flagWord: "dr_elected",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name R1, R2, R3 and SW, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(...ROUTERS.map((id) => c.hostname(id, id.toUpperCase())), c.hostname("sw", "SW"), ...[...ROUTERS, "sw"].map((id) => c.enableSecretSet(id))),
      },
      {
        title: "Addressing",
        detail: "Address and enable every router interface from the plan.",
        check: c.all(c.ifaceIp("r2", "GigabitEthernet0/0", "10.0.0.2", MASK24), c.ifaceIp("r3", "GigabitEthernet0/2", "10.13.0.2", MASK30), c.reaches("r1", "10.0.0.3"), c.reaches("r1", "10.13.0.2"), c.reaches("pc2", "10.2.0.1")),
      },
      {
        title: "OSPF everywhere",
        detail: "Run OSPF 1 in area 0 on all three routers with the plan's router IDs. Advertise every connected network and make the office LANs passive.",
        check: c.all(c.ospfRid("r3", "3.3.3.3"), c.ospfPassive("r2", "GigabitEthernet0/1"), c.routeIs("r1", "10.3.0.0", 24, "O"), c.routeIs("r3", "10.2.0.0", 24, "O")),
      },
      {
        title: "Elect the DR you want",
        detail: "On the shared segment: R2 priority 200, R1 priority 100, R3 priority 0. The election isn't pre-emptive, so restart OSPF (clear ip ospf process) once the priorities are set. R2 must be DR, R1 BDR, R3 DROTHER.",
        check: c.all(c.ospfPriorityIs("r3", "GigabitEthernet0/0", 0), c.ospfRole("r2", "GigabitEthernet0/0", "DR"), c.ospfRole("r1", "GigabitEthernet0/0", "BDR"), c.ospfRole("r3", "GigabitEthernet0/0", "DROTHER")),
      },
      {
        title: "Make the direct link the backup",
        detail: "Set OSPF cost 50 on both ends of the R1–R3 direct link, so R3 reaches PC-1 through the shared segment (via 10.0.0.1).",
        check: c.all(c.pathVia("pc3", "10.1.0.10", "10.0.0.1")),
      },
      {
        title: "Test the backup",
        detail: "Shut R3 Gi0/0, check that PC-3 still reaches PC-1 (now over the direct link), then bring Gi0/0 back.",
        check: c.all(c.ran("r3", /^show ip route/), c.ifaceUp("r3", "GigabitEthernet0/0")),
      },
      {
        title: "Prove it and save",
        detail: "From PC-3 ping PC-1 and PC-2, then save the three routers.",
        check: c.all(c.reaches("pc3", "10.1.0.10"), c.reaches("pc3", "10.2.0.10"), ...ROUTERS.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("r1", "R1", "2911"), blank("r2", "R2", "2911"), blank("r3", "R3", "2911"), blank("sw", "SW", "2960")],
    links: LINKS,
    start: "r2",
  },

  /* ============ Fix ============ */
  {
    id: "mega-ospf-dr-fix",
    title: "Mega fix: the wrong router became DR",
    difficulty: "Medium",
    minutes: 40,
    summary: "The shared-segment OSPF network with four faults: a priority that keeps R2 out of the election, a hello timer mismatch, a cost on only one end of the backup link and an office LAN nobody advertises.",
    scenario: `The three-site OSPF network from the build lab has drifted. The enable secret on every router is ${SECRET}. R3 isn't a neighbour of anyone on the shared segment, R1 became DR instead of R2, traffic from R1 to PC-3 takes the backup link, and nobody can reach PC-2. ${PLAN}`,
    flagWord: "dr_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip ospf neighbor and show ip ospf interface brief on all three routers.",
        check: c.all(...ROUTERS.map((id) => c.ran(id, /^show ip ospf neighbor$/)), c.ran("r2", /^show ip ospf interface brief$/)),
      },
      {
        title: "R3 is alone",
        detail: "R3 has no neighbours on the shared segment. Find the mismatch and fix it on R3.",
        check: c.all(c.ospfHelloIs("r3", "GigabitEthernet0/0", 10), c.ospfNbrFull("r2", "3.3.3.3")),
      },
      {
        title: "The wrong DR",
        detail: "R2 can never be elected with its current priority. Set it back to 200 and re-run the election so R2 is DR and R1 BDR.",
        check: c.all(c.ospfPriorityIs("r2", "GigabitEthernet0/0", 200), c.ospfRole("r2", "GigabitEthernet0/0", "DR"), c.ospfRole("r1", "GigabitEthernet0/0", "BDR")),
      },
      {
        title: "One-way backup link",
        detail: "R3 avoids the direct link but R1 doesn't. Make the cost match on both ends (50).",
        check: c.all(c.pathVia("pc1", "10.3.0.10", "10.0.0.3"), c.pathVia("pc3", "10.1.0.10", "10.0.0.1")),
      },
      {
        title: "Nobody reaches PC-2",
        detail: "R2's office LAN isn't in anyone's routing table. Fix R2.",
        check: c.all(c.routeIs("r1", "10.2.0.0", 24, "O"), c.reaches("pc1", "10.2.0.10")),
      },
      {
        title: "Prove it and save",
        detail: "From PC-1 ping PC-2 and PC-3, then save the three routers.",
        check: c.all(c.reaches("pc1", "10.2.0.10"), c.reaches("pc1", "10.3.0.10"), ...ROUTERS.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, derived("r1", "R1", "2911"), derived("r2", "R2", "2911"), derived("r3", "R3", "2911"), derived("sw", "SW", "2960")],
    links: LINKS,
    start: "r1",
  },
];

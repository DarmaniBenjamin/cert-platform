import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, dhcpPc, isp, pc, type Draft } from "./kit";

const PLAN =
  "Plan. VLAN 10 TEACHERS 172.16.10.0/24 and VLAN 20 STUDENTS 172.16.20.0/24. Two distribution switches (Catalyst 3650) share the gateway with HSRP: DSW1 is .2, DSW2 is .3 and the virtual gateway is .1 in both VLANs, using HSRP group 10 for VLAN 10 and 20 for VLAN 20. DSW1 should be active for VLAN 10 and DSW2 for VLAN 20 (priority 110 with preempt on the active one). DSW1 and DSW2 are joined by Gi1/0/22–23. ASW1 and ASW2 (2960) each have Gi0/1 to DSW1 and Gi0/2 to DSW2 (ASW1 uses DSW Gi1/0/1, ASW2 uses Gi1/0/2). EDGE Gi0/1 10.0.1.1/30 connects to DSW1 Gi1/0/24 10.0.1.2/30 and EDGE Gi0/2 10.0.2.1/30 to DSW2 Gi1/0/24 10.0.2.2/30. EDGE Gi0/0 is 203.0.113.2/30 to the ISP (203.0.113.1). OSPF 1, area 0: EDGE 1.1.1.1, DSW1 2.2.2.2, DSW2 3.3.3.3. EDGE hands out addresses. PCs: TEACHER-1 on ASW1 Fa0/1 and STUDENT-1 on ASW1 Fa0/2, STUDENT-2 on ASW2 Fa0/1 (all DHCP), and the GRADES server 172.16.10.50 on ASW2 Fa0/2.";

const LINKS: LabSpec["links"] = [
  ["edge", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["edge", "GigabitEthernet0/1", "dsw1", "GigabitEthernet1/0/24"],
  ["edge", "GigabitEthernet0/2", "dsw2", "GigabitEthernet1/0/24"],
  ["dsw1", "GigabitEthernet1/0/23", "dsw2", "GigabitEthernet1/0/23"],
  ["dsw1", "GigabitEthernet1/0/22", "dsw2", "GigabitEthernet1/0/22"],
  ["dsw1", "GigabitEthernet1/0/1", "asw1", "GigabitEthernet0/1"],
  ["dsw2", "GigabitEthernet1/0/1", "asw1", "GigabitEthernet0/2"],
  ["dsw1", "GigabitEthernet1/0/2", "asw2", "GigabitEthernet0/1"],
  ["dsw2", "GigabitEthernet1/0/2", "asw2", "GigabitEthernet0/2"],
  ["teacher", "FastEthernet0", "asw1", "FastEthernet0/1"],
  ["student1", "FastEthernet0", "asw1", "FastEthernet0/2"],
  ["student2", "FastEthernet0", "asw2", "FastEthernet0/1"],
  ["grades", "FastEthernet0", "asw2", "FastEthernet0/2"],
];

const PCS = [dhcpPc("teacher", "TEACHER-1"), dhcpPc("student1", "STUDENT-1"), dhcpPc("student2", "STUDENT-2"), pc("grades", "GRADES", "172.16.10.50", "172.16.10.1")];
const SWITCHES = ["dsw1", "dsw2", "asw1", "asw2"] as const;

export const SCHOOL: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-school-build",
    title: "Mega build: the secondary school campus",
    difficulty: "Hard",
    minutes: 90,
    summary: "Two distribution switches sharing the gateway with HSRP, STP roots that match, an LACP link between them, OSPF to the edge, DHCP relay, PAT, and students kept away from the teachers' network.",
    scenario: `St. Mark's Secondary is building a redundant campus network so one failed switch doesn't stop classes. Every device is new and at factory defaults (the ISP is already live). Teachers and students both need internet; students must never reach the teachers' VLAN, including the GRADES server. ${PLAN}`,
    flagWord: "st_marks_redundant",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name every device (EDGE, DSW1, DSW2, ASW1, ASW2), set the enable secret to ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(...["edge", ...SWITCHES].map((id) => c.all(c.hostname(id, id.toUpperCase()), c.enableSecretSet(id)))),
      },
      {
        title: "VLANs everywhere",
        detail: "Create VLAN 10 TEACHERS and VLAN 20 STUDENTS on all four switches, and run Rapid PVST+ on all of them.",
        check: c.all(...SWITCHES.flatMap((id) => [c.vlanNamed(id, 10, "TEACHERS"), c.vlanNamed(id, 20, "STUDENTS"), c.rapidPvst(id)])),
      },
      {
        title: "The distribution link",
        detail: "Bundle DSW1 and DSW2 Gi1/0/22–23 into port-channel 1 with LACP and make it an 802.1Q trunk.",
        check: c.all(c.bundled("dsw1", 1, 2, "LACP"), c.bundled("dsw2", 1, 2, "LACP"), c.trunk("dsw1", "Port-channel1"), c.trunk("dsw2", "Port-channel1")),
      },
      {
        title: "Access uplinks and edge ports",
        detail: "Make every link between the access and distribution switches a static trunk. On ASW1 and ASW2, put the PC ports in their VLANs (Fa0/1 TEACHER-1 VLAN 10, Fa0/2 STUDENT-1 VLAN 20 on ASW1; Fa0/1 STUDENT-2 VLAN 20, Fa0/2 GRADES VLAN 10 on ASW2) with PortFast and BPDU Guard.",
        check: c.all(
          c.trunk("asw1", "GigabitEthernet0/1"),
          c.trunk("asw1", "GigabitEthernet0/2"),
          c.trunk("asw2", "GigabitEthernet0/1"),
          c.trunk("asw2", "GigabitEthernet0/2"),
          c.accessPort("asw1", "FastEthernet0/1", 10),
          c.accessPort("asw1", "FastEthernet0/2", 20),
          c.accessPort("asw2", "FastEthernet0/1", 20),
          c.accessPort("asw2", "FastEthernet0/2", 10),
          c.edgeGuarded("asw1", "FastEthernet0/2"),
          c.edgeGuarded("asw2", "FastEthernet0/1")
        ),
      },
      {
        title: "Roots that match the gateways",
        detail: "Make DSW1 the root bridge for VLAN 10 (secondary for 20) and DSW2 the root for VLAN 20 (secondary for 10).",
        check: c.all(c.stpRootIs("asw1", 10, "dsw1"), c.stpRootIs("asw2", 10, "dsw1"), c.stpRootIs("asw1", 20, "dsw2"), c.stpRootIs("asw2", 20, "dsw2")),
      },
      {
        title: "SVIs and HSRP",
        detail: "Turn on IP routing on both DSWs, create the SVIs (.2 on DSW1, .3 on DSW2) and HSRP with virtual address .1: group 10 on VLAN 10 with DSW1 active, group 20 on VLAN 20 with DSW2 active (priority 110, preempt).",
        check: c.all(
          c.ipRouting("dsw1"),
          c.ipRouting("dsw2"),
          c.ifaceIp("dsw1", "Vlan10", "172.16.10.2", MASK24),
          c.ifaceIp("dsw2", "Vlan20", "172.16.20.3", MASK24),
          c.hsrp("dsw1", "Vlan10", 10, { ip: "172.16.10.1", priority: 110, preempt: true, state: "Active" }),
          c.hsrp("dsw2", "Vlan10", 10, { state: "Standby" }),
          c.hsrp("dsw2", "Vlan20", 20, { ip: "172.16.20.1", priority: 110, preempt: true, state: "Active" }),
          c.hsrp("dsw1", "Vlan20", 20, { state: "Standby" })
        ),
      },
      {
        title: "Uplinks and OSPF",
        detail: "Address EDGE Gi0/0, Gi0/1 and Gi0/2 and the DSWs' routed Gi1/0/24 ports. Run OSPF 1 in area 0 on all three with the router IDs from the plan, advertise both VLANs from both DSWs with the SVIs passive, and have EDGE send a default route to the ISP into OSPF.",
        check: c.all(
          c.routedPort("dsw1", "GigabitEthernet1/0/24"),
          c.routedPort("dsw2", "GigabitEthernet1/0/24"),
          c.ospfNbrFull("edge", "2.2.2.2"),
          c.ospfNbrFull("edge", "3.3.3.3"),
          c.ospfPassive("dsw1", "Vlan10"),
          c.ospfPassive("dsw2", "Vlan20"),
          c.routeIs("dsw2", "0.0.0.0", 0, "O*E2"),
          c.routeIs("edge", "172.16.20.0", 24, "O")
        ),
      },
      {
        title: "DHCP from the edge",
        detail: "On EDGE, pools TEACHERS and STUDENTS (default router .1, DNS 8.8.8.8, .1 to .20 excluded in each). On both DSWs, relay each VLAN to EDGE's address on its own link. Renew on the three DHCP PCs.",
        check: c.all(
          c.dhcpPool("edge", "172.16.10.0", "172.16.10.1"),
          c.dhcpPool("edge", "172.16.20.0", "172.16.20.1"),
          c.helperAddress("dsw1", "Vlan20", "10.0.1.1"),
          c.helperAddress("dsw2", "Vlan10", "10.0.2.1"),
          c.dhcpLeased("teacher", "172.16.10.0", MASK24),
          c.dhcpLeased("student1", "172.16.20.0", MASK24),
          c.dhcpLeased("student2", "172.16.20.0", MASK24)
        ),
      },
      {
        title: "Internet",
        detail: "PAT 172.16.0.0/16 (access list 1) on EDGE to the Gi0/0 address. Both DSW links are inside.",
        check: c.all(c.natOverload("edge"), c.natRole("edge", "GigabitEthernet0/1", "inside"), c.natRole("edge", "GigabitEthernet0/2", "inside"), c.reaches("teacher", "8.8.8.8"), c.reaches("student2", "8.8.8.8")),
      },
      {
        title: "Students stay out",
        detail: "Extended ACL STUDENTS-IN, inbound on VLAN 20's SVI on both DSWs (whichever is active must enforce it): deny VLAN 20 to VLAN 10, permit everything else, and don't break DHCP.",
        check: c.all(c.aclApplied("dsw1", "Vlan20", "in", "STUDENTS-IN"), c.aclApplied("dsw2", "Vlan20", "in", "STUDENTS-IN"), c.blocked("student1", "172.16.10.50"), c.blocked("student2", "172.16.10.50"), c.reaches("teacher", "172.16.10.50")),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from TEACHER-1 and STUDENT-2, ping GRADES from TEACHER-1, then save all five devices.",
        check: c.all(c.reaches("teacher", "8.8.8.8"), c.reaches("student2", "8.8.8.8"), c.reaches("teacher", "172.16.10.50"), ...["edge", ...SWITCHES].map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("edge", "EDGE", "2911"), blank("dsw1", "DSW1", "3650"), blank("dsw2", "DSW2", "3650"), blank("asw1", "ASW1", "2960"), blank("asw2", "ASW2", "2960"), isp()],
    links: LINKS,
    start: "dsw1",
  },

  /* ============ Fix ============ */
  {
    id: "mega-school-fix",
    title: "Mega fix: exam week at the school",
    difficulty: "Hard",
    minutes: 75,
    summary: "The redundant school campus, with faults in HSRP, spanning tree, trunking, DHCP, OSPF and an ACL that only one switch enforces.",
    scenario: `It's exam week at St. Mark's Secondary and the redundant campus network from the build lab isn't behaving. The enable secret on every device is ${SECRET}. Reports: the teachers' gateway keeps flapping and the switches log duplicate addresses, ASW2 keeps logging a native VLAN problem, students get no addresses, students have no internet even with an address, and a student was seen browsing the GRADES server. Find every fault and fix it without removing redundancy or security. ${PLAN}`,
    flagWord: "st_marks_exam_ready",
    tasks: [
      {
        title: "Look first",
        detail: "Run show standby brief on both DSWs, show spanning-tree vlan 10 on ASW1, show interfaces trunk on ASW2, show ip ospf neighbor on EDGE and show ip dhcp pool on EDGE.",
        check: c.all(c.ran("dsw1", /^show standby( brief)?$/), c.ran("dsw2", /^show standby( brief)?$/), c.ran("asw1", /^show spanning-tree vlan 10$/), c.ran("asw2", /^show interfaces trunk$/), c.ran("edge", /^show ip ospf neighbor$/)),
      },
      {
        title: "Two active gateways",
        detail: "In VLAN 10 both DSWs think they're active. Make them one HSRP group (10) again, with DSW1 active and DSW2 standby, then renew on TEACHER-1.",
        check: c.all(c.dhcpLeased("teacher", "172.16.10.0", MASK24), c.hsrp("dsw1", "Vlan10", 10, { ip: "172.16.10.1", state: "Active" }), c.hsrp("dsw2", "Vlan10", 10, { state: "Standby" })),
      },
      {
        title: "Root in the wrong place",
        detail: "VLAN 10's traffic takes a detour: its root bridge isn't the switch that's the active gateway. Make DSW1 the root for VLAN 10 again.",
        check: c.all(c.stpRootIs("asw1", 10, "dsw1"), c.stpRootIs("asw2", 10, "dsw1")),
      },
      {
        title: "The native VLAN complaint",
        detail: "Find the trunk whose two ends disagree about the native VLAN and make them match the rest of the campus (VLAN 1).",
        check: c.all(c.nativeVlan("asw2", "GigabitEthernet0/2", 1), c.nativeVlan("dsw2", "GigabitEthernet1/0/2", 1)),
      },
      {
        title: "Students get no address",
        detail: "The relays work; the STUDENTS pool doesn't. Fix it on EDGE and renew on STUDENT-1 and STUDENT-2.",
        check: c.all(c.dhcpPool("edge", "172.16.20.0", "172.16.20.1"), c.dhcpLeased("student1", "172.16.20.0", MASK24), c.dhcpLeased("student2", "172.16.20.0", MASK24)),
      },
      {
        title: "Students have no internet",
        detail: "Students' gateway is DSW2, and DSW2 has no route out. Find why and fix it.",
        check: c.all(c.ospfNbrFull("edge", "3.3.3.3"), c.routeIs("dsw2", "0.0.0.0", 0, "O*E2"), c.reaches("student2", "8.8.8.8")),
      },
      {
        title: "A student reached GRADES",
        detail: "STUDENTS-IN exists on both DSWs, but only one of them actually enforces it. Fix that.",
        check: c.all(c.aclApplied("dsw2", "Vlan20", "in", "STUDENTS-IN"), c.blocked("student1", "172.16.10.50"), c.blocked("student2", "172.16.10.50")),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from TEACHER-1 and STUDENT-2 and GRADES from TEACHER-1, then save all five devices.",
        check: c.all(c.reaches("teacher", "8.8.8.8"), c.reaches("student2", "8.8.8.8"), c.reaches("teacher", "172.16.10.50"), ...["edge", ...SWITCHES].map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, derived("edge", "EDGE", "2911"), derived("dsw1", "DSW1", "3650"), derived("dsw2", "DSW2", "3650"), derived("asw1", "ASW1", "2960"), derived("asw2", "ASW2", "2960"), isp()],
    links: LINKS,
    start: "dsw2",
  },
];

void MASK30;

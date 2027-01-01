import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, pc, type Draft } from "./kit";

const PLAN =
  "Plan. VLANs 10 PICKING, 20 PACKING, 30 OFFICE, 40 CCTV and 99 TRANSIT exist on all three switches. DSW-A and DSW-B (Catalyst 3650) are joined by Gi1/0/23–24 (one PAgP bundle, port-channel 1). ASW (2960) has Gi0/1 to DSW-A Gi1/0/1 and Gi0/2 to DSW-B Gi1/0/1. MST region WAREHOUSE, revision 1: instance 1 carries VLANs 10 and 20 (DSW-A is root, DSW-B backup), instance 2 carries VLANs 30 and 40 (DSW-B root, DSW-A backup). DSW-A is the gateway for VLANs 10 and 20 (10.10.10.1/24, 10.10.20.1/24), DSW-B for 30 and 40 (10.10.30.1/24, 10.10.40.1/24), and they route to each other over VLAN 99 (DSW-A 10.10.99.1/24, DSW-B 10.10.99.2/24) with OSPF 1, area 0. ASW ports: Fa0/1 PICK-1 10.10.10.10 (VLAN 10), Fa0/2 PACK-1 10.10.20.10 (VLAN 20), Fa0/3 OFFICE-1 10.10.30.10 (VLAN 30), Fa0/4 CAM-1 10.10.40.10 (VLAN 40).";

const LINKS: LabSpec["links"] = [
  ["dswa", "GigabitEthernet1/0/23", "dswb", "GigabitEthernet1/0/23"],
  ["dswa", "GigabitEthernet1/0/24", "dswb", "GigabitEthernet1/0/24"],
  ["dswa", "GigabitEthernet1/0/1", "asw", "GigabitEthernet0/1"],
  ["dswb", "GigabitEthernet1/0/1", "asw", "GigabitEthernet0/2"],
  ["pick", "FastEthernet0", "asw", "FastEthernet0/1"],
  ["pack", "FastEthernet0", "asw", "FastEthernet0/2"],
  ["office", "FastEthernet0", "asw", "FastEthernet0/3"],
  ["cam", "FastEthernet0", "asw", "FastEthernet0/4"],
];

const PCS = [pc("pick", "PICK-1", "10.10.10.10", "10.10.10.1"), pc("pack", "PACK-1", "10.10.20.10", "10.10.20.1"), pc("office", "OFFICE-1", "10.10.30.10", "10.10.30.1"), pc("cam", "CAM-1", "10.10.40.10", "10.10.40.1")];
const ALL = ["dswa", "dswb", "asw"];
const REGION = { 1: [10, 20], 2: [30, 40] };

export const WAREHOUSE: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-warehouse-build",
    title: "Mega build: MST in the warehouse",
    difficulty: "Hard",
    minutes: 70,
    summary: "Multiple Spanning Tree with two instances and split roots, a PAgP bundle with a better load-balance method, two Layer 3 switches sharing the gateway work, and OSPF between them over a transit VLAN.",
    scenario: `A distribution warehouse wants both of its core switches carrying traffic instead of one sitting idle. Each core switch is root for half the VLANs and the gateway for the same half. Every switch is at factory defaults. ${PLAN}`,
    flagWord: "warehouse_mst",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name the switches DSW-A, DSW-B and ASW, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("dswa", "DSW-A"), c.hostname("dswb", "DSW-B"), c.hostname("asw", "ASW"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "VLANs everywhere",
        detail: "Create VLANs 10 PICKING, 20 PACKING, 30 OFFICE, 40 CCTV and 99 TRANSIT on all three switches.",
        check: c.all(...ALL.flatMap((id) => [c.vlanNamed(id, 10, "PICKING"), c.vlanNamed(id, 20, "PACKING"), c.vlanNamed(id, 30, "OFFICE"), c.vlanNamed(id, 40, "CCTV"), c.vlanNamed(id, 99, "TRANSIT")])),
      },
      {
        title: "The core bundle",
        detail: "Bundle DSW-A and DSW-B Gi1/0/23–24 into port-channel 1 with PAgP (both desirable), make it a trunk, and change the EtherChannel load-balance method to src-dst-ip on both.",
        check: c.all(c.bundled("dswa", 1, 2, "PAgP"), c.bundled("dswb", 1, 2, "PAgP"), c.trunk("dswa", "Port-channel1"), c.loadBalance("dswa", "src-dst-ip"), c.loadBalance("dswb", "src-dst-ip")),
      },
      {
        title: "Uplinks and ports",
        detail: "Make ASW Gi0/1–2 and the DSWs' Gi1/0/1 trunks, and make ASW Fa0/1–4 access ports with PortFast (Fa0/1 PICK-1 VLAN 10, Fa0/2 PACK-1 VLAN 20, Fa0/3 OFFICE-1 VLAN 30, Fa0/4 CAM-1 VLAN 40).",
        check: c.all(c.trunk("asw", "GigabitEthernet0/1"), c.trunk("asw", "GigabitEthernet0/2"), c.accessPort("asw", "FastEthernet0/1", 10), c.accessPort("asw", "FastEthernet0/2", 20), c.accessPort("asw", "FastEthernet0/3", 30), c.accessPort("asw", "FastEthernet0/4", 40)),
      },
      {
        title: "One MST region",
        detail: "On all three switches: MST mode, region WAREHOUSE, revision 1, instance 1 = VLANs 10,20 and instance 2 = VLANs 30,40.",
        check: c.all(...ALL.flatMap((id) => [c.mstMode(id), c.mstRegionIs(id, "WAREHOUSE", 1, REGION)])),
      },
      {
        title: "Split the roots",
        detail: "DSW-A: priority 24576 for instance 1 and 28672 for instance 2. DSW-B: the opposite.",
        check: c.all(c.mstPriorityIs("dswa", 1, 24576), c.mstPriorityIs("dswa", 2, 28672), c.mstPriorityIs("dswb", 2, 24576), c.mstPriorityIs("dswb", 1, 28672), c.stpRootIs("asw", 10, "dswa"), c.stpRootIs("asw", 40, "dswb")),
      },
      {
        title: "Gateways and transit",
        detail: "Turn on IP routing on both DSWs and create their SVIs from the plan (their two user VLANs plus VLAN 99).",
        check: c.all(c.ipRouting("dswa"), c.ipRouting("dswb"), c.ifaceIp("dswa", "Vlan20", "10.10.20.1", MASK24), c.ifaceIp("dswb", "Vlan40", "10.10.40.1", MASK24), c.ifaceIp("dswb", "Vlan99", "10.10.99.2", MASK24), c.reaches("dswa", "10.10.99.2"), c.reaches("pick", "10.10.10.1")),
      },
      {
        title: "OSPF over VLAN 99",
        detail: "Run OSPF 1, area 0, on both DSWs (router IDs 1.1.1.1 on DSW-A, 2.2.2.2 on DSW-B). Advertise all their VLANs; only VLAN 99 may send hellos.",
        check: c.all(c.ospfNbrFull("dswa", "2.2.2.2"), c.ospfPassive("dswa", "Vlan10"), c.ospfPassive("dswb", "Vlan40"), c.routeIs("dswa", "10.10.40.0", 24, "O")),
      },
      {
        title: "Prove it and save",
        detail: "From PICK-1 ping CAM-1 and OFFICE-1, from PACK-1 ping CAM-1, and save all three switches.",
        check: c.all(c.reaches("pick", "10.10.40.10"), c.reaches("pick", "10.10.30.10"), c.reaches("pack", "10.10.40.10"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("dswa", "DSW-A", "3650"), blank("dswb", "DSW-B", "3650"), blank("asw", "ASW", "2960")],
    links: LINKS,
    start: "dswa",
  },

  /* ============ Fix ============ */
  {
    id: "mega-warehouse-fix",
    title: "Mega fix: the warehouse after the switch swap",
    difficulty: "Hard",
    minutes: 50,
    summary: "The MST warehouse with five faults: a region that doesn't match, a bundle that never negotiates, one root in the wrong place, a camera in the wrong VLAN and a VLAN nobody advertises.",
    scenario: `ASW was replaced last night and the warehouse network from the build lab hasn't been right since. The enable secret on every switch is ${SECRET}. Monitoring shows: ASW sits on an MST region boundary, DSW-A and DSW-B have no port-channel, every VLAN's traffic goes through DSW-A, CAM-1 can't reach its own gateway, and the office can't see the cameras from VLAN 10. ${PLAN}`,
    flagWord: "warehouse_mst_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "Run show spanning-tree mst configuration on ASW, show etherchannel summary on DSW-A, show spanning-tree mst 2 on ASW and show ip route on DSW-A.",
        check: c.all(c.ran("asw", /^show spanning-tree mst configuration$/), c.ran("dswa", /^show etherchannel summary$/), c.ran("asw", /^show spanning-tree mst 2$/), c.ran("dswa", /^show ip route/)),
      },
      {
        title: "ASW is in another region",
        detail: "Make ASW's MST region match the DSWs' exactly.",
        check: c.all(c.mstRegionIs("asw", "WAREHOUSE", 1, REGION)),
      },
      {
        title: "No port-channel",
        detail: "DSW-A and DSW-B both wait for the other to start PAgP. Fix it so the two links bundle.",
        check: c.all(c.bundled("dswa", 1, 2, "PAgP"), c.bundled("dswb", 1, 2, "PAgP")),
      },
      {
        title: "One switch does all the work",
        detail: "DSW-B should be root for instance 2 (priority 24576). Fix it.",
        check: c.all(c.mstPriorityIs("dswb", 2, 24576), c.stpRootIs("asw", 40, "dswb")),
      },
      {
        title: "The camera can't reach its gateway",
        detail: "CAM-1's port is in the wrong VLAN. Fix it.",
        check: c.all(c.accessPort("asw", "FastEthernet0/4", 40), c.reaches("cam", "10.10.40.1")),
      },
      {
        title: "No route to the cameras",
        detail: "DSW-A has no route to 10.10.40.0/24. Fix DSW-B's OSPF.",
        check: c.all(c.routeIs("dswa", "10.10.40.0", 24, "O"), c.reaches("pick", "10.10.40.10")),
      },
      {
        title: "Prove it and save",
        detail: "From PICK-1 ping CAM-1 and OFFICE-1, then save all three switches.",
        check: c.all(c.reaches("pick", "10.10.40.10"), c.reaches("pick", "10.10.30.10"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, derived("dswa", "DSW-A", "3650"), derived("dswb", "DSW-B", "3650"), derived("asw", "ASW", "2960")],
    links: LINKS,
    start: "asw",
  },
];

import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, pc, type Draft } from "./kit";

const PLAN =
  "Plan. DS1 and DS2 (3650) are the collapsed core; AS1 (2960) is the rack switch. DS1 Gi1/0/1–2 to DS2 Gi1/0/1–2: Port-channel 1, LACP. AS1 Gi0/1–2 to DS1 Gi1/0/3–4: Port-channel 2, LACP. AS1 Fa0/23–24 to DS2 Gi1/0/3–4: Port-channel 3, PAgP. Every port-channel is a trunk. VLAN 10 APP 10.10.10.0/24 and VLAN 20 STORAGE 10.10.20.0/24: DS1 is .2 and DS2 is .3 in each, and the HSRP virtual gateway is .1 (group 10 for VLAN 10, group 20 for VLAN 20). DS1 should carry VLAN 10 (STP root and HSRP active) and DS2 VLAN 20. Servers on AS1: APP-SRV 10.10.10.11 on Fa0/1 and NAS 10.10.20.11 on Fa0/2.";

const LINKS: LabSpec["links"] = [
  ["ds1", "GigabitEthernet1/0/1", "ds2", "GigabitEthernet1/0/1"],
  ["ds1", "GigabitEthernet1/0/2", "ds2", "GigabitEthernet1/0/2"],
  ["as1", "GigabitEthernet0/1", "ds1", "GigabitEthernet1/0/3"],
  ["as1", "GigabitEthernet0/2", "ds1", "GigabitEthernet1/0/4"],
  ["as1", "FastEthernet0/23", "ds2", "GigabitEthernet1/0/3"],
  ["as1", "FastEthernet0/24", "ds2", "GigabitEthernet1/0/4"],
  ["app", "FastEthernet0", "as1", "FastEthernet0/1"],
  ["nas", "FastEthernet0", "as1", "FastEthernet0/2"],
];

const HOSTS = [pc("app", "APP-SRV", "10.10.10.11", "10.10.10.1"), pc("nas", "NAS", "10.10.20.11", "10.10.20.1")];
const ALL = ["ds1", "ds2", "as1"];
const CORE = ["ds1", "ds2"];

export const DATAHALL: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-datahall-build",
    title: "Mega build: the data hall's collapsed core",
    difficulty: "Hard",
    minutes: 75,
    summary: "Three EtherChannels (two LACP, one PAgP), Rapid PVST+ with the root split per VLAN and a per-VLAN port cost, HSRP matched to the STP roots, SVI routing, load-balancing by IP and guarded server ports.",
    scenario: `A hosting company is fitting out a new data hall: two core switches and a rack switch, every link doubled and bundled, and each VLAN carried by a different core so both do work. If either core fails, the servers' gateway must survive. All three switches are at factory defaults. ${PLAN}`,
    flagWord: "both_cores_busy",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name DS1, DS2 and AS1, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("ds1", "DS1"), c.hostname("ds2", "DS2"), c.hostname("as1", "AS1"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "VLANs and Rapid PVST+",
        detail: "Create VLAN 10 APP and VLAN 20 STORAGE on all three and switch all three to Rapid PVST+.",
        check: c.all(...ALL.flatMap((id) => [c.vlanNamed(id, 10, "APP"), c.vlanNamed(id, 20, "STORAGE"), c.rapidPvst(id)])),
      },
      {
        title: "Bundle the core link",
        detail: "Port-channel 1 between DS1 and DS2 with LACP (both sides active), as a trunk.",
        check: c.all(c.bundled("ds1", 1, 2, "LACP"), c.bundled("ds2", 1, 2, "LACP"), c.trunk("ds1", "Port-channel1")),
      },
      {
        title: "Bundle the rack uplinks",
        detail: "Port-channel 2 from AS1 to DS1 with LACP, and Port-channel 3 from AS1 to DS2 with PAgP (desirable on both ends). Both are trunks.",
        check: c.all(c.bundled("as1", 2, 2, "LACP"), c.bundled("ds1", 2, 2, "LACP"), c.bundled("as1", 3, 2, "PAgP"), c.bundled("ds2", 3, 2, "PAgP"), c.trunk("as1", "Port-channel2"), c.trunk("as1", "Port-channel3")),
      },
      {
        title: "Split the roots",
        detail: "DS1 is root primary for VLAN 10 and root secondary for VLAN 20; DS2 the other way round. Then look at show spanning-tree vlan 20 on AS1: VLAN 20 still leaves through Port-channel 2, because the gigabit path via DS1 (3 + 3) is cheaper than the FastEthernet Port-channel 3 (12). On AS1 set Port-channel 2's VLAN 20 cost to 20 so VLAN 20 takes Port-channel 3, while VLAN 10 keeps Port-channel 2.",
        check: c.all(c.stpRootIs("as1", 10, "ds1"), c.stpRootIs("as1", 20, "ds2"), c.stpVlanCostIs("as1", "Port-channel2", 20, 20), c.stpRole("as1", "Port-channel2", 10, "Root"), c.stpRole("as1", "Port-channel3", 20, "Root")),
      },
      {
        title: "Servers",
        detail: "AS1 Fa0/1 access VLAN 10 and Fa0/2 access VLAN 20, both with PortFast and BPDU Guard.",
        check: c.all(c.accessPort("as1", "FastEthernet0/1", 10), c.accessPort("as1", "FastEthernet0/2", 20), c.edgeGuarded("as1", "FastEthernet0/1"), c.edgeGuarded("as1", "FastEthernet0/2")),
      },
      {
        title: "Gateways that survive a core",
        detail: "Turn on IP routing on both cores and give them SVIs .2 and .3. HSRP group 10 (VLAN 10) and group 20 (VLAN 20) with virtual IP .1. DS1 is active for VLAN 10 and DS2 for VLAN 20 (priority 110 and preempt on the active one).",
        check: c.all(
          c.ipRouting("ds1"),
          c.ifaceIp("ds2", "Vlan20", "10.10.20.3", MASK24),
          c.hsrp("ds1", "Vlan10", 10, { ip: "10.10.10.1", priority: 110, preempt: true, state: "Active" }),
          c.hsrp("ds2", "Vlan20", 20, { ip: "10.10.20.1", priority: 110, preempt: true, state: "Active" }),
          c.reaches("app", "10.10.20.11")
        ),
      },
      {
        title: "Spread the load",
        detail: "On all three switches, balance EtherChannel traffic by source and destination IP.",
        check: c.all(...ALL.map((id) => c.loadBalance(id, "src-dst-ip"))),
      },
      {
        title: "Prove it and save",
        detail: "From APP-SRV ping the NAS and 10.10.20.1, from the NAS ping 10.10.10.1, then save all three switches.",
        check: c.all(c.reaches("app", "10.10.20.11"), c.reaches("app", "10.10.20.1"), c.reaches("nas", "10.10.10.1"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, blank("ds1", "DS1", "3650"), blank("ds2", "DS2", "3650"), blank("as1", "AS1", "2960")],
    links: LINKS,
    start: "ds1",
  },

  /* ============ Fix ============ */
  {
    id: "mega-datahall-fix",
    title: "Mega fix: one core does all the work",
    difficulty: "Hard",
    minutes: 45,
    summary: "The data hall with five faults: a core bundle that won't form, a PAgP bundle with two passive ends, a VLAN whose root moved, an HSRP active router on the wrong core and a NAS on the wrong VLAN.",
    scenario: `Monitoring shows DS2 almost idle and the NAS offline since last night's change window. The enable secret on every switch is ${SECRET}. Put the data hall back the way it was designed. ${PLAN}`,
    flagWord: "load_shared",
    tasks: [
      {
        title: "Look first",
        detail: "Run show etherchannel summary on all three switches, show spanning-tree root on AS1 and show standby brief on both cores.",
        check: c.all(...ALL.map((id) => c.ran(id, /^show etherchannel summary$/)), c.ran("as1", /^show spanning-tree root$/), ...CORE.map((id) => c.ran(id, /^show standby brief$/))),
      },
      {
        title: "The core bundle is down",
        detail: "Port-channel 1 is not bundling. Make both ends LACP active again.",
        check: c.all(c.bundled("ds1", 1, 2, "LACP"), c.bundled("ds2", 1, 2, "LACP")),
      },
      {
        title: "AS1 to DS2 isn't bundled",
        detail: "Port-channel 3 never forms. PAgP needs at least one end to ask.",
        check: c.all(c.bundled("as1", 3, 2, "PAgP"), c.bundled("ds2", 3, 2, "PAgP")),
      },
      {
        title: "VLAN 20's root moved",
        detail: "DS2 should be root for VLAN 20 again, and VLAN 20 should leave AS1 through Port-channel 3.",
        check: c.all(c.stpRootIs("as1", 20, "ds2"), c.stpRole("as1", "Port-channel3", 20, "Root")),
      },
      {
        title: "VLAN 10's gateway is on the wrong core",
        detail: "DS2 is HSRP active for VLAN 10 although DS1 is the root. Put DS1 back in charge.",
        check: c.all(c.hsrp("ds1", "Vlan10", 10, { priority: 110, state: "Active" }), c.hsrp("ds2", "Vlan10", 10, { state: "Standby" })),
      },
      {
        title: "The NAS is offline",
        detail: "The NAS can't reach its gateway. Fix its port.",
        check: c.all(c.accessPort("as1", "FastEthernet0/2", 20), c.reaches("nas", "10.10.20.1")),
      },
      {
        title: "Prove it and save",
        detail: "From APP-SRV ping the NAS and 10.10.20.1, from the NAS ping 10.10.10.1, then save all three switches.",
        check: c.all(c.reaches("app", "10.10.20.11"), c.reaches("app", "10.10.20.1"), c.reaches("nas", "10.10.10.1"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, derived("ds1", "DS1", "3650"), derived("ds2", "DS2", "3650"), derived("as1", "AS1", "2960")],
    links: LINKS,
    start: "as1",
  },
];

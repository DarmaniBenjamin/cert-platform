import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, dev, on, pc, type Practice } from "./kit";

/*
 * VLAN and trunk practice: two access switches joined by a trunk, four departments and IP
 * phones. Later labs add router-on-a-stick and a Layer 3 switch.
 */

type Dept = { vlan: number; name: string; a: string[]; b: string[] };
const DEPTS: Dept[] = [
  { vlan: 110, name: "DESIGN", a: ["fa0/1", "fa0/2"], b: ["fa0/2"] },
  { vlan: 120, name: "PRODUCTION", a: ["fa0/5"], b: ["fa0/4"] },
  { vlan: 130, name: "ACCOUNTS", a: ["fa0/3"], b: ["fa0/1", "fa0/3"] },
  { vlan: 140, name: "PEOPLE", a: ["fa0/4"], b: ["fa0/5"] },
];
const VOICE = 150;
const ALLOWED = [1, 110, 120, 130, 140, 150];
const full = (port: string) => port.replace(/^fa/, "FastEthernet");

const TABLE =
  "VLAN plan: 110 DESIGN (SWA Fa0/1–2, SWB Fa0/2), 120 PRODUCTION (SWA Fa0/5, SWB Fa0/4), 130 ACCOUNTS (SWA Fa0/3, SWB Fa0/1 and Fa0/3), 140 PEOPLE (SWA Fa0/4, SWB Fa0/5), and voice VLAN 150 VOICE on every one of those ports (each desk has an IP phone with the PC plugged into it). PCs use 192.168.<VLAN>.0/24: DESIGN-A .11 and DESIGN-B .12, and the same pattern for ACCT, PROD and PEOPLE.";

const vlanDevices = (a: string[] = [], b: string[] = []): LabDeviceSpec[] => [
  pc("design_a", "DESIGN-A", "192.168.110.11", "192.168.110.1"),
  pc("design_b", "DESIGN-B", "192.168.110.12", "192.168.110.1"),
  pc("prod_a", "PROD-A", "192.168.120.11", "192.168.120.1"),
  pc("prod_b", "PROD-B", "192.168.120.12", "192.168.120.1"),
  pc("acct_a", "ACCT-A", "192.168.130.11", "192.168.130.1"),
  pc("acct_b", "ACCT-B", "192.168.130.12", "192.168.130.1"),
  pc("people_a", "PEOPLE-A", "192.168.140.11", "192.168.140.1"),
  pc("people_b", "PEOPLE-B", "192.168.140.12", "192.168.140.1"),
  dev("swa", "SWA", "2960", ["interface gigabitethernet0/1", "switchport mode trunk", "exit", ...a]),
  dev("swb", "SWB", "2960", ["interface gigabitethernet0/1", "switchport mode trunk", "exit", ...b]),
];
const vlanLinks: Practice["links"] = [
  ["swa", "GigabitEthernet0/1", "swb", "GigabitEthernet0/1"],
  ["design_a", "FastEthernet0", "swa", "FastEthernet0/1"],
  ["acct_a", "FastEthernet0", "swa", "FastEthernet0/3"],
  ["people_a", "FastEthernet0", "swa", "FastEthernet0/4"],
  ["prod_a", "FastEthernet0", "swa", "FastEthernet0/5"],
  ["acct_b", "FastEthernet0", "swb", "FastEthernet0/1"],
  ["design_b", "FastEthernet0", "swb", "FastEthernet0/2"],
  ["prod_b", "FastEthernet0", "swb", "FastEthernet0/4"],
  ["people_b", "FastEthernet0", "swb", "FastEthernet0/5"],
];

/** The commands that build the VLAN plan on one switch. */
const vlansOn = (side: "a" | "b") => [
  ...DEPTS.flatMap((dept) => [`vlan ${dept.vlan}`, `name ${dept.name}`]),
  `vlan ${VOICE}`,
  "name VOICE",
  "exit",
  ...DEPTS.flatMap((dept) =>
    dept[side].flatMap((port) => [`interface ${port}`, "switchport mode access", `switchport access vlan ${dept.vlan}`, `switchport voice vlan ${VOICE}`])
  ),
  "exit",
];
const BUILT = { a: [...vlansOn("a"), "interface gigabitethernet0/1", `switchport trunk allowed vlan ${ALLOWED.join(",")}`, "exit"], b: [...vlansOn("b"), "interface gigabitethernet0/1", `switchport trunk allowed vlan ${ALLOWED.join(",")}`, "exit"] };

const pingAll = () => [...on("design_a", "ping 192.168.110.12"), ...on("prod_a", "ping 192.168.120.12"), ...on("acct_a", "ping 192.168.130.12"), ...on("people_a", "ping 192.168.140.12")];
const allReach = () => c.all(c.reaches("design_a", "192.168.110.12"), c.reaches("prod_a", "192.168.120.12"), c.reaches("acct_a", "192.168.130.12"), c.reaches("people_a", "192.168.140.12"));

/* Router-on-a-stick and Layer 3 switch topology. */
const ROUTED_PLAN =
  "Network. SW1 has STAFF PCs in VLAN 10 (STAFF-1 192.168.10.11 on Fa0/1) and GUESTS in VLAN 20 (GUEST-1 192.168.20.11 on Fa0/2); each VLAN's gateway is .1. SW1 Gi0/1 connects to the gateway device's Gi0/1.";
const routedPcs = (): LabDeviceSpec[] => [pc("staff1", "STAFF-1", "192.168.10.11", "192.168.10.1"), pc("guest1", "GUEST-1", "192.168.20.11", "192.168.20.1")];
const SW1_BASE = ["vlan 10", "name STAFF", "vlan 20", "name GUESTS", "exit", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10", "interface fastethernet0/2", "switchport mode access", "switchport access vlan 20", "exit"];
const routedLinks = (gw: string, gwPort = "GigabitEthernet0/1"): Practice["links"] => [
  [gw, gwPort, "sw1", "GigabitEthernet0/1"],
  ["staff1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["guest1", "FastEthernet0", "sw1", "FastEthernet0/2"],
];

export const VLAN_PRACTICE: Practice[] = [
  /* ---------- 1. Data and voice VLANs ---------- */
  {
    id: "p-vlan-voice",
    topic: "Switching",
    student: ["swa", "swb"],
    devices: vlanDevices(),
    links: vlanLinks,
    start: "swa",
    build: {
      title: "VLAN practice: data and voice VLANs on two switches",
      difficulty: "Medium",
      minutes: 25,
      summary: "Create and name four data VLANs and a voice VLAN on two switches, assign the ports from a plan, and trim the trunk to only the VLANs in use.",
      scenario: `The company is adding VLANs and IP phones to SWA and SWB. A trunk already joins their Gi0/1 ports, but it carries every VLAN. ${TABLE}`,
      flagWord: "data_voice",
      tasks: [
        {
          title: "Create and name the VLANs",
          detail: "On both switches: VLAN 110 DESIGN, 120 PRODUCTION, 130 ACCOUNTS, 140 PEOPLE and 150 VOICE.",
          check: c.all(...["swa", "swb"].flatMap((id) => [...DEPTS.map((dept) => c.vlanNamed(id, dept.vlan, dept.name)), c.vlanNamed(id, VOICE, "VOICE")])),
          do: [...on("swa", ...vlansOn("a").slice(0, 11)), ...on("swb", ...vlansOn("b").slice(0, 11))],
        },
        {
          title: "SWA's ports",
          detail: "Access ports in their data VLAN, each with voice VLAN 150 (switchport voice vlan 150) so the phone tags its traffic into VLAN 150 while the PC's stays untagged.",
          check: c.all(...DEPTS.flatMap((dept) => dept.a.flatMap((port) => [c.accessPort("swa", full(port), dept.vlan), c.voiceVlan("swa", full(port), VOICE)]))),
          do: on("swa", ...vlansOn("a").slice(11)),
        },
        {
          title: "SWB's ports",
          detail: "The same on SWB, from the plan.",
          check: c.all(...DEPTS.flatMap((dept) => dept.b.flatMap((port) => [c.accessPort("swb", full(port), dept.vlan), c.voiceVlan("swb", full(port), VOICE)]))),
          do: on("swb", ...vlansOn("b").slice(11)),
        },
        {
          title: "Only the VLANs in use on the trunk",
          detail: `On both ends of the trunk (Gi0/1): switchport trunk allowed vlan ${ALLOWED.join(",")}. VLAN 1 is the native VLAN, so it stays.`,
          check: c.all(c.allowedExactly("swa", "GigabitEthernet0/1", ALLOWED), c.allowedExactly("swb", "GigabitEthernet0/1", ALLOWED)),
          do: [...on("swa", "interface g0/1", `switchport trunk allowed vlan ${ALLOWED.join(",")}`), ...on("swb", "interface g0/1", `switchport trunk allowed vlan ${ALLOWED.join(",")}`)],
        },
        {
          title: "Verify",
          detail: "show vlan brief and show interfaces trunk on SWA. Then each A PC pings its B partner: DESIGN-A to 192.168.110.12, PROD-A to .120.12, ACCT-A to .130.12, PEOPLE-A to .140.12.",
          check: c.all(c.ran("swa", /^show vlan brief/), c.ran("swa", /^show interfaces trunk/), allReach()),
          do: [...on("swa", "show vlan brief", "show interfaces trunk"), ...pingAll()],
        },
      ],
    },
    fix: {
      title: "VLAN troubleshooting: half the departments are cut off",
      difficulty: "Medium",
      minutes: 20,
      summary: "A VLAN missing on one switch, a trunk that doesn't allow a VLAN, a wrong access VLAN and a missing voice VLAN.",
      scenario: `PROD-A can't reach PROD-B, PEOPLE-A can't reach PEOPLE-B, ACCT-A is cut off, and the phone on SWB Fa0/1 can't get a dial tone. ${TABLE}`,
      flagWord: "data_voice_fixed",
      faults: [
        { device: "swb", find: "vlan 120", with: [] },
        { device: "swb", find: "name PRODUCTION", with: [] },
        { device: "swa", find: `switchport trunk allowed vlan ${ALLOWED.join(",")}`, with: ["switchport trunk allowed vlan 1,110,120,130,150"] },
        { device: "swa", after: "interface fa0/3", find: "switchport access vlan 130", with: ["switchport access vlan 13"] },
        { device: "swb", after: "interface fa0/1", find: `switchport voice vlan ${VOICE}`, with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show vlan brief and show interfaces trunk on both switches.",
          check: c.all(c.ran("swa", /^show vlan brief/), c.ran("swb", /^show vlan brief/), c.ran("swa", /^show interfaces trunk/)),
          do: [...on("swa", "show vlan brief", "show interfaces trunk"), ...on("swb", "show vlan brief", "show interfaces trunk")],
        },
        {
          title: "PRODUCTION on SWB",
          detail: "SWB Fa0/4 is assigned to a VLAN the switch doesn't have, so the port is inactive. Create it (with its name).",
          check: c.all(c.vlanNamed("swb", 120, "PRODUCTION"), c.reaches("prod_a", "192.168.120.12")),
          do: on("swb", "vlan 120", "name PRODUCTION"),
        },
        {
          title: "PEOPLE across the trunk",
          detail: "One end of the trunk doesn't allow VLAN 140.",
          check: c.all(c.allowedExactly("swa", "GigabitEthernet0/1", ALLOWED), c.reaches("people_a", "192.168.140.12")),
          do: on("swa", "interface g0/1", "switchport trunk allowed vlan add 140"),
        },
        {
          title: "ACCT-A",
          detail: "SWA Fa0/3 is in the wrong VLAN.",
          check: c.all(c.accessPort("swa", "FastEthernet0/3", 130), c.reaches("acct_a", "192.168.130.12")),
          do: on("swa", "interface fa0/3", "switchport access vlan 130"),
        },
        {
          title: "The silent phone",
          detail: "SWB Fa0/1 has no voice VLAN.",
          check: c.voiceVlan("swb", "FastEthernet0/1", VOICE),
          do: on("swb", "interface fa0/1", `switchport voice vlan ${VOICE}`),
        },
        {
          title: "Verify",
          detail: "Each A PC pings its B partner.",
          check: allReach(),
          do: pingAll(),
        },
      ],
    },
  },

  /* ---------- 2. Trunk hardening ---------- */
  {
    id: "p-vlan-trunk",
    topic: "Switching",
    student: ["swa", "swb"],
    devices: vlanDevices([...BUILT.a, "interface gigabitethernet0/1", "switchport mode dynamic desirable", "exit"], [...BUILT.b, "interface gigabitethernet0/1", "switchport mode dynamic auto", "exit"]),
    links: vlanLinks,
    start: "swa",
    build: {
      title: "VLAN practice: a trunk that can't be talked into anything",
      difficulty: "Medium",
      minutes: 20,
      summary: "Replace a DTP-negotiated trunk with a static one, turn DTP off, and move the native VLAN to an unused VLAN on both ends.",
      scenario: `The SWA–SWB trunk only exists because DTP negotiated it (desirable on SWA, auto on SWB), and it uses VLAN 1 as the native VLAN. The security team wants a static trunk with DTP off and native VLAN 999 (named NATIVE, carrying no users) on both ends, with the same allowed VLANs plus 999. ${TABLE}`,
      flagWord: "trunk_static",
      tasks: [
        {
          title: "See how it formed",
          detail: "show interfaces gi0/1 switchport on SWA and SWB: Administrative Mode dynamic desirable / dynamic auto, Negotiation of Trunking On.",
          check: c.all(c.ran("swa", /^show interfaces .*switchport/), c.ran("swb", /^show interfaces .*switchport/)),
          do: [...on("swa", "show interfaces gi0/1 switchport"), ...on("swb", "show interfaces gi0/1 switchport")],
        },
        {
          title: "A native VLAN nobody uses",
          detail: "On both switches: vlan 999, name NATIVE.",
          check: c.all(c.vlanNamed("swa", 999, "NATIVE"), c.vlanNamed("swb", 999, "NATIVE")),
          do: [...on("swa", "vlan 999", "name NATIVE"), ...on("swb", "vlan 999", "name NATIVE")],
        },
        {
          title: "Static trunk, no DTP",
          detail: "On both Gi0/1 ports: switchport mode trunk and switchport nonegotiate.",
          check: c.all(c.staticTrunk("swa", "GigabitEthernet0/1"), c.staticTrunk("swb", "GigabitEthernet0/1")),
          do: [...on("swa", "interface g0/1", "switchport mode trunk", "switchport nonegotiate"), ...on("swb", "interface g0/1", "switchport mode trunk", "switchport nonegotiate")],
        },
        {
          title: "Move the native VLAN",
          detail: "On both ends: switchport trunk native vlan 999, and swap VLAN 1 for 999 in the allowed list (switchport trunk allowed vlan 110,120,130,140,150,999). Both ends must agree or CDP reports a native VLAN mismatch.",
          check: c.all(c.nativeVlan("swa", "GigabitEthernet0/1", 999), c.nativeVlan("swb", "GigabitEthernet0/1", 999), c.allowedExactly("swa", "GigabitEthernet0/1", [110, 120, 130, 140, 150, 999]), c.allowedExactly("swb", "GigabitEthernet0/1", [110, 120, 130, 140, 150, 999])),
          do: [
            ...on("swa", "interface g0/1", "switchport trunk native vlan 999", "switchport trunk allowed vlan 110,120,130,140,150,999"),
            ...on("swb", "interface g0/1", "switchport trunk native vlan 999", "switchport trunk allowed vlan 110,120,130,140,150,999"),
          ],
        },
        {
          title: "Verify",
          detail: "show interfaces trunk on SWA (Mode on, Native vlan 999). Each A PC pings its B partner.",
          check: c.all(c.ran("swa", /^show interfaces trunk/), allReach()),
          do: [...on("swa", "show interfaces trunk"), ...pingAll()],
        },
      ],
    },
    fix: {
      title: "VLAN troubleshooting: the trunk that never came up",
      difficulty: "Medium",
      minutes: 15,
      summary: "A switch left in dynamic auto facing a port with DTP turned off, and a native VLAN mismatch.",
      scenario: `SWA–SWB should be a static trunk with DTP off and native VLAN 999 at both ends. Nothing crosses between the switches at all. ${TABLE}`,
      flagWord: "trunk_static_fixed",
      faults: [
        { device: "swb", after: "interface g0/1", find: "switchport mode trunk", with: ["switchport mode dynamic auto"] },
        { device: "swb", after: "interface g0/1", find: "switchport nonegotiate", with: [] },
        { device: "swb", find: "switchport trunk native vlan 999", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show interfaces trunk and show interfaces gi0/1 switchport on both switches.",
          check: c.all(c.ran("swa", /^show interfaces trunk/), c.ran("swb", /^show interfaces .*switchport/)),
          do: [...on("swa", "show interfaces trunk", "show interfaces gi0/1 switchport"), ...on("swb", "show interfaces trunk", "show interfaces gi0/1 switchport")],
        },
        {
          title: "No trunk",
          detail: "SWB waits for DTP (dynamic auto), but SWA has DTP turned off, so nobody asks. Make SWB a static trunk with DTP off too.",
          check: c.all(c.staticTrunk("swb", "GigabitEthernet0/1"), c.trunk("swa", "GigabitEthernet0/1")),
          do: on("swb", "interface g0/1", "switchport mode trunk", "switchport nonegotiate"),
        },
        {
          title: "Native VLAN mismatch",
          detail: "Now the trunk is up, compare the native VLAN at each end.",
          check: c.nativeVlan("swb", "GigabitEthernet0/1", 999),
          do: on("swb", "interface g0/1", "switchport trunk native vlan 999"),
        },
        {
          title: "Verify",
          detail: "Each A PC pings its B partner.",
          check: allReach(),
          do: pingAll(),
        },
      ],
    },
  },

  /* ---------- 3. Router-on-a-stick ---------- */
  {
    id: "p-vlan-roas",
    topic: "Routing",
    student: ["r1", "sw1"],
    devices: [...routedPcs(), dev("r1", "R1", "2911"), dev("sw1", "SW1", "2960", SW1_BASE)],
    links: routedLinks("r1"),
    start: "r1",
    build: {
      title: "VLAN practice: router-on-a-stick",
      difficulty: "Easy",
      minutes: 15,
      summary: "Route between two VLANs on one router interface: a trunk from the switch and one 802.1Q subinterface per VLAN.",
      scenario: `STAFF and GUESTS have their own VLANs on SW1 but no way to talk to each other. R1 will route between them over a single link. ${ROUTED_PLAN}`,
      flagWord: "roas",
      tasks: [
        {
          title: "Trunk toward the router",
          detail: "SW1 Gi0/1: switchport mode trunk.",
          check: c.trunk("sw1", "GigabitEthernet0/1"),
          do: on("sw1", "interface g0/1", "switchport mode trunk"),
        },
        {
          title: "Bring up the physical interface",
          detail: "R1 Gi0/1: no shutdown (with no IP address; the subinterfaces get those).",
          check: c.ifaceEnabled("r1", "GigabitEthernet0/1"),
          do: on("r1", "interface g0/1", "no shutdown"),
        },
        {
          title: "One subinterface per VLAN",
          detail: "interface g0/1.10: encapsulation dot1q 10, ip address 192.168.10.1 255.255.255.0. interface g0/1.20: encapsulation dot1q 20, ip address 192.168.20.1 255.255.255.0. The encapsulation must come first.",
          check: c.all(c.dot1q("r1", "GigabitEthernet0/1.10", 10), c.dot1q("r1", "GigabitEthernet0/1.20", 20), c.ifaceIp("r1", "GigabitEthernet0/1.20", "192.168.20.1", MASK24)),
          do: on("r1", "interface g0/1.10", "encapsulation dot1q 10", "ip address 192.168.10.1 255.255.255.0", "interface g0/1.20", "encapsulation dot1q 20", "ip address 192.168.20.1 255.255.255.0"),
        },
        {
          title: "Verify",
          detail: "show ip interface brief on R1, then STAFF-1 pings GUEST-1 (192.168.20.11).",
          check: c.all(c.ran("r1", /^show ip interface brief/), c.reaches("staff1", "192.168.20.11")),
          do: [...on("r1", "show ip interface brief"), ...on("staff1", "ping 192.168.20.11")],
        },
      ],
    },
    fix: {
      title: "VLAN troubleshooting: the stick is broken",
      difficulty: "Easy",
      minutes: 15,
      summary: "Router-on-a-stick with the switch port in access mode and a subinterface tagged with the wrong VLAN.",
      scenario: `R1 should route between VLAN 10 and VLAN 20 using subinterfaces on Gi0/1, over a trunk from SW1. Neither VLAN can reach its gateway. ${ROUTED_PLAN}`,
      flagWord: "roas_fixed",
      faults: [
        { device: "sw1", find: "switchport mode trunk", with: ["switchport mode access"] },
        { device: "r1", find: "encapsulation dot1q 20", with: ["encapsulation dot1q 21"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show interfaces trunk on SW1, and show running-config | section interface on R1.",
          check: c.all(c.ran("sw1", /^show interfaces trunk/), c.ran("r1", /^show (vlans|running-config)/)),
          do: [...on("sw1", "show interfaces trunk"), ...on("r1", "show running-config | section interface")],
        },
        {
          title: "The switch side",
          detail: "SW1 Gi0/1 must carry both VLANs.",
          check: c.all(c.trunk("sw1", "GigabitEthernet0/1"), c.reaches("staff1", "192.168.10.1")),
          do: on("sw1", "interface g0/1", "switchport mode trunk"),
        },
        {
          title: "GUESTS' gateway",
          detail: "Gi0/1.20 expects the wrong tag.",
          check: c.all(c.dot1q("r1", "GigabitEthernet0/1.20", 20), c.reaches("guest1", "192.168.20.1")),
          do: on("r1", "interface g0/1.20", "encapsulation dot1q 20"),
        },
        {
          title: "Verify",
          detail: "STAFF-1 pings GUEST-1.",
          check: c.reaches("staff1", "192.168.20.11"),
          do: on("staff1", "ping 192.168.20.11"),
        },
      ],
    },
  },

  /* ---------- 4. Layer 3 switch ---------- */
  {
    id: "p-vlan-svi",
    topic: "Routing",
    student: ["dsw"],
    devices: [...routedPcs(), dev("dsw", "DSW", "3560"), dev("sw1", "SW1", "2960", [...SW1_BASE, "interface gigabitethernet0/1", "switchport mode trunk", "exit"])],
    links: routedLinks("dsw"),
    start: "dsw",
    build: {
      title: "VLAN practice: route on a Layer 3 switch",
      difficulty: "Medium",
      minutes: 15,
      summary: "Replace the router with a 3560: VLANs, an 802.1Q trunk, an SVI per VLAN and ip routing.",
      scenario: `A Catalyst 3560 (DSW) replaces the router: it will be the gateway for both VLANs using SVIs. SW1's Gi0/1 is already a trunk. ${ROUTED_PLAN}`,
      flagWord: "svi_routing",
      tasks: [
        {
          title: "VLANs and trunk",
          detail: "On DSW: VLAN 10 STAFF and VLAN 20 GUESTS. Gi0/1: switchport trunk encapsulation dot1q, then switchport mode trunk (a 3560 needs the encapsulation set before it can be a static trunk).",
          check: c.all(c.vlanNamed("dsw", 10, "STAFF"), c.vlanNamed("dsw", 20, "GUESTS"), c.trunk("dsw", "GigabitEthernet0/1")),
          do: on("dsw", "vlan 10", "name STAFF", "vlan 20", "name GUESTS", "exit", "interface g0/1", "switchport trunk encapsulation dot1q", "switchport mode trunk"),
        },
        {
          title: "SVIs",
          detail: "interface vlan 10 with 192.168.10.1/24 and interface vlan 20 with 192.168.20.1/24, both no shutdown. An SVI is up only while its VLAN exists and has an active port.",
          check: c.all(c.ifaceIp("dsw", "Vlan10", "192.168.10.1", MASK24), c.ifaceIp("dsw", "Vlan20", "192.168.20.1", MASK24), c.reaches("staff1", "192.168.10.1")),
          do: on("dsw", "interface vlan 10", "ip address 192.168.10.1 255.255.255.0", "no shutdown", "interface vlan 20", "ip address 192.168.20.1 255.255.255.0", "no shutdown"),
        },
        {
          title: "Turn routing on",
          detail: "ip routing. Without it the 3560 is still only a switch with management addresses.",
          check: c.all(c.ipRouting("dsw"), c.reaches("staff1", "192.168.20.11")),
          do: on("dsw", "ip routing"),
        },
        {
          title: "Verify",
          detail: "show ip route on DSW (two connected networks), then STAFF-1 pings GUEST-1.",
          check: c.all(c.ran("dsw", /^show ip route/), c.reaches("staff1", "192.168.20.11")),
          do: [...on("dsw", "show ip route"), ...on("staff1", "ping 192.168.20.11")],
        },
      ],
    },
    fix: {
      title: "VLAN troubleshooting: the switch that won't route",
      difficulty: "Medium",
      minutes: 15,
      summary: "A Layer 3 switch with routing off, a shut SVI and a VLAN that was never created.",
      scenario: `DSW should route between VLANs 10 and 20 with SVIs. GUEST-1 can't even reach its gateway, and STAFF-1 can reach its gateway but nothing beyond. ${ROUTED_PLAN}`,
      flagWord: "svi_fixed",
      faults: [
        { device: "dsw", find: "ip routing", with: [] },
        { device: "dsw", find: "vlan 20", with: [] },
        { device: "dsw", find: "name GUESTS", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip interface brief, show vlan brief and show ip route on DSW.",
          check: c.all(c.ran("dsw", /^show ip interface brief/), c.ran("dsw", /^show vlan brief/)),
          do: on("dsw", "show ip interface brief", "show vlan brief", "show ip route"),
        },
        {
          title: "Vlan20 is down",
          detail: "The SVI has no VLAN behind it.",
          check: c.all(c.vlanNamed("dsw", 20, "GUESTS"), c.reaches("guest1", "192.168.20.1")),
          do: on("dsw", "vlan 20", "name GUESTS"),
        },
        {
          title: "No routing between them",
          detail: "show ip route says routing isn't enabled.",
          check: c.ipRouting("dsw"),
          do: on("dsw", "ip routing"),
        },
        {
          title: "Verify",
          detail: "STAFF-1 pings GUEST-1.",
          check: c.reaches("staff1", "192.168.20.11"),
          do: on("staff1", "ping 192.168.20.11"),
        },
      ],
    },
  },
];

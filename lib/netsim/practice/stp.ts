import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { dev, on, pc, type Practice } from "./kit";

/*
 * Spanning tree practice on a triangle of 2960 switches (plus a second, slower link between
 * SW1 and SW2). All links are trunks carrying VLANs 10 SALES and 20 ENG.
 *
 *          SW1 ══(Gi0/1 + Fa0/23)══ SW2
 *            \Gi0/2            Gi0/2/
 *             \Gi0/1          Gi0/2/
 *                    SW3
 */

const VLANS = ["vlan 10", "name SALES", "vlan 20", "name ENG", "exit"];
const TRUNKS = (...ports: string[]) => ports.flatMap((port) => [`interface ${port}`, "switchport mode trunk"]);
const access = (port: string, vlan: number) => [`interface ${port}`, "switchport mode access", `switchport access vlan ${vlan}`];

const SW1 = [...VLANS, ...TRUNKS("gigabitethernet0/1", "gigabitethernet0/2", "fastethernet0/23"), ...access("fastethernet0/1", 20), "exit"];
const SW2 = [...VLANS, ...TRUNKS("gigabitethernet0/1", "gigabitethernet0/2", "fastethernet0/23"), ...access("fastethernet0/1", 10), "exit"];
/** SW3 is the old switch someone once made root. */
const SW3 = [...VLANS, ...TRUNKS("gigabitethernet0/1", "gigabitethernet0/2"), ...access("fastethernet0/1", 10), ...access("fastethernet0/2", 20), ...access("fastethernet0/24", 10), "exit", "spanning-tree vlan 1,10,20 priority 28672"];
/** The finished root design: SW1 root for every VLAN, SW2 secondary, SW3 back to default. */
const ROOTS = { sw1: ["spanning-tree vlan 1,10,20 root primary"], sw2: ["spanning-tree vlan 1,10,20 root secondary"], sw3: ["no spanning-tree vlan 1,10,20 priority"] };

const PLAN =
  "Network. Three 2960 switches in a triangle: SW1 Gi0/1–SW2 Gi0/1, SW1 Gi0/2–SW3 Gi0/1, SW2 Gi0/2–SW3 Gi0/2, plus a slower second link SW1 Fa0/23–SW2 Fa0/23. Every inter-switch link is a trunk. VLAN 10 SALES: PC1 (192.168.10.11) on SW3 Fa0/1 and PC3 (192.168.10.13) on SW2 Fa0/1. VLAN 20 ENG: PC2 (192.168.20.12) on SW3 Fa0/2 and PC4 (192.168.20.14) on SW1 Fa0/1. SW1 is the core switch.";

const devices = (sw: { sw1?: string[]; sw2?: string[]; sw3?: string[] } = {}, extra: LabDeviceSpec[] = []): LabDeviceSpec[] => [
  pc("pc1", "PC1", "192.168.10.11", "192.168.10.1"),
  pc("pc2", "PC2", "192.168.20.12", "192.168.20.1"),
  pc("pc3", "PC3", "192.168.10.13", "192.168.10.1"),
  pc("pc4", "PC4", "192.168.20.14", "192.168.20.1"),
  dev("sw1", "SW1", "2960", [...SW1, ...(sw.sw1 ?? [])]),
  dev("sw2", "SW2", "2960", [...SW2, ...(sw.sw2 ?? [])]),
  dev("sw3", "SW3", "2960", [...SW3, ...(sw.sw3 ?? [])]),
  ...extra,
];

const links: Practice["links"] = [
  ["sw1", "GigabitEthernet0/1", "sw2", "GigabitEthernet0/1"],
  ["sw1", "FastEthernet0/23", "sw2", "FastEthernet0/23"],
  ["sw1", "GigabitEthernet0/2", "sw3", "GigabitEthernet0/1"],
  ["sw2", "GigabitEthernet0/2", "sw3", "GigabitEthernet0/2"],
  ["pc1", "FastEthernet0", "sw3", "FastEthernet0/1"],
  ["pc2", "FastEthernet0", "sw3", "FastEthernet0/2"],
  ["pc3", "FastEthernet0", "sw2", "FastEthernet0/1"],
  ["pc4", "FastEthernet0", "sw1", "FastEthernet0/1"],
];

/** A switch someone brought from home, plugged into SW3 Fa0/24. */
const rogue = (lines: string[]): LabDeviceSpec => dev("rogue", "HOME-SW", "2960", lines);
const rogueLink: Practice["links"][number] = ["rogue", "FastEthernet0/1", "sw3", "FastEthernet0/24"];

const base = { student: ["sw1", "sw2", "sw3"], links, start: "sw1" };
const G1 = "GigabitEthernet0/1";
const G2 = "GigabitEthernet0/2";
const F23 = "FastEthernet0/23";
const F24 = "FastEthernet0/24";
const pings = () => [...on("pc1", "ping 192.168.10.13"), ...on("pc2", "ping 192.168.20.14")];
const pinged = () => c.all(c.reaches("pc1", "192.168.10.13"), c.reaches("pc2", "192.168.20.14"));

export const STP_PRACTICE: Practice[] = [
  /* ---------- 1. Root bridge ---------- */
  {
    ...base,
    id: "p-stp-root",
    topic: "Switching",
    devices: devices(),
    build: {
      title: "Spanning tree practice: put the root where it belongs",
      difficulty: "Easy",
      minutes: 15,
      summary: "Find the current root bridge, move it to the core switch with root primary, add a secondary, and clean up a leftover priority.",
      scenario: `Years ago someone lowered SW3's priority, so this small access switch is the root for every VLAN and all traffic bends through it. Make SW1 the root bridge for VLANs 1, 10 and 20, with SW2 as the backup root. ${PLAN}`,
      flagWord: "stp_root",
      tasks: [
        {
          title: "Who is root?",
          detail: "Run show spanning-tree root on SW1 and show spanning-tree vlan 10 on SW3 (This bridge is the root).",
          check: c.all(c.ran("sw1", /^show spanning-tree root/), c.ran("sw3", /^show spanning-tree vlan 10/)),
          do: [...on("sw1", "show spanning-tree root"), ...on("sw3", "show spanning-tree vlan 10")],
        },
        {
          title: "Make SW1 the root",
          detail: "On SW1: spanning-tree vlan 1,10,20 root primary. It sets a priority low enough to win (24576, or lower if needed).",
          check: c.all(c.stpRootIs("sw3", 10, "sw1"), c.stpRootIs("sw3", 20, "sw1"), c.stpRootIs("sw2", 1, "sw1")),
          do: on("sw1", ...ROOTS.sw1),
        },
        {
          title: "A backup root",
          detail: "On SW2: spanning-tree vlan 1,10,20 root secondary (28672), so SW2 takes over if SW1 fails, not SW3.",
          check: c.all(c.stpPriorityIs("sw2", 10, 28672), c.stpPriorityIs("sw2", 20, 28672)),
          do: on("sw2", ...ROOTS.sw2),
        },
        {
          title: "Clean up SW3",
          detail: "SW3 still has priority 28672, which ties with SW2. Remove it: no spanning-tree vlan 1,10,20 priority.",
          check: c.all(c.stpPriorityIs("sw3", 10, 32768), c.stpPriorityIs("sw3", 20, 32768)),
          do: on("sw3", ...ROOTS.sw3),
        },
        {
          title: "Verify",
          detail: "show spanning-tree vlan 10 on SW3: the root port is Gi0/1 (straight to SW1). PC1 pings PC3 and PC2 pings PC4.",
          check: c.all(c.stpRole("sw3", G1, 10, "Root"), c.ran("sw3", /^show spanning-tree/), pinged()),
          do: [...on("sw3", "show spanning-tree vlan 10"), ...pings()],
        },
      ],
    },
    fix: {
      title: "Spanning tree troubleshooting: the root keeps moving",
      difficulty: "Easy",
      minutes: 15,
      summary: "A root primary that only covers one VLAN and a forgotten low priority on an access switch.",
      scenario: `SW1 should be root for VLANs 1, 10 and 20, SW2 the backup, and SW3 at the default priority. Users in ENG (VLAN 20) see their traffic bend through SW3, and SALES traffic does too. ${PLAN}`,
      flagWord: "stp_root_fixed",
      faults: [
        { device: "sw1", find: "spanning-tree vlan 1,10,20 root primary", with: ["spanning-tree vlan 1 root primary"] },
        { device: "sw3", add: ["spanning-tree vlan 10 priority 4096"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show spanning-tree root on all three switches.",
          check: c.all(...["sw1", "sw2", "sw3"].map((id) => c.ran(id, /^show spanning-tree root/))),
          do: ["sw1", "sw2", "sw3"].flatMap((id) => on(id, "show spanning-tree root")),
        },
        {
          title: "VLAN 10's root is SW3",
          detail: "Someone set a very low priority on SW3 for VLAN 10. Put it back to the default.",
          check: c.all(c.stpPriorityIs("sw3", 10, 32768), c.not(c.stpRootIs("sw1", 10, "sw3"))),
          do: on("sw3", "no spanning-tree vlan 10 priority"),
        },
        {
          title: "SW1 isn't root for 10 and 20",
          detail: "root primary on SW1 only covers VLAN 1.",
          check: c.all(c.stpRootIs("sw3", 10, "sw1"), c.stpRootIs("sw3", 20, "sw1")),
          do: on("sw1", "spanning-tree vlan 1,10,20 root primary"),
        },
        {
          title: "Verify",
          detail: "SW3's root port for VLANs 10 and 20 is Gi0/1. PC1 pings PC3 and PC2 pings PC4.",
          check: c.all(c.stpRole("sw3", G1, 10, "Root"), c.stpRole("sw3", G1, 20, "Root"), pinged()),
          do: [...on("sw3", "show spanning-tree vlan 20"), ...pings()],
        },
      ],
    },
  },

  /* ---------- 2. One root per VLAN ---------- */
  {
    ...base,
    id: "p-stp-split",
    topic: "Switching",
    devices: devices(),
    build: {
      title: "Spanning tree practice: one root per VLAN",
      difficulty: "Medium",
      minutes: 20,
      summary: "Share the load: SW1 is root for SALES and SW2 for ENG, each the other's backup, so SW3 uses a different uplink per VLAN.",
      scenario: `With one root for everything, SW3's link to SW2 sits blocked and idle. Make SW1 the root for VLAN 10 (backup SW2) and SW2 the root for VLAN 20 (backup SW1), and remove SW3's old priority, so both of SW3's uplinks carry traffic. ${PLAN}`,
      flagWord: "stp_split",
      tasks: [
        {
          title: "SW1 for SALES",
          detail: "On SW1: spanning-tree vlan 10 root primary and spanning-tree vlan 20 root secondary.",
          check: c.all(c.stpPriorityIs("sw1", 10, 24576), c.stpPriorityIs("sw1", 20, 28672)),
          do: on("sw1", "spanning-tree vlan 10 root primary", "spanning-tree vlan 20 root secondary"),
        },
        {
          title: "SW2 for ENG",
          detail: "On SW2: spanning-tree vlan 20 root primary and spanning-tree vlan 10 root secondary.",
          check: c.all(c.stpPriorityIs("sw2", 20, 24576), c.stpPriorityIs("sw2", 10, 28672)),
          do: on("sw2", "spanning-tree vlan 20 root primary", "spanning-tree vlan 10 root secondary"),
        },
        {
          title: "Clean up SW3",
          detail: "no spanning-tree vlan 1,10,20 priority on SW3.",
          check: c.all(c.stpRootIs("sw3", 10, "sw1"), c.stpRootIs("sw3", 20, "sw2"), c.stpPriorityIs("sw3", 10, 32768)),
          do: on("sw3", ...ROOTS.sw3),
        },
        {
          title: "Verify",
          detail: "On SW3, show spanning-tree vlan 10 (root port Gi0/1, toward SW1) and show spanning-tree vlan 20 (root port Gi0/2, toward SW2). PC1 pings PC3 and PC2 pings PC4.",
          check: c.all(c.stpRole("sw3", G1, 10, "Root"), c.stpRole("sw3", G2, 20, "Root"), pinged()),
          do: [...on("sw3", "show spanning-tree vlan 10", "show spanning-tree vlan 20"), ...pings()],
        },
      ],
    },
    fix: {
      title: "Spanning tree troubleshooting: both VLANs on one uplink",
      difficulty: "Medium",
      minutes: 15,
      summary: "Per-VLAN roots that both ended up on one switch.",
      scenario: `SW1 should be root for VLAN 10 and SW2 for VLAN 20, each the other's backup, so SW3 uses Gi0/1 for SALES and Gi0/2 for ENG. Monitoring shows SW3 Gi0/2 idle. ${PLAN}`,
      flagWord: "stp_split_fixed",
      faults: [
        { device: "sw1", find: "spanning-tree vlan 20 root secondary", with: ["spanning-tree vlan 20 root primary"] },
        { device: "sw2", find: "spanning-tree vlan 20 root primary", with: ["spanning-tree vlan 20 root secondary"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show spanning-tree root on SW1 and SW2, and show spanning-tree vlan 20 on SW3.",
          check: c.all(c.ran("sw1", /^show spanning-tree root/), c.ran("sw3", /^show spanning-tree vlan 20/)),
          do: [...on("sw1", "show spanning-tree root"), ...on("sw2", "show spanning-tree root"), ...on("sw3", "show spanning-tree vlan 20")],
        },
        {
          title: "Swap VLAN 20's roles",
          detail: "SW2 should be primary for VLAN 20 and SW1 secondary.",
          check: c.all(c.stpPriorityIs("sw2", 20, 24576), c.stpPriorityIs("sw1", 20, 28672), c.stpRootIs("sw3", 20, "sw2")),
          do: [...on("sw1", "spanning-tree vlan 20 root secondary"), ...on("sw2", "spanning-tree vlan 20 root primary")],
        },
        {
          title: "Verify",
          detail: "SW3: VLAN 10 root port Gi0/1, VLAN 20 root port Gi0/2. PC2 pings PC4.",
          check: c.all(c.stpRole("sw3", G1, 10, "Root"), c.stpRole("sw3", G2, 20, "Root"), pinged()),
          do: [...on("sw3", "show spanning-tree vlan 10", "show spanning-tree vlan 20"), ...pings()],
        },
      ],
    },
  },

  /* ---------- 3. Cost and port priority ---------- */
  {
    ...base,
    id: "p-stp-tuning",
    topic: "Switching",
    devices: devices(ROOTS),
    build: {
      title: "Spanning tree practice: steer traffic with cost and port priority",
      difficulty: "Hard",
      minutes: 25,
      summary: "Move a root port with a per-VLAN cost, and use the neighbor's port priority to break a tie between two parallel links.",
      scenario: `SW1 is root for everything. Two changes: SW3's Gi0/1 is about to carry the SALES backup traffic, so SALES (VLAN 10) on SW3 should use the path through SW2 instead. And SW2 has two links to SW1: ENG (VLAN 20) should use the slower Fa0/23 link, leaving Gi0/1 to SALES. ${PLAN}`,
      flagWord: "stp_tuning",
      tasks: [
        {
          title: "SW3: SALES via SW2",
          detail: "On SW3 Gi0/1: spanning-tree vlan 10 cost 100. SW3's cost to the root through Gi0/1 is now 100, while through SW2 it's 4 + 4 = 8, so Gi0/2 becomes the root port for VLAN 10 only.",
          check: c.all(c.stpVlanCostIs("sw3", G1, 10, 100), c.stpRole("sw3", G2, 10, "Root"), c.stpRole("sw3", G1, 20, "Root")),
          do: on("sw3", "interface g0/1", "spanning-tree vlan 10 cost 100"),
        },
        {
          title: "SW2: make the two links equal for ENG",
          detail: "SW2 prefers Gi0/1 (cost 4) over Fa0/23 (cost 19). On SW2 Fa0/23: spanning-tree vlan 20 cost 4. Now both paths cost the same for VLAN 20, and the next tiebreakers are the neighbor's bridge ID (both SW1) and the neighbor's port priority.",
          check: c.stpVlanCostIs("sw2", F23, 20, 4),
          do: on("sw2", "interface fa0/23", "spanning-tree vlan 20 cost 4"),
        },
        {
          title: "Break the tie on SW1",
          detail: "Port priority is compared on the sending (designated) side, so set it on SW1, not SW2: SW1 Fa0/23 spanning-tree port-priority 64. A lower port priority wins, so SW2 picks Fa0/23 for VLAN 20.",
          check: c.all(c.stpPortPriorityIs("sw1", F23, 64), c.stpRole("sw2", F23, 20, "Root"), c.stpRole("sw2", G1, 10, "Root")),
          do: on("sw1", "interface fa0/23", "spanning-tree port-priority 64"),
        },
        {
          title: "Verify",
          detail: "show spanning-tree vlan 20 on SW2 (root port Fa0/23) and show spanning-tree vlan 10 on SW3 (root port Gi0/2). PC1 pings PC3 and PC2 pings PC4.",
          check: c.all(c.stpRole("sw2", F23, 20, "Root"), c.stpRole("sw3", G2, 10, "Root"), pinged()),
          do: [...on("sw2", "show spanning-tree vlan 20"), ...on("sw3", "show spanning-tree vlan 10"), ...pings()],
        },
      ],
    },
    fix: {
      title: "Spanning tree troubleshooting: tuning that does nothing",
      difficulty: "Hard",
      minutes: 25,
      summary: "A cost set on the root bridge and a port priority set on the receiving switch, where neither has any effect.",
      scenario: `SW3 should send SALES (VLAN 10) through SW2, and SW2 should use its Fa0/23 link for ENG (VLAN 20). Someone made the changes, but nothing moved. ${PLAN}`,
      flagWord: "stp_tuning_fixed",
      faults: [
        { device: "sw3", find: "spanning-tree vlan 10 cost 100", with: [] },
        { device: "sw1", add: ["interface gigabitethernet0/2", "spanning-tree vlan 10 cost 100"] },
        { device: "sw1", find: "spanning-tree port-priority 64", with: [] },
        { device: "sw2", add: ["interface fastethernet0/23", "spanning-tree port-priority 64"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show spanning-tree vlan 10 on SW3 and show spanning-tree vlan 20 on SW1 and SW2. Compare the Cost and Prio.Nbr columns.",
          check: c.all(c.ran("sw3", /^show spanning-tree vlan 10/), c.ran("sw2", /^show spanning-tree vlan 20/)),
          do: [...on("sw3", "show spanning-tree vlan 10"), ...on("sw1", "show spanning-tree vlan 20"), ...on("sw2", "show spanning-tree vlan 20")],
        },
        {
          title: "SALES still uses Gi0/1 on SW3",
          detail: "The cost was set on SW1, the root. A root bridge has no root path cost to change: the cost belongs on the switch choosing its root port.",
          check: c.all(c.stpVlanCostIs("sw3", G1, 10, 100), c.stpRole("sw3", G2, 10, "Root")),
          do: [...on("sw1", "interface g0/2", "no spanning-tree vlan 10 cost"), ...on("sw3", "interface g0/1", "spanning-tree vlan 10 cost 100")],
        },
        {
          title: "ENG still uses Gi0/1 on SW2",
          detail: "SW2 compares the priorities it receives from SW1, not its own. Move the port priority to SW1's end.",
          check: c.all(c.stpPortPriorityIs("sw1", F23, 64), c.stpPortPriorityIs("sw2", F23, 128), c.stpRole("sw2", F23, 20, "Root")),
          do: [...on("sw2", "interface fa0/23", "no spanning-tree port-priority"), ...on("sw1", "interface fa0/23", "spanning-tree port-priority 64")],
        },
        {
          title: "Verify",
          detail: "PC1 pings PC3 and PC2 pings PC4.",
          check: pinged(),
          do: pings(),
        },
      ],
    },
  },

  /* ---------- 4. PortFast and BPDU guard ---------- */
  {
    ...base,
    id: "p-stp-edge",
    topic: "Switching",
    devices: devices(ROOTS, [rogue([])]),
    links: [...links, rogueLink],
    start: "sw3",
    build: {
      title: "Spanning tree practice: PortFast and BPDU guard",
      difficulty: "Medium",
      minutes: 20,
      summary: "Turn on PortFast and BPDU guard for every access port at once, catch a switch someone plugged in, then bring the port back the right way.",
      scenario: `Users wait 30 seconds for their ports to come up, and someone has plugged a home switch (HOME-SW) into SW3 Fa0/24, a desk port. Make access ports come up at once, and make any access port that hears a BPDU shut itself down. ${PLAN}`,
      flagWord: "stp_edge",
      tasks: [
        {
          title: "PortFast and BPDU guard by default",
          detail: "On SW3: spanning-tree portfast default (every access port) and spanning-tree portfast bpduguard default (every PortFast port gets BPDU guard). Trunks aren't affected.",
          check: c.portfastDefaults("sw3", true),
          do: on("sw3", "spanning-tree portfast default", "spanning-tree portfast bpduguard default"),
        },
        {
          title: "Caught",
          detail: "show interfaces status err-disabled on SW3: Fa0/24 was err-disabled the moment HOME-SW sent a BPDU. The PCs' ports are fine.",
          check: c.all(c.ran("sw3", /^show interfaces status/), c.notErrDisabled("sw3", "FastEthernet0/1"), c.notErrDisabled("sw3", G2)),
          do: on("sw3", "show interfaces status err-disabled"),
        },
        {
          title: "Remove the cause, then the block",
          detail: "The home switch gets unplugged (on HOME-SW: interface fa0/1, shutdown). An err-disabled port stays down until you reset it: on SW3 Fa0/24, shutdown then no shutdown.",
          check: c.all(c.not(c.ifaceEnabled("rogue", "FastEthernet0/1")), c.notErrDisabled("sw3", F24), c.ifaceEnabled("sw3", F24), c.ran("sw3", /^no shutdown$/)),
          do: [...on("rogue", "interface fa0/1", "shutdown"), ...on("sw3", "interface fa0/24", "shutdown", "no shutdown")],
        },
        {
          title: "Verify",
          detail: "PC1 pings PC3 and PC2 pings PC4.",
          check: pinged(),
          do: pings(),
        },
      ],
    },
    fix: {
      title: "Spanning tree troubleshooting: BPDU guard in the wrong place",
      difficulty: "Medium",
      minutes: 20,
      summary: "BPDU guard on an uplink that err-disables it, and no BPDU guard on the desk ports where it belongs.",
      scenario: `SW3's access ports should have PortFast and BPDU guard by default, and uplinks should be left alone. SW3 has lost its link to SW2, and HOME-SW is plugged into desk port Fa0/24 again without anything stopping it. ${PLAN}`,
      flagWord: "stp_edge_fixed",
      faults: [
        { device: "sw3", find: "spanning-tree portfast bpduguard default", with: [] },
        { device: "sw3", add: ["interface gigabitethernet0/2", "spanning-tree bpduguard enable"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show interfaces status err-disabled and show spanning-tree summary on SW3.",
          check: c.all(c.ran("sw3", /^show interfaces status/), c.ran("sw3", /^show spanning-tree summary/)),
          do: on("sw3", "show interfaces status err-disabled", "show spanning-tree summary"),
        },
        {
          title: "The uplink is err-disabled",
          detail: "BPDU guard on a link to another switch shuts it down at the first BPDU. Remove it from Gi0/2, then reset the port.",
          check: c.all(c.notErrDisabled("sw3", G2), c.ifaceEnabled("sw3", G2), c.stpRole("sw3", G2, 10, "Altn")),
          do: on("sw3", "interface g0/2", "no spanning-tree bpduguard enable", "shutdown", "no shutdown"),
        },
        {
          title: "Nothing stops HOME-SW",
          detail: "Turn BPDU guard on for every PortFast access port, the global way.",
          check: c.all(c.portfastDefaults("sw3", true), c.errDisabled("sw3", F24)),
          do: on("sw3", "spanning-tree portfast bpduguard default"),
        },
        {
          title: "Verify",
          detail: "Fa0/24 is err-disabled, Gi0/2 is up. PC1 pings PC3 and PC2 pings PC4.",
          check: c.all(c.errDisabled("sw3", F24), pinged()),
          do: [...on("sw3", "show interfaces status err-disabled"), ...pings()],
        },
      ],
    },
  },

  /* ---------- 5. Root guard ---------- */
  {
    ...base,
    id: "p-stp-rootguard",
    topic: "Switching",
    devices: devices({ ...ROOTS, sw3: [...ROOTS.sw3, "interface fastethernet0/24", "switchport mode trunk", "exit"] }, [rogue([...VLANS, "interface fastethernet0/1", "switchport mode trunk", "exit", "spanning-tree vlan 1,10,20 priority 0"])]),
    links: [...links, rogueLink],
    start: "sw3",
    build: {
      title: "Spanning tree practice: root guard",
      difficulty: "Hard",
      minutes: 20,
      summary: "A contractor's switch with priority 0 has taken over as root. Stop it with root guard without disconnecting it.",
      scenario: `A contractor's switch (HOME-SW, priority 0) is connected to SW3 Fa0/24 as a trunk, and it has become the root bridge for every VLAN. The contractor needs the link, but their switch must never be root. ${PLAN}`,
      flagWord: "stp_rootguard",
      tasks: [
        {
          title: "See the takeover",
          detail: "show spanning-tree root on SW1: the root is HOME-SW, with priority 0 (plus the VLAN number).",
          check: c.ran("sw1", /^show spanning-tree root/),
          do: on("sw1", "show spanning-tree root"),
        },
        {
          title: "Root guard on the contractor's port",
          detail: "On SW3 Fa0/24: spanning-tree guard root. If a better BPDU arrives there, the port is blocked as root-inconsistent instead of accepting a new root.",
          check: c.all(c.stpGuard("sw3", F24, "root"), c.rootInconsistent("sw3", F24, 10), c.stpRootIs("sw2", 10, "sw1"), c.stpRootIs("sw3", 20, "sw1")),
          do: on("sw3", "interface fa0/24", "spanning-tree guard root"),
        },
        {
          title: "Verify",
          detail: "show spanning-tree inconsistentports on SW3 lists Fa0/24, and show spanning-tree root on SW2 shows SW1 again. PC1 pings PC3 and PC2 pings PC4.",
          check: c.all(c.ran("sw3", /^show spanning-tree inconsistentports/), c.stpRootIs("sw2", 10, "sw1"), pinged()),
          do: [...on("sw3", "show spanning-tree inconsistentports"), ...on("sw2", "show spanning-tree root"), ...pings()],
        },
      ],
    },
    fix: {
      title: "Spanning tree troubleshooting: guarding the wrong door",
      difficulty: "Hard",
      minutes: 20,
      summary: "Root guard on SW3's uplink to the real root instead of on the contractor's port.",
      scenario: `Root guard should keep the contractor's switch (on SW3 Fa0/24, priority 0) from becoming root. Instead HOME-SW is root again and SW3 has cut its own link to SW1. ${PLAN}`,
      flagWord: "stp_rootguard_fixed",
      faults: [
        { device: "sw3", find: "spanning-tree guard root", with: [] },
        { device: "sw3", add: ["interface gigabitethernet0/1", "spanning-tree guard root"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show spanning-tree inconsistentports and show spanning-tree vlan 10 on SW3, and show spanning-tree root on SW1.",
          check: c.all(c.ran("sw3", /^show spanning-tree (inconsistentports|vlan 10)/), c.ran("sw1", /^show spanning-tree root/)),
          do: [...on("sw3", "show spanning-tree inconsistentports", "show spanning-tree vlan 10"), ...on("sw1", "show spanning-tree root")],
        },
        {
          title: "Move root guard",
          detail: "Root guard belongs on ports that should never lead to the root: the contractor's port, not the uplink toward SW1.",
          check: c.all(c.stpGuard("sw3", F24, "root"), c.not(c.stpGuard("sw3", G1, "root")), c.stpRootIs("sw1", 10, "sw1"), c.stpRole("sw3", G1, 10, "Root")),
          do: on("sw3", "interface g0/1", "no spanning-tree guard root", "interface fa0/24", "spanning-tree guard root"),
        },
        {
          title: "Verify",
          detail: "PC1 pings PC3 and PC2 pings PC4.",
          check: pinged(),
          do: pings(),
        },
      ],
    },
  },

  /* ---------- 6. Rapid PVST+ ---------- */
  {
    ...base,
    id: "p-stp-rapid",
    topic: "Switching",
    devices: devices(ROOTS),
    build: {
      title: "Spanning tree practice: move to Rapid PVST+",
      difficulty: "Easy",
      minutes: 15,
      summary: "Switch every switch to Rapid PVST+, give the PC ports PortFast, and read the new port roles (alternate instead of blocking).",
      scenario: `Classic 802.1D spanning tree takes 30 to 50 seconds to recover from a failure. Move all three switches to Rapid PVST+ and make the PC ports edge ports. ${PLAN}`,
      flagWord: "stp_rapid",
      tasks: [
        {
          title: "Rapid PVST+ everywhere",
          detail: "spanning-tree mode rapid-pvst on SW1, SW2 and SW3. Mixed modes still work, but the 802.1D switch slows its part of the network.",
          check: c.all(c.rapidPvst("sw1"), c.rapidPvst("sw2"), c.rapidPvst("sw3")),
          do: ["sw1", "sw2", "sw3"].flatMap((id) => on(id, "spanning-tree mode rapid-pvst")),
        },
        {
          title: "Edge ports",
          detail: "spanning-tree portfast on each PC's port (SW3 Fa0/1 and Fa0/2, SW2 Fa0/1, SW1 Fa0/1).",
          check: c.all(c.portfastOn("sw3", "FastEthernet0/1"), c.portfastOn("sw3", "FastEthernet0/2"), c.portfastOn("sw2", "FastEthernet0/1"), c.portfastOn("sw1", "FastEthernet0/1")),
          do: [...on("sw3", "interface range fa0/1 - 2", "spanning-tree portfast"), ...on("sw2", "interface fa0/1", "spanning-tree portfast"), ...on("sw1", "interface fa0/1", "spanning-tree portfast")],
        },
        {
          title: "Verify",
          detail: "show spanning-tree vlan 10 on SW3: the protocol is rstp, and the port that isn't forwarding is an Altn (alternate) port, ready to take over at once. PC1 pings PC3 and PC2 pings PC4.",
          check: c.all(c.ran("sw3", /^show spanning-tree/), c.stpRole("sw3", G2, 10, "Altn"), pinged()),
          do: [...on("sw3", "show spanning-tree vlan 10"), ...pings()],
        },
      ],
    },
    fix: {
      title: "Spanning tree troubleshooting: one slow switch",
      difficulty: "Easy",
      minutes: 15,
      summary: "A switch left on 802.1D and a PortFast port that's really a trunk.",
      scenario: `All switches should run Rapid PVST+, with PortFast only on PC ports. Failover is still slow on one switch, and PortFast is configured on an uplink. ${PLAN}`,
      flagWord: "stp_rapid_fixed",
      faults: [
        { device: "sw2", find: "spanning-tree mode rapid-pvst", with: [] },
        { device: "sw1", add: ["interface gigabitethernet0/2", "spanning-tree portfast trunk"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show spanning-tree summary on all three switches.",
          check: c.all(...["sw1", "sw2", "sw3"].map((id) => c.ran(id, /^show spanning-tree summary/))),
          do: ["sw1", "sw2", "sw3"].flatMap((id) => on(id, "show spanning-tree summary")),
        },
        {
          title: "SW2 still runs 802.1D",
          detail: "Switch it to Rapid PVST+.",
          check: c.rapidPvst("sw2"),
          do: on("sw2", "spanning-tree mode rapid-pvst"),
        },
        {
          title: "PortFast on a switch link",
          detail: "SW1 Gi0/2 goes to SW3: PortFast there risks a loop while the link comes up. Remove it.",
          check: c.not(c.portfastOn("sw1", G2)),
          do: on("sw1", "interface g0/2", "no spanning-tree portfast trunk"),
        },
        {
          title: "Verify",
          detail: "PC1 pings PC3 and PC2 pings PC4.",
          check: pinged(),
          do: pings(),
        },
      ],
    },
  },
];

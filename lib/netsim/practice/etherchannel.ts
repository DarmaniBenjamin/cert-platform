import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { dev, on, pc, type Practice } from "./kit";

/*
 * EtherChannel practice: two 2960s joined by two gigabit links (Gi0/1–2) and two FastEthernet
 * links (Fa0/23–24). VLAN 10 PCs on both switches.
 */

const BASE = ["vlan 10", "name USERS", "exit", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10", "exit"];
const PLAN =
  "Network. SW1 and SW2 are joined by Gi0/1–Gi0/1, Gi0/2–Gi0/2, Fa0/23–Fa0/23 and Fa0/24–Fa0/24. PC1 (192.168.10.11, VLAN 10) is on SW1 Fa0/1 and PC2 (192.168.10.12) on SW2 Fa0/1. Without EtherChannel, spanning tree blocks all but one of the links.";

const devices = (sw1: string[] = [], sw2: string[] = []): LabDeviceSpec[] => [
  pc("pc1", "PC1", "192.168.10.11", "192.168.10.1"),
  pc("pc2", "PC2", "192.168.10.12", "192.168.10.1"),
  dev("sw1", "SW1", "2960", [...BASE, ...sw1]),
  dev("sw2", "SW2", "2960", [...BASE, ...sw2]),
];
const links: Practice["links"] = [
  ["sw1", "GigabitEthernet0/1", "sw2", "GigabitEthernet0/1"],
  ["sw1", "GigabitEthernet0/2", "sw2", "GigabitEthernet0/2"],
  ["sw1", "FastEthernet0/23", "sw2", "FastEthernet0/23"],
  ["sw1", "FastEthernet0/24", "sw2", "FastEthernet0/24"],
  ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["pc2", "FastEthernet0", "sw2", "FastEthernet0/1"],
];
const base = { student: ["sw1", "sw2"], links, start: "sw1" };

const PO1 = (mode: string) => ["interface range gigabitethernet0/1 - 2", `channel-group 1 mode ${mode}`, "interface port-channel 1", "switchport mode trunk", "exit"];

export const ETHERCHANNEL_PRACTICE: Practice[] = [
  /* ---------- 1. LACP ---------- */
  {
    ...base,
    id: "p-ec-lacp",
    topic: "Switching",
    devices: devices(),
    build: {
      title: "EtherChannel practice: bundle two links with LACP",
      difficulty: "Easy",
      minutes: 15,
      summary: "Bundle the two gigabit links into one LACP port-channel trunk, so spanning tree sees one link and both carry traffic.",
      scenario: `Spanning tree is blocking one of the two gigabit links between SW1 and SW2. Bundle them into Port-channel 1 with LACP (SW1 active, SW2 passive) and make the bundle a trunk. Leave the FastEthernet links alone. ${PLAN}`,
      flagWord: "lacp",
      tasks: [
        {
          title: "See the blocked link",
          detail: "show spanning-tree vlan 10 on SW2: one gigabit port is Altn BLK.",
          check: c.ran("sw2", /^show spanning-tree/),
          do: on("sw2", "show spanning-tree vlan 10"),
        },
        {
          title: "Bundle SW1's side",
          detail: "interface range g0/1 - 2, channel-group 1 mode active. LACP active starts the negotiation.",
          check: c.ran("sw1", /^channel-group 1 mode active/),
          do: on("sw1", "interface range g0/1 - 2", "channel-group 1 mode active"),
        },
        {
          title: "Bundle SW2's side",
          detail: "The same with mode passive: passive answers LACP but never starts it, so at least one side must be active.",
          check: c.all(c.bundled("sw1", 1, 2, "LACP"), c.bundled("sw2", 1, 2, "LACP")),
          do: on("sw2", "interface range g0/1 - 2", "channel-group 1 mode passive"),
        },
        {
          title: "Trunk the bundle",
          detail: "On both switches: interface port-channel 1, switchport mode trunk. Settings on the port-channel are copied to its members.",
          check: c.all(c.trunk("sw1", "Port-channel1"), c.trunk("sw2", "Port-channel1")),
          do: [...on("sw1", "interface port-channel 1", "switchport mode trunk"), ...on("sw2", "interface port-channel 1", "switchport mode trunk")],
        },
        {
          title: "Verify",
          detail: "show etherchannel summary on SW1: Po1(SU) with Gi0/1(P) and Gi0/2(P). PC1 pings PC2.",
          check: c.all(c.ran("sw1", /^show etherchannel summary/), c.reaches("pc1", "192.168.10.12")),
          do: [...on("sw1", "show etherchannel summary"), ...on("pc1", "ping 192.168.10.12")],
        },
      ],
    },
    fix: {
      title: "EtherChannel troubleshooting: the bundle that won't bundle",
      difficulty: "Easy",
      minutes: 15,
      summary: "Two passive ends that never start LACP, and a member port whose settings don't match the port-channel.",
      scenario: `Gi0/1 and Gi0/2 should form LACP Port-channel 1 (a trunk) between SW1 and SW2. show etherchannel summary shows no bundled ports. ${PLAN}`,
      flagWord: "lacp_fixed",
      faults: [
        { device: "sw1", find: "channel-group 1 mode active", with: ["channel-group 1 mode passive"] },
        { device: "sw2", add: ["interface gigabitethernet0/2", "switchport mode access"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show etherchannel summary on both switches. I means stand-alone (no partner), s means suspended (settings don't match).",
          check: c.all(c.ran("sw1", /^show etherchannel summary/), c.ran("sw2", /^show etherchannel summary/)),
          do: [...on("sw1", "show etherchannel summary"), ...on("sw2", "show etherchannel summary")],
        },
        {
          title: "Nobody starts LACP",
          detail: "Passive on both ends means neither sends the first LACP frame. Make SW1 active again.",
          check: c.ran("sw1", /^channel-group 1 mode active/),
          do: on("sw1", "interface range g0/1 - 2", "channel-group 1 mode active"),
        },
        {
          title: "A suspended member",
          detail: "SW2 Gi0/2 doesn't match Port-channel 1. Make it a trunk like the bundle.",
          check: c.all(c.bundled("sw1", 1, 2, "LACP"), c.bundled("sw2", 1, 2, "LACP")),
          do: on("sw2", "interface g0/2", "switchport mode trunk"),
        },
        {
          title: "Verify",
          detail: "Both switches show Po1(SU) with two (P) ports. PC1 pings PC2.",
          check: c.reaches("pc1", "192.168.10.12"),
          do: [...on("sw2", "show etherchannel summary"), ...on("pc1", "ping 192.168.10.12")],
        },
      ],
    },
  },

  /* ---------- 2. PAgP and load balancing ---------- */
  {
    ...base,
    id: "p-ec-pagp",
    topic: "Switching",
    devices: devices(PO1("active"), PO1("passive")),
    build: {
      title: "EtherChannel practice: PAgP and load balancing",
      difficulty: "Medium",
      minutes: 20,
      summary: "Add a second, PAgP bundle on the FastEthernet links, watch spanning tree choose between the two port-channels, and balance traffic by IP.",
      scenario: `Po1 (LACP, the gigabit links) already works. Bundle the FastEthernet links into Po2 with PAgP (SW1 desirable, SW2 auto) as a trunk, and make both switches balance traffic across members by source and destination IP. ${PLAN}`,
      flagWord: "pagp",
      tasks: [
        {
          title: "Bundle with PAgP",
          detail: "SW1: interface range fa0/23 - 24, channel-group 2 mode desirable. SW2: the same with mode auto. Then interface port-channel 2, switchport mode trunk on both.",
          check: c.all(c.bundled("sw1", 2, 2, "PAgP"), c.bundled("sw2", 2, 2, "PAgP"), c.trunk("sw1", "Port-channel2")),
          do: [
            ...on("sw1", "interface range fa0/23 - 24", "channel-group 2 mode desirable", "interface port-channel 2", "switchport mode trunk"),
            ...on("sw2", "interface range fa0/23 - 24", "channel-group 2 mode auto", "interface port-channel 2", "switchport mode trunk"),
          ],
        },
        {
          title: "Which bundle forwards?",
          detail: "show spanning-tree vlan 10 on SW2: Po1 (2 Gb/s, lower cost) forwards; Po2 is the alternate. A bundle is one link to spanning tree.",
          check: c.all(c.ran("sw2", /^show spanning-tree/), c.stpRole("sw2", "Port-channel2", 10, "Altn")),
          do: on("sw2", "show spanning-tree vlan 10"),
        },
        {
          title: "Balance by IP",
          detail: "port-channel load-balance src-dst-ip on both switches (the default, src-mac, puts all traffic from one router or server on one link). Check with show etherchannel load-balance.",
          check: c.all(c.loadBalance("sw1", "src-dst-ip"), c.loadBalance("sw2", "src-dst-ip")),
          do: [...on("sw1", "port-channel load-balance src-dst-ip", "do show etherchannel load-balance"), ...on("sw2", "port-channel load-balance src-dst-ip")],
        },
        {
          title: "Verify",
          detail: "show etherchannel summary on SW1 lists Po1 (LACP) and Po2 (PAgP), both SU. PC1 pings PC2.",
          check: c.all(c.ran("sw1", /^show etherchannel summary/), c.reaches("pc1", "192.168.10.12")),
          do: [...on("sw1", "show etherchannel summary"), ...on("pc1", "ping 192.168.10.12")],
        },
      ],
    },
    fix: {
      title: "EtherChannel troubleshooting: mode on meets PAgP",
      difficulty: "Medium",
      minutes: 15,
      summary: "A bundle with no negotiation on one end and PAgP on the other, and load balancing set on one switch only.",
      scenario: `Po2 should be a PAgP bundle (SW1 desirable, SW2 auto) on the FastEthernet links, and both switches should load-balance by src-dst-ip. Po2 is down and the auditor flagged the load balancing. ${PLAN}`,
      flagWord: "pagp_fixed",
      faults: [
        { device: "sw1", find: "channel-group 2 mode desirable", with: ["channel-group 2 mode on"] },
        { device: "sw2", find: "port-channel load-balance src-dst-ip", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show etherchannel summary and show etherchannel load-balance on both switches.",
          check: c.all(c.ran("sw1", /^show etherchannel summary/), c.ran("sw2", /^show etherchannel load-balance/)),
          do: [...on("sw1", "show etherchannel summary", "show etherchannel load-balance"), ...on("sw2", "show etherchannel summary", "show etherchannel load-balance")],
        },
        {
          title: "Po2 is down",
          detail: "Mode on never negotiates, and PAgP auto waits to be asked. Make SW1 desirable (a port can't move between on and a protocol directly: remove the channel-group first).",
          check: c.all(c.bundled("sw1", 2, 2, "PAgP"), c.bundled("sw2", 2, 2, "PAgP")),
          do: on("sw1", "interface range fa0/23 - 24", "no channel-group 2", "channel-group 2 mode desirable"),
        },
        {
          title: "Load balancing",
          detail: "Set src-dst-ip on the switch that's still on the default.",
          check: c.loadBalance("sw2", "src-dst-ip"),
          do: on("sw2", "port-channel load-balance src-dst-ip"),
        },
        {
          title: "Verify",
          detail: "PC1 pings PC2.",
          check: c.reaches("pc1", "192.168.10.12"),
          do: on("pc1", "ping 192.168.10.12"),
        },
      ],
    },
  },
];

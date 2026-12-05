import type { ModelId } from "./types";

export type LabDeviceSpec =
  | { id: string; label: string; model: ModelId }
  | { id: string; label: string; model: "pc"; ip: string; mask: string; gateway: string; dhcp?: boolean };

export interface LabSpec {
  id: string;
  title: string;
  level: "CCNA" | "CCNP";
  summary: string;
  objectives: string[];
  devices: LabDeviceSpec[];
  /** [deviceA, interfaceA, deviceB, interfaceB] */
  links: [string, string, string, string][];
  start?: string;
}

const pc = (id: string, label: string, ip: string, gateway: string, mask = "255.255.255.0"): LabDeviceSpec => ({
  id,
  label,
  model: "pc",
  ip,
  mask,
  gateway,
});

export const LABS: LabSpec[] = [
  {
    id: "basic-lan",
    title: "Router and switch basics",
    level: "CCNA",
    summary: "One router, one Layer 2 switch and two PCs on 192.168.1.0/24.",
    objectives: [
      "Name the router R1 and the switch S1.",
      "Give R1 Gi0/0 192.168.1.1/24 and bring it up.",
      "Give S1 a management address 192.168.1.2/24 on VLAN 1 and a default gateway.",
      "Secure both devices: enable secret, console password, service password-encryption.",
      "Ping both PCs from R1 and save the configuration.",
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.1.11", "192.168.1.1"),
      { id: "r1", label: "Router", model: "2911" },
      { id: "s1", label: "Switch", model: "2960" },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
    ],
    start: "r1",
  },
  {
    id: "intervlan-l3",
    title: "Inter-VLAN routing on a Layer 3 switch",
    level: "CCNA",
    summary: "A Catalyst 3650 core routes between VLAN 10 and VLAN 20 for two 2960 access switches.",
    objectives: [
      "Create VLAN 10 (USERS) and VLAN 20 (VOICE-LAB) on DSW1, ASW1 and ASW2.",
      "Put PC1/PC3 in VLAN 10 and PC2/PC4 in VLAN 20 on the access switches.",
      "Trunk the uplinks between the access switches and DSW1.",
      "On DSW1 create SVIs 192.168.10.1/24 and 192.168.20.1/24 and enable ip routing.",
      "Verify PC1 can ping PC2 and PC4 across VLANs.",
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.10", "192.168.10.1"),
      pc("pc2", "PC2", "192.168.20.10", "192.168.20.1"),
      pc("pc3", "PC3", "192.168.10.11", "192.168.10.1"),
      pc("pc4", "PC4", "192.168.20.11", "192.168.20.1"),
      { id: "dsw1", label: "DSW1", model: "3650" },
      { id: "asw1", label: "ASW1", model: "2960" },
      { id: "asw2", label: "ASW2", model: "2960" },
    ],
    links: [
      ["dsw1", "GigabitEthernet1/0/1", "asw1", "GigabitEthernet0/1"],
      ["dsw1", "GigabitEthernet1/0/2", "asw2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "asw1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "asw1", "FastEthernet0/2"],
      ["pc3", "FastEthernet0", "asw2", "FastEthernet0/1"],
      ["pc4", "FastEthernet0", "asw2", "FastEthernet0/2"],
    ],
    start: "dsw1",
  },
  {
    id: "static-routing",
    title: "Static routing between two routers",
    level: "CCNA",
    summary: "R1 (2911) and R2 (ISR 4331) share a /30 point-to-point link, each with its own LAN.",
    objectives: [
      "Address the LANs: R1 Gi0/0 192.168.1.1/24, R2 Gi0/0/0 192.168.2.1/24.",
      "Address the link: R1 Gi0/1 10.0.0.1/30, R2 Gi0/0/1 10.0.0.2/30.",
      "Add static routes so each router reaches the other LAN.",
      "Verify PC1 can ping and tracert to PC2.",
      "Replace one static route with a default route and verify again.",
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.2.10", "192.168.2.1"),
      { id: "r1", label: "R1", model: "2911" },
      { id: "r2", label: "R2", model: "4331" },
      { id: "s1", label: "S1", model: "2960" },
      { id: "s2", label: "S2", model: "2960" },
    ],
    links: [
      ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/0/1"],
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["r2", "GigabitEthernet0/0/0", "s2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s2", "FastEthernet0/1"],
    ],
    start: "r1",
  },
  {
    id: "routed-uplink",
    title: "L3 switch routed uplink to a WAN edge router",
    level: "CCNP",
    summary: "DSW1 routes its user VLAN and reaches the edge router over a routed (no switchport) port.",
    objectives: [
      "On DSW1, make Gi1/0/24 a routed port with 10.1.1.2/30 (no switchport).",
      "On EDGE, address Gi0/0/0 10.1.1.1/30 and create Loopback0 8.8.8.8/32 as the 'internet'.",
      "Create VLAN 10 on DSW1, SVI 172.16.10.1/24, put Gi1/0/1 in VLAN 10, enable ip routing.",
      "Add a default route on DSW1 and a return static route on EDGE.",
      "Verify PC1 can ping 8.8.8.8 and check show ip route on both devices.",
    ],
    devices: [
      pc("pc1", "PC1", "172.16.10.10", "172.16.10.1"),
      { id: "edge", label: "EDGE", model: "4331" },
      { id: "dsw1", label: "DSW1", model: "3650" },
    ],
    links: [
      ["edge", "GigabitEthernet0/0/0", "dsw1", "GigabitEthernet1/0/24"],
      ["pc1", "FastEthernet0", "dsw1", "GigabitEthernet1/0/1"],
    ],
    start: "dsw1",
  },
];

LABS.splice(2, 0, {
  id: "roas-dhcp",
  title: "Router-on-a-stick with DHCP",
  level: "CCNA",
  summary: "R1 routes VLAN 10 and 20 over one 802.1Q trunk and hands out addresses with DHCP.",
  objectives: [
    "On S1 create VLAN 10 and 20, put Fa0/1 in VLAN 10 and Fa0/2 in VLAN 20, trunk Gi0/1.",
    "On R1 bring up Gi0/0 and create Gi0/0.10 and Gi0/0.20 with encapsulation dot1Q.",
    "Address the subinterfaces 192.168.10.1/24 and 192.168.20.1/24.",
    "Exclude .1-.9 in both subnets and create DHCP pools VLAN10 and VLAN20 with default routers.",
    "Run ipconfig /renew on both PCs, then ping PC2 from PC1. Check show ip dhcp binding.",
  ],
  devices: [
    { id: "pc1", label: "PC1", model: "pc", ip: "", mask: "", gateway: "", dhcp: true },
    { id: "pc2", label: "PC2", model: "pc", ip: "", mask: "", gateway: "", dhcp: true },
    { id: "r1", label: "R1", model: "2911" },
    { id: "s1", label: "S1", model: "2960" },
  ],
  links: [
    ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
    ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
    ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
  ],
  start: "s1",
});

export function findLab(id: string) {
  return LABS.find((lab) => lab.id === id) ?? LABS[0];
}

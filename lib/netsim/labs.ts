import type { ModelId } from "./types";
import {
  accessPort,
  all,
  defaultGateway,
  defaultRoute,
  dhcpLeased,
  dhcpPool,
  dot1q,
  hostname,
  ifaceIp,
  ifaceUp,
  ipRouting,
  reaches,
  routeTo,
  routedPort,
  saved,
  secured,
  trunk,
  vlan,
  type Check,
} from "./checks";

export type LabDeviceSpec =
  | { id: string; label: string; model: ModelId }
  | { id: string; label: string; model: "pc"; ip: string; mask: string; gateway: string; dhcp?: boolean };

export interface LabTask {
  title: string;
  detail: string;
  hint?: string;
  check: Check;
}

export interface LabSpec {
  id: string;
  title: string;
  level: "CCNA" | "CCNP";
  topic: "Switching" | "Routing" | "Services" | "Security" | "Fundamentals";
  difficulty: "Easy" | "Medium" | "Hard";
  minutes: number;
  summary: string;
  scenario: string;
  /** Short word used inside the flag, e.g. CERTPATH{roas_...}. */
  flagWord: string;
  tasks: LabTask[];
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

const dhcpPc = (id: string, label: string): LabDeviceSpec => ({ id, label, model: "pc", ip: "", mask: "", gateway: "", dhcp: true });

const MASK24 = "255.255.255.0";
const MASK30 = "255.255.255.252";

export const LABS: LabSpec[] = [
  {
    id: "basic-lan",
    title: "Router and switch basics",
    level: "CCNA",
    topic: "Fundamentals",
    difficulty: "Easy",
    minutes: 20,
    summary: "One router, one Layer 2 switch and two PCs on 192.168.1.0/24.",
    scenario:
      "A small office has just received a Cisco 2911 router and a Catalyst 2960 switch straight out of the box. Bring the LAN up, give the switch a management address and lock both devices down before handing them over.",
    flagWord: "first_boot",
    tasks: [
      {
        title: "Name the devices",
        detail: "Set the router's hostname to R1 and the switch's hostname to S1.",
        hint: "configure terminal → hostname R1",
        check: all(hostname("r1", "R1"), hostname("s1", "S1")),
      },
      {
        title: "Bring up the LAN gateway",
        detail: "Give R1 GigabitEthernet0/0 the address 192.168.1.1/24 and enable the interface.",
        hint: "interface g0/0 → ip address 192.168.1.1 255.255.255.0 → no shutdown",
        check: all(ifaceIp("r1", "GigabitEthernet0/0", "192.168.1.1", MASK24), ifaceUp("r1", "GigabitEthernet0/0")),
      },
      {
        title: "Manage the switch",
        detail: "Give S1 interface VLAN 1 the address 192.168.1.2/24, enable it, and set the default gateway to R1.",
        hint: "interface vlan 1 → ip address … → no shutdown, then ip default-gateway 192.168.1.1",
        check: all(ifaceIp("s1", "Vlan1", "192.168.1.2", MASK24), ifaceUp("s1", "Vlan1"), defaultGateway("s1", "192.168.1.1")),
      },
      {
        title: "Secure both devices",
        detail: "On R1 and S1 configure an enable secret, a console password with login, and service password-encryption.",
        hint: "enable secret …, line con 0 → password … → login, service password-encryption",
        check: all(secured("r1"), secured("s1")),
      },
      {
        title: "Verify and save",
        detail: "PC1 must reach PC2 and S1's management address, and both devices must have their configuration saved.",
        hint: "ping from PC1, then copy running-config startup-config on each device",
        check: all(reaches("pc1", "192.168.1.11"), reaches("pc1", "192.168.1.2"), saved("r1"), saved("s1")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.1.11", "192.168.1.1"),
      { id: "r1", label: "R1", model: "2911" },
      { id: "s1", label: "S1", model: "2960" },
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
    topic: "Switching",
    difficulty: "Medium",
    minutes: 30,
    summary: "A Catalyst 3650 core routes between VLAN 10 and VLAN 20 for two 2960 access switches.",
    scenario:
      "The campus is moving users into separate VLANs. DSW1, a Catalyst 3650, will be the default gateway for both VLANs, and the two access switches connect to it over 802.1Q trunks.",
    flagWord: "svi_core",
    tasks: [
      {
        title: "Create the VLANs",
        detail: "Create VLAN 10 and VLAN 20 on DSW1, ASW1 and ASW2.",
        hint: "vlan 10 → name USERS, vlan 20 → name VOICE-LAB",
        check: all(...["dsw1", "asw1", "asw2"].flatMap((id) => [vlan(id, 10), vlan(id, 20)])),
      },
      {
        title: "Assign the access ports",
        detail: "PC1 and PC3 (Fa0/1) go in VLAN 10, PC2 and PC4 (Fa0/2) go in VLAN 20 on both access switches.",
        hint: "switchport mode access → switchport access vlan 10",
        check: all(
          accessPort("asw1", "FastEthernet0/1", 10),
          accessPort("asw1", "FastEthernet0/2", 20),
          accessPort("asw2", "FastEthernet0/1", 10),
          accessPort("asw2", "FastEthernet0/2", 20)
        ),
      },
      {
        title: "Trunk the uplinks",
        detail: "The links between DSW1 and each access switch must be operating as trunks.",
        hint: "switchport mode trunk on one side is enough thanks to DTP, but set both for best practice",
        check: all(
          trunk("dsw1", "GigabitEthernet1/0/1"),
          trunk("dsw1", "GigabitEthernet1/0/2"),
          trunk("asw1", "GigabitEthernet0/1"),
          trunk("asw2", "GigabitEthernet0/1")
        ),
      },
      {
        title: "Route between VLANs",
        detail: "On DSW1 create SVIs 192.168.10.1/24 and 192.168.20.1/24 and enable IP routing.",
        hint: "interface vlan 10 → ip address …, then ip routing in global config",
        check: all(
          ifaceIp("dsw1", "Vlan10", "192.168.10.1", MASK24),
          ifaceIp("dsw1", "Vlan20", "192.168.20.1", MASK24),
          ifaceUp("dsw1", "Vlan10"),
          ifaceUp("dsw1", "Vlan20"),
          ipRouting("dsw1")
        ),
      },
      {
        title: "Prove it end to end",
        detail: "PC1 must reach PC2 and PC4 in VLAN 20, and PC3 in its own VLAN.",
        check: all(reaches("pc1", "192.168.20.10"), reaches("pc1", "192.168.20.11"), reaches("pc1", "192.168.10.11")),
      },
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
    id: "roas-dhcp",
    title: "Router-on-a-stick with DHCP",
    level: "CCNA",
    topic: "Services",
    difficulty: "Medium",
    minutes: 30,
    summary: "R1 routes VLAN 10 and 20 over one 802.1Q trunk and hands out addresses with DHCP.",
    scenario:
      "A branch only has a router and a Layer 2 switch. Use 802.1Q subinterfaces on R1 to route between VLAN 10 and VLAN 20, and let R1 hand out addresses so the PCs work without manual IP settings.",
    flagWord: "roas_dhcp",
    tasks: [
      {
        title: "Prepare the switch",
        detail: "On S1 create VLAN 10 and 20, put Fa0/1 in VLAN 10, Fa0/2 in VLAN 20 and trunk Gi0/1.",
        check: all(vlan("s1", 10), vlan("s1", 20), accessPort("s1", "FastEthernet0/1", 10), accessPort("s1", "FastEthernet0/2", 20), trunk("s1", "GigabitEthernet0/1")),
      },
      {
        title: "Build the subinterfaces",
        detail: "Enable R1 Gi0/0 and create Gi0/0.10 and Gi0/0.20 tagged for VLAN 10 and 20.",
        hint: "interface g0/0.10 → encapsulation dot1Q 10",
        check: all(ifaceUp("r1", "GigabitEthernet0/0"), dot1q("r1", "GigabitEthernet0/0.10", 10), dot1q("r1", "GigabitEthernet0/0.20", 20)),
      },
      {
        title: "Address the gateways",
        detail: "Gi0/0.10 is 192.168.10.1/24 and Gi0/0.20 is 192.168.20.1/24.",
        check: all(
          ifaceIp("r1", "GigabitEthernet0/0.10", "192.168.10.1", MASK24),
          ifaceIp("r1", "GigabitEthernet0/0.20", "192.168.20.1", MASK24)
        ),
      },
      {
        title: "Run DHCP on R1",
        detail: "Create one DHCP pool per VLAN with the right network and default router.",
        hint: "ip dhcp excluded-address …, ip dhcp pool VLAN10 → network … → default-router …",
        check: all(dhcpPool("r1", "192.168.10.0", "192.168.10.1"), dhcpPool("r1", "192.168.20.0", "192.168.20.1")),
      },
      {
        title: "Lease and verify",
        detail: "Both PCs must get their address from DHCP (ipconfig /renew) and PC1 must reach PC2.",
        check: all(dhcpLeased("pc1", "192.168.10.0", MASK24), dhcpLeased("pc2", "192.168.20.0", MASK24), (t) => {
          const target = t.devices.pc2?.pc?.ip;
          return !!target && reaches("pc1", target)(t);
        }),
      },
    ],
    devices: [dhcpPc("pc1", "PC1"), dhcpPc("pc2", "PC2"), { id: "r1", label: "R1", model: "2911" }, { id: "s1", label: "S1", model: "2960" }],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
    ],
    start: "s1",
  },
  {
    id: "static-routing",
    title: "Static routing between two routers",
    level: "CCNA",
    topic: "Routing",
    difficulty: "Medium",
    minutes: 25,
    summary: "R1 (2911) and R2 (ISR 4331) share a /30 point-to-point link, each with its own LAN.",
    scenario:
      "Two sites are joined by a point-to-point link. There is no routing protocol yet, so the routers need static routes to reach each other's LAN.",
    flagWord: "static_path",
    tasks: [
      {
        title: "Address the LANs",
        detail: "R1 Gi0/0 is 192.168.1.1/24 and R2 Gi0/0/0 is 192.168.2.1/24. Both must be up.",
        check: all(
          ifaceIp("r1", "GigabitEthernet0/0", "192.168.1.1", MASK24),
          ifaceIp("r2", "GigabitEthernet0/0/0", "192.168.2.1", MASK24),
          ifaceUp("r1", "GigabitEthernet0/0"),
          ifaceUp("r2", "GigabitEthernet0/0/0")
        ),
      },
      {
        title: "Address the link",
        detail: "R1 Gi0/1 is 10.0.0.1/30 and R2 Gi0/0/1 is 10.0.0.2/30. Both must be up.",
        check: all(
          ifaceIp("r1", "GigabitEthernet0/1", "10.0.0.1", MASK30),
          ifaceIp("r2", "GigabitEthernet0/0/1", "10.0.0.2", MASK30),
          ifaceUp("r1", "GigabitEthernet0/1"),
          ifaceUp("r2", "GigabitEthernet0/0/1")
        ),
      },
      {
        title: "Add the routes",
        detail: "Each router needs a static route to the other router's LAN.",
        hint: "ip route 192.168.2.0 255.255.255.0 10.0.0.2",
        check: all(routeTo("r1", "192.168.2.10"), routeTo("r2", "192.168.1.10")),
      },
      {
        title: "Verify end to end",
        detail: "PC1 must reach PC2.",
        check: reaches("pc1", "192.168.2.10"),
      },
      {
        title: "Use a default route",
        detail: "Configure a default route on at least one of the routers and keep PC1 → PC2 working.",
        hint: "ip route 0.0.0.0 0.0.0.0 <next hop>",
        check: (t) => (defaultRoute("r1")(t) || defaultRoute("r2")(t)) && reaches("pc1", "192.168.2.10")(t),
      },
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
    topic: "Routing",
    difficulty: "Hard",
    minutes: 35,
    summary: "DSW1 routes its user VLAN and reaches the edge router over a routed (no switchport) port.",
    scenario:
      "Enterprise designs keep Layer 2 out of the core. Connect DSW1 to the EDGE router with a routed point-to-point link, route the user VLAN on DSW1 and give users a path to the 'internet' loopback on EDGE.",
    flagWord: "routed_core",
    tasks: [
      {
        title: "Build the routed link",
        detail: "Make DSW1 Gi1/0/24 a routed port with 10.1.1.2/30, and give EDGE Gi0/0/0 10.1.1.1/30.",
        hint: "interface g1/0/24 → no switchport → ip address 10.1.1.2 255.255.255.252",
        check: all(
          routedPort("dsw1", "GigabitEthernet1/0/24"),
          ifaceIp("dsw1", "GigabitEthernet1/0/24", "10.1.1.2", MASK30),
          ifaceIp("edge", "GigabitEthernet0/0/0", "10.1.1.1", MASK30),
          ifaceUp("dsw1", "GigabitEthernet1/0/24")
        ),
      },
      {
        title: "Create the internet",
        detail: "On EDGE create Loopback0 with 8.8.8.8/32.",
        check: ifaceIp("edge", "Loopback0", "8.8.8.8", "255.255.255.255"),
      },
      {
        title: "Route the user VLAN",
        detail: "On DSW1 create VLAN 10, put Gi1/0/1 in it, add SVI 172.16.10.1/24 and enable IP routing.",
        check: all(vlan("dsw1", 10), accessPort("dsw1", "GigabitEthernet1/0/1", 10), ifaceIp("dsw1", "Vlan10", "172.16.10.1", MASK24), ipRouting("dsw1")),
      },
      {
        title: "Add the routes",
        detail: "DSW1 needs a default route to EDGE, and EDGE needs a route back to 172.16.10.0/24.",
        check: all(defaultRoute("dsw1"), routeTo("edge", "172.16.10.10")),
      },
      {
        title: "Reach the internet",
        detail: "PC1 must reach 8.8.8.8.",
        check: reaches("pc1", "8.8.8.8"),
      },
    ],
    devices: [pc("pc1", "PC1", "172.16.10.10", "172.16.10.1"), { id: "edge", label: "EDGE", model: "4331" }, { id: "dsw1", label: "DSW1", model: "3650" }],
    links: [
      ["edge", "GigabitEthernet0/0/0", "dsw1", "GigabitEthernet1/0/24"],
      ["pc1", "FastEthernet0", "dsw1", "GigabitEthernet1/0/1"],
    ],
    start: "dsw1",
  },
];

export function findLab(id: string) {
  return LABS.find((lab) => lab.id === id);
}

import type { ModelId } from "./types";
import {
  accessPort,
  aclApplied,
  aclKindIs,
  all,
  blocked,
  defaultGateway,
  defaultRoute,
  dhcpLeased,
  dhcpPool,
  dot1q,
  hostname,
  ifaceIp,
  natOverload,
  natRole,
  natStatic,
  ifaceUp,
  ipRouting,
  reaches,
  routeTo,
  routedPort,
  saved,
  secured,
  portSecurity,
  stickyIs,
  notErrDisabled,
  trunk,
  vlan,
  type Check,
} from "./checks";

export type LabDeviceSpec =
  | { id: string; label: string; model: ModelId; preset?: string[] }
  | { id: string; label: string; model: "pc"; ip: string; mask: string; gateway: string; dhcp?: boolean };

export interface LabTask {
  title: string;
  detail: string;
  /** Exact commands in order, as [prompt, command] so students see which mode each runs in. */
  hint?: [string, string][];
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
        check: all(hostname("r1", "R1"), hostname("s1", "S1")),
      },
      {
        title: "Bring up the LAN gateway",
        detail: "Give R1 GigabitEthernet0/0 the address 192.168.1.1/24 and enable the interface.",
        check: all(ifaceIp("r1", "GigabitEthernet0/0", "192.168.1.1", MASK24), ifaceUp("r1", "GigabitEthernet0/0")),
      },
      {
        title: "Manage the switch",
        detail: "Give S1 interface VLAN 1 the address 192.168.1.2/24, enable it, and set the default gateway to R1.",
        check: all(ifaceIp("s1", "Vlan1", "192.168.1.2", MASK24), ifaceUp("s1", "Vlan1"), defaultGateway("s1", "192.168.1.1")),
      },
      {
        title: "Secure both devices",
        detail: "On R1 and S1 configure an enable secret, a console password with login, and service password-encryption.",
        check: all(secured("r1"), secured("s1")),
      },
      {
        title: "Verify and save",
        detail: "PC1 must reach PC2 and S1's management address, and both devices must have their configuration saved.",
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
        check: all(...["dsw1", "asw1", "asw2"].flatMap((id) => [vlan(id, 10), vlan(id, 20)])),
      },
      {
        title: "Assign the access ports",
        detail: "PC1 and PC3 (Fa0/1) go in VLAN 10, PC2 and PC4 (Fa0/2) go in VLAN 20 on both access switches.",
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
    id: "acl-security",
    title: "Securing a branch with standard and extended ACLs",
    level: "CCNA",
    topic: "Security",
    difficulty: "Medium",
    minutes: 35,
    summary: "Lock the server LAN to staff only and stop the guest network from pinging staff PCs.",
    scenario:
      "R1 connects three networks: STAFF (192.168.10.0/24), SERVERS (192.168.20.0/24) and GUEST (172.16.0.0/24). Only staff may reach the server LAN, and guests must not be able to ping staff machines, while everything else keeps working.",
    flagWord: "acl_guard",
    tasks: [
      {
        title: "Address R1",
        detail: "Gi0/0 is 192.168.10.1/24 (STAFF), Gi0/1 is 192.168.20.1/24 (SERVERS), Gi0/2 is 172.16.0.1/24 (GUEST). All three must be up.",
        check: all(
          ifaceIp("r1", "GigabitEthernet0/0", "192.168.10.1", MASK24),
          ifaceIp("r1", "GigabitEthernet0/1", "192.168.20.1", MASK24),
          ifaceIp("r1", "GigabitEthernet0/2", "172.16.0.1", MASK24),
          ifaceUp("r1", "GigabitEthernet0/0"),
          ifaceUp("r1", "GigabitEthernet0/1"),
          ifaceUp("r1", "GigabitEthernet0/2")
        ),
      },
      {
        title: "Confirm open access",
        detail: "Before filtering anything, the guest PC can reach the server and the staff PC (prove the network works first).",
        check: (t) => reaches("guest", "192.168.10.10")(t) || aclApplied("r1", "GigabitEthernet0/2", "in")(t) || aclApplied("r1", "GigabitEthernet0/1", "out")(t),
      },
      {
        title: "Protect the server LAN (standard ACL)",
        detail: "Create standard ACL 10 that permits only 192.168.10.0/24 and apply it outbound on Gi0/1, closest to the destination.",
        check: all(aclKindIs("r1", "10", "standard"), aclApplied("r1", "GigabitEthernet0/1", "out", "10")),
      },
      {
        title: "Filter the guests (extended ACL)",
        detail: "Create extended named ACL GUEST-IN that denies ICMP from 172.16.0.0/24 to 192.168.10.0/24 and permits everything else. Apply it inbound on Gi0/2, closest to the source.",
        check: all(aclKindIs("r1", "GUEST-IN", "extended"), aclApplied("r1", "GigabitEthernet0/2", "in", "GUEST-IN")),
      },
      {
        title: "Verify the policy",
        detail: "Staff reach the server; guests reach neither the server nor staff, but can still ping their gateway 172.16.0.1.",
        check: all(
          reaches("staff", "192.168.20.100"),
          blocked("guest", "192.168.20.100"),
          blocked("guest", "192.168.10.10"),
          reaches("guest", "172.16.0.1")
        ),
      },
    ],
    devices: [
      pc("staff", "STAFF-PC", "192.168.10.10", "192.168.10.1"),
      pc("server", "SERVER", "192.168.20.100", "192.168.20.1"),
      pc("guest", "GUEST-PC", "172.16.0.10", "172.16.0.1"),
      { id: "r1", label: "R1", model: "2911" },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "staff", "FastEthernet0"],
      ["r1", "GigabitEthernet0/1", "server", "FastEthernet0"],
      ["r1", "GigabitEthernet0/2", "guest", "FastEthernet0"],
    ],
    start: "r1",
  },
  {
    id: "nat-pat",
    title: "NAT overload (PAT) and static NAT to the internet",
    level: "CCNA",
    topic: "Services",
    difficulty: "Medium",
    minutes: 35,
    summary: "Share one public address for all staff with PAT and publish an inside server with static NAT.",
    scenario:
      "The office uses 192.168.1.0/24 internally and the ISP has assigned 203.0.113.0/29. The ISP router is already configured and only knows about the public range, so private addresses must be translated before they reach it.",
    flagWord: "pat_edge",
    tasks: [
      {
        title: "Address the edge router",
        detail: "R1 Gi0/0 is 192.168.1.1/24 (LAN) and Gi0/1 is 203.0.113.2/29 (ISP). Both must be up, with a default route to the ISP at 203.0.113.1.",
        check: all(
          ifaceIp("r1", "GigabitEthernet0/0", "192.168.1.1", MASK24),
          ifaceIp("r1", "GigabitEthernet0/1", "203.0.113.2", "255.255.255.248"),
          ifaceUp("r1", "GigabitEthernet0/0"),
          ifaceUp("r1", "GigabitEthernet0/1"),
          defaultRoute("r1")
        ),
      },
      {
        title: "See the problem",
        detail: "PC1 can reach the ISP's public interface but not 8.8.8.8 — the ISP has no route back to 192.168.1.0/24. Mark Gi0/0 as NAT inside and Gi0/1 as NAT outside.",
        check: all(natRole("r1", "GigabitEthernet0/0", "inside"), natRole("r1", "GigabitEthernet0/1", "outside")),
      },
      {
        title: "Configure PAT",
        detail: "Create ACL 1 permitting 192.168.1.0/24 and overload it onto Gi0/1's address. PC1 and PC2 must reach 8.8.8.8.",
        check: all(natOverload("r1"), reaches("pc1", "8.8.8.8"), reaches("pc2", "8.8.8.8")),
      },
      {
        title: "Publish the server",
        detail: "Statically translate the web server 192.168.1.100 to 203.0.113.5 so the internet can reach it.",
        check: all(natStatic("r1", "192.168.1.100", "203.0.113.5"), reaches("isp", "203.0.113.5")),
      },
      {
        title: "Verify the translations",
        detail: "Everything works at once: both PCs reach 8.8.8.8 and the ISP reaches the server through 203.0.113.5. Check show ip nat translations.",
        check: all(reaches("pc1", "8.8.8.8"), reaches("pc2", "8.8.8.8"), reaches("isp", "203.0.113.5"), reaches("server", "8.8.8.8")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.1.11", "192.168.1.1"),
      pc("server", "WEB-SRV", "192.168.1.100", "192.168.1.1"),
      { id: "r1", label: "R1", model: "2911" },
      { id: "s1", label: "S1", model: "2960" },
      {
        id: "isp",
        label: "ISP",
        model: "4331",
        preset: [
          "hostname ISP",
          "interface gigabitethernet0/0/0",
          "ip address 203.0.113.1 255.255.255.248",
          "no shutdown",
          "interface loopback 0",
          "ip address 8.8.8.8 255.255.255.255",
        ],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/1", "isp", "GigabitEthernet0/0/0"],
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
      ["server", "FastEthernet0", "s1", "FastEthernet0/3"],
    ],
    start: "r1",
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
  {
    id: "port-security",
    title: "Port security and err-disabled recovery",
    level: "CCNA",
    topic: "Security",
    difficulty: "Medium",
    minutes: 30,
    summary: "Lock access ports to one sticky MAC each, then diagnose and recover a port that was shut down by a violation.",
    scenario:
      "Reception keeps plugging personal devices into the office switch. Lock Fa0/1 and Fa0/2 to the PCs that are on them now. Fa0/3 was locked months ago to an old PC (0011.2233.4455) that IT has since replaced with PC3, so PC3 can't get on the network. Find out why and fix it.",
    flagWord: "sticky_mac",
    tasks: [
      {
        title: "Secure Fa0/1 and Fa0/2",
        detail: "Make both ports static access ports and turn on port security: maximum 1 address, sticky learning, violation mode restrict.",
        check: all(
          portSecurity("sw1", "FastEthernet0/1", { max: 1, sticky: true, violation: "restrict" }),
          portSecurity("sw1", "FastEthernet0/2", { max: 1, sticky: true, violation: "restrict" })
        ),
      },
      {
        title: "Learn the sticky addresses",
        detail: "Send traffic from PC1 and PC2 (ping the switch at 192.168.1.2) so each port learns its PC's MAC as a sticky address. Check with show port-security interface.",
        check: all(stickyIs("sw1", "FastEthernet0/1", "pc1"), stickyIs("sw1", "FastEthernet0/2", "pc2")),
      },
      {
        title: "Find the violation",
        detail: "Ping 192.168.1.2 from PC3. It fails. Use show interfaces status and show port-security interface fa0/3 to see what happened to Fa0/3.",
        check: (t) => {
          const ps = t.devices.sw1?.ios?.cfg.ifaces.find((ifc) => ifc.name === "FastEthernet0/3")?.switchport?.security;
          return !!ps && (ps.violations > 0 || ps.stickyMacs.includes(t.devices.pc3.pc!.mac));
        },
      },
      {
        title: "Recover Fa0/3",
        detail: "Remove the old sticky address, bounce the port with shutdown / no shutdown to clear err-disabled, and let PC3's MAC become the sticky address. PC3 must reach 192.168.1.2.",
        check: all(notErrDisabled("sw1", "FastEthernet0/3"), stickyIs("sw1", "FastEthernet0/3", "pc3"), reaches("pc3", "192.168.1.2")),
      },
      {
        title: "Save the configuration",
        detail: "Sticky addresses only survive a reload if they are in the startup configuration. Save the running configuration.",
        check: saved("sw1"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.11", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.1.12", "192.168.1.1"),
      pc("pc3", "PC3", "192.168.1.13", "192.168.1.1"),
      {
        id: "sw1",
        label: "SW1",
        model: "2960",
        preset: [
          "hostname SW1",
          "interface vlan 1",
          "ip address 192.168.1.2 255.255.255.0",
          "no shutdown",
          "interface fastethernet0/3",
          "switchport mode access",
          "switchport port-security mac-address sticky",
          "switchport port-security mac-address sticky 0011.2233.4455",
          "switchport port-security",
        ],
      },
    ],
    links: [
      ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "sw1", "FastEthernet0/2"],
      ["pc3", "FastEthernet0", "sw1", "FastEthernet0/3"],
    ],
    start: "sw1",
  },
];

export function findLab(id: string) {
  return LABS.find((lab) => lab.id === id);
}

type Hint = [string, string][];

const enterConfig = (host: string): Hint => [
  [`${host}>`, "enable"],
  [`${host}#`, "configure terminal"],
];

const HINTS: Record<string, Hint[]> = {
  "nat-pat": [
    [
      ...enterConfig("Router"),
      ["Router(config)#", "hostname R1"],
      ["R1(config)#", "interface gigabitethernet0/0"],
      ["R1(config-if)#", "ip address 192.168.1.1 255.255.255.0"],
      ["R1(config-if)#", "no shutdown"],
      ["R1(config-if)#", "interface gigabitethernet0/1"],
      ["R1(config-if)#", "ip address 203.0.113.2 255.255.255.248"],
      ["R1(config-if)#", "no shutdown"],
      ["R1(config-if)#", "exit"],
      ["R1(config)#", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"],
    ],
    [
      ["", "— on PC1 (works, then fails) —"],
      ["C:\\>", "ping 203.0.113.1"],
      ["C:\\>", "ping 8.8.8.8"],
      ["", "— on R1 —"],
      ["R1(config)#", "interface gigabitethernet0/0"],
      ["R1(config-if)#", "ip nat inside"],
      ["R1(config-if)#", "interface gigabitethernet0/1"],
      ["R1(config-if)#", "ip nat outside"],
      ["R1(config-if)#", "exit"],
    ],
    [
      ["R1(config)#", "access-list 1 permit 192.168.1.0 0.0.0.255"],
      ["R1(config)#", "ip nat inside source list 1 interface gigabitethernet0/1 overload"],
      ["", "— on PC1 and PC2 —"],
      ["C:\\>", "ping 8.8.8.8"],
    ],
    [
      ["R1(config)#", "ip nat inside source static 192.168.1.100 203.0.113.5"],
      ["", "— on ISP —"],
      ["ISP#", "ping 203.0.113.5"],
    ],
    [
      ["R1#", "show ip nat translations"],
      ["R1#", "show ip nat statistics"],
    ],
  ],
  "acl-security": [
    [
      ...enterConfig("Router"),
      ["Router(config)#", "interface gigabitethernet0/0"],
      ["Router(config-if)#", "ip address 192.168.10.1 255.255.255.0"],
      ["Router(config-if)#", "no shutdown"],
      ["Router(config-if)#", "interface gigabitethernet0/1"],
      ["Router(config-if)#", "ip address 192.168.20.1 255.255.255.0"],
      ["Router(config-if)#", "no shutdown"],
      ["Router(config-if)#", "interface gigabitethernet0/2"],
      ["Router(config-if)#", "ip address 172.16.0.1 255.255.255.0"],
      ["Router(config-if)#", "no shutdown"],
      ["Router(config-if)#", "end"],
    ],
    [
      ["", "— on GUEST-PC —"],
      ["C:\\>", "ping 192.168.10.10"],
      ["C:\\>", "ping 192.168.20.100"],
    ],
    [
      ["Router#", "configure terminal"],
      ["Router(config)#", "access-list 10 permit 192.168.10.0 0.0.0.255"],
      ["Router(config)#", "interface gigabitethernet0/1"],
      ["Router(config-if)#", "ip access-group 10 out"],
      ["Router(config-if)#", "exit"],
    ],
    [
      ["Router(config)#", "ip access-list extended GUEST-IN"],
      ["Router(config-ext-nacl)#", "deny icmp 172.16.0.0 0.0.0.255 192.168.10.0 0.0.0.255"],
      ["Router(config-ext-nacl)#", "permit ip any any"],
      ["Router(config-ext-nacl)#", "exit"],
      ["Router(config)#", "interface gigabitethernet0/2"],
      ["Router(config-if)#", "ip access-group GUEST-IN in"],
      ["Router(config-if)#", "end"],
    ],
    [
      ["", "— on STAFF-PC —"],
      ["C:\\>", "ping 192.168.20.100"],
      ["", "— on GUEST-PC —"],
      ["C:\\>", "ping 192.168.20.100"],
      ["C:\\>", "ping 192.168.10.10"],
      ["C:\\>", "ping 172.16.0.1"],
      ["Router#", "show access-lists"],
    ],
  ],
  "basic-lan": [
    [
      ...enterConfig("Router"),
      ["Router(config)#", "hostname R1"],
      ["R1(config)#", "end"],
      ["", "— then on the switch tab —"],
      ...enterConfig("Switch"),
      ["Switch(config)#", "hostname S1"],
      ["S1(config)#", "end"],
    ],
    [
      ["R1#", "configure terminal"],
      ["R1(config)#", "interface gigabitethernet0/0"],
      ["R1(config-if)#", "ip address 192.168.1.1 255.255.255.0"],
      ["R1(config-if)#", "no shutdown"],
      ["R1(config-if)#", "end"],
      ["R1#", "show ip interface brief"],
    ],
    [
      ["S1#", "configure terminal"],
      ["S1(config)#", "interface vlan 1"],
      ["S1(config-if)#", "ip address 192.168.1.2 255.255.255.0"],
      ["S1(config-if)#", "no shutdown"],
      ["S1(config-if)#", "exit"],
      ["S1(config)#", "ip default-gateway 192.168.1.1"],
      ["S1(config)#", "end"],
    ],
    [
      ["R1#", "configure terminal"],
      ["R1(config)#", "enable secret class"],
      ["R1(config)#", "line console 0"],
      ["R1(config-line)#", "password cisco"],
      ["R1(config-line)#", "login"],
      ["R1(config-line)#", "exit"],
      ["R1(config)#", "service password-encryption"],
      ["R1(config)#", "end"],
      ["", "— repeat the same commands on S1 —"],
    ],
    [
      ["C:\\>", "ping 192.168.1.11"],
      ["C:\\>", "ping 192.168.1.2"],
      ["R1#", "copy running-config startup-config"],
      ["Destination filename [startup-config]?", "(press Enter)"],
      ["S1#", "copy running-config startup-config"],
      ["Destination filename [startup-config]?", "(press Enter)"],
    ],
  ],
  "intervlan-l3": [
    [
      ...enterConfig("Switch"),
      ["Switch(config)#", "vlan 10"],
      ["Switch(config-vlan)#", "name USERS"],
      ["Switch(config-vlan)#", "vlan 20"],
      ["Switch(config-vlan)#", "name VOICE-LAB"],
      ["Switch(config-vlan)#", "end"],
      ["", "— repeat on DSW1, ASW1 and ASW2 —"],
    ],
    [
      ["Switch#", "configure terminal"],
      ["Switch(config)#", "interface fastethernet0/1"],
      ["Switch(config-if)#", "switchport mode access"],
      ["Switch(config-if)#", "switchport access vlan 10"],
      ["Switch(config-if)#", "interface fastethernet0/2"],
      ["Switch(config-if)#", "switchport mode access"],
      ["Switch(config-if)#", "switchport access vlan 20"],
      ["Switch(config-if)#", "end"],
      ["", "— repeat on ASW1 and ASW2 —"],
    ],
    [
      ["Switch#", "configure terminal"],
      ["Switch(config)#", "interface range gigabitethernet1/0/1 - 2"],
      ["Switch(config-if-range)#", "switchport mode trunk"],
      ["Switch(config-if-range)#", "end"],
      ["", "— then on ASW1 and ASW2 —"],
      ["Switch(config)#", "interface gigabitethernet0/1"],
      ["Switch(config-if)#", "switchport mode trunk"],
    ],
    [
      ["Switch#", "configure terminal"],
      ["Switch(config)#", "ip routing"],
      ["Switch(config)#", "interface vlan 10"],
      ["Switch(config-if)#", "ip address 192.168.10.1 255.255.255.0"],
      ["Switch(config-if)#", "no shutdown"],
      ["Switch(config-if)#", "interface vlan 20"],
      ["Switch(config-if)#", "ip address 192.168.20.1 255.255.255.0"],
      ["Switch(config-if)#", "no shutdown"],
      ["Switch(config-if)#", "end"],
      ["Switch#", "show ip route"],
    ],
    [
      ["C:\\>", "ping 192.168.20.10"],
      ["C:\\>", "ping 192.168.20.11"],
      ["C:\\>", "ping 192.168.10.11"],
      ["C:\\>", "tracert 192.168.20.10"],
    ],
  ],
  "roas-dhcp": [
    [
      ...enterConfig("Switch"),
      ["Switch(config)#", "vlan 10"],
      ["Switch(config-vlan)#", "vlan 20"],
      ["Switch(config-vlan)#", "exit"],
      ["Switch(config)#", "interface fastethernet0/1"],
      ["Switch(config-if)#", "switchport mode access"],
      ["Switch(config-if)#", "switchport access vlan 10"],
      ["Switch(config-if)#", "interface fastethernet0/2"],
      ["Switch(config-if)#", "switchport mode access"],
      ["Switch(config-if)#", "switchport access vlan 20"],
      ["Switch(config-if)#", "interface gigabitethernet0/1"],
      ["Switch(config-if)#", "switchport mode trunk"],
      ["Switch(config-if)#", "end"],
    ],
    [
      ...enterConfig("Router"),
      ["Router(config)#", "interface gigabitethernet0/0"],
      ["Router(config-if)#", "no shutdown"],
      ["Router(config-if)#", "interface gigabitethernet0/0.10"],
      ["Router(config-subif)#", "encapsulation dot1Q 10"],
      ["Router(config-subif)#", "interface gigabitethernet0/0.20"],
      ["Router(config-subif)#", "encapsulation dot1Q 20"],
    ],
    [
      ["Router(config)#", "interface gigabitethernet0/0.10"],
      ["Router(config-subif)#", "ip address 192.168.10.1 255.255.255.0"],
      ["Router(config-subif)#", "interface gigabitethernet0/0.20"],
      ["Router(config-subif)#", "ip address 192.168.20.1 255.255.255.0"],
      ["Router(config-subif)#", "exit"],
    ],
    [
      ["Router(config)#", "ip dhcp excluded-address 192.168.10.1 192.168.10.9"],
      ["Router(config)#", "ip dhcp excluded-address 192.168.20.1 192.168.20.9"],
      ["Router(config)#", "ip dhcp pool VLAN10"],
      ["Router(dhcp-config)#", "network 192.168.10.0 255.255.255.0"],
      ["Router(dhcp-config)#", "default-router 192.168.10.1"],
      ["Router(dhcp-config)#", "ip dhcp pool VLAN20"],
      ["Router(dhcp-config)#", "network 192.168.20.0 255.255.255.0"],
      ["Router(dhcp-config)#", "default-router 192.168.20.1"],
      ["Router(dhcp-config)#", "end"],
    ],
    [
      ["C:\\>", "ipconfig /renew"],
      ["", "— on PC1 and on PC2 —"],
      ["C:\\>", "ping <PC2's address from ipconfig>"],
      ["Router#", "show ip dhcp binding"],
    ],
  ],
  "static-routing": [
    [
      ...enterConfig("Router"),
      ["Router(config)#", "interface gigabitethernet0/0"],
      ["Router(config-if)#", "ip address 192.168.1.1 255.255.255.0"],
      ["Router(config-if)#", "no shutdown"],
      ["Router(config-if)#", "end"],
      ["", "— then on R2 —"],
      ["Router(config)#", "interface gigabitethernet0/0/0"],
      ["Router(config-if)#", "ip address 192.168.2.1 255.255.255.0"],
      ["Router(config-if)#", "no shutdown"],
    ],
    [
      ["Router(config)#", "interface gigabitethernet0/1"],
      ["Router(config-if)#", "ip address 10.0.0.1 255.255.255.252"],
      ["Router(config-if)#", "no shutdown"],
      ["", "— then on R2 —"],
      ["Router(config)#", "interface gigabitethernet0/0/1"],
      ["Router(config-if)#", "ip address 10.0.0.2 255.255.255.252"],
      ["Router(config-if)#", "no shutdown"],
    ],
    [
      ["Router(config)#", "ip route 192.168.2.0 255.255.255.0 10.0.0.2"],
      ["", "— then on R2 —"],
      ["Router(config)#", "ip route 192.168.1.0 255.255.255.0 10.0.0.1"],
      ["Router#", "show ip route"],
    ],
    [
      ["C:\\>", "ping 192.168.2.10"],
      ["C:\\>", "tracert 192.168.2.10"],
    ],
    [
      ["", "— on R2 —"],
      ["Router(config)#", "no ip route 192.168.1.0 255.255.255.0 10.0.0.1"],
      ["Router(config)#", "ip route 0.0.0.0 0.0.0.0 10.0.0.1"],
      ["Router#", "show ip route"],
      ["C:\\>", "ping 192.168.2.10"],
    ],
  ],
  "routed-uplink": [
    [
      ...enterConfig("Switch"),
      ["Switch(config)#", "interface gigabitethernet1/0/24"],
      ["Switch(config-if)#", "no switchport"],
      ["Switch(config-if)#", "ip address 10.1.1.2 255.255.255.252"],
      ["Switch(config-if)#", "end"],
      ["", "— then on EDGE —"],
      ...enterConfig("Router"),
      ["Router(config)#", "interface gigabitethernet0/0/0"],
      ["Router(config-if)#", "ip address 10.1.1.1 255.255.255.252"],
      ["Router(config-if)#", "no shutdown"],
    ],
    [
      ["Router(config)#", "interface loopback 0"],
      ["Router(config-if)#", "ip address 8.8.8.8 255.255.255.255"],
      ["Router(config-if)#", "exit"],
    ],
    [
      ["Switch#", "configure terminal"],
      ["Switch(config)#", "vlan 10"],
      ["Switch(config-vlan)#", "exit"],
      ["Switch(config)#", "interface gigabitethernet1/0/1"],
      ["Switch(config-if)#", "switchport mode access"],
      ["Switch(config-if)#", "switchport access vlan 10"],
      ["Switch(config-if)#", "interface vlan 10"],
      ["Switch(config-if)#", "ip address 172.16.10.1 255.255.255.0"],
      ["Switch(config-if)#", "exit"],
      ["Switch(config)#", "ip routing"],
    ],
    [
      ["Switch(config)#", "ip route 0.0.0.0 0.0.0.0 10.1.1.1"],
      ["", "— then on EDGE —"],
      ["Router(config)#", "ip route 172.16.10.0 255.255.255.0 10.1.1.2"],
    ],
    [
      ["C:\\>", "ping 8.8.8.8"],
      ["C:\\>", "tracert 8.8.8.8"],
    ],
  ],
  "port-security": [
    [
      ...enterConfig("SW1"),
      ["SW1(config)#", "interface range fastethernet0/1 - 2"],
      ["SW1(config-if-range)#", "switchport mode access"],
      ["SW1(config-if-range)#", "switchport port-security"],
      ["SW1(config-if-range)#", "switchport port-security maximum 1"],
      ["SW1(config-if-range)#", "switchport port-security mac-address sticky"],
      ["SW1(config-if-range)#", "switchport port-security violation restrict"],
      ["SW1(config-if-range)#", "end"],
    ],
    [
      ["", "— on PC1, then PC2 —"],
      ["C:\\>", "ping 192.168.1.2"],
      ["", "— on SW1 —"],
      ["SW1#", "show port-security interface fastethernet0/1"],
      ["SW1#", "show port-security address"],
    ],
    [
      ["", "— on PC3 —"],
      ["C:\\>", "ping 192.168.1.2"],
      ["", "— on SW1 —"],
      ["SW1#", "show interfaces status"],
      ["SW1#", "show port-security interface fastethernet0/3"],
    ],
    [
      ["SW1#", "configure terminal"],
      ["SW1(config)#", "interface fastethernet0/3"],
      ["SW1(config-if)#", "no switchport port-security mac-address sticky 0011.2233.4455"],
      ["SW1(config-if)#", "shutdown"],
      ["SW1(config-if)#", "no shutdown"],
      ["SW1(config-if)#", "end"],
      ["", "— on PC3 —"],
      ["C:\\>", "ping 192.168.1.2"],
    ],
    [["SW1#", "copy running-config startup-config"]],
  ],
};

for (const lab of LABS) {
  lab.tasks.forEach((task, index) => {
    task.hint = HINTS[lab.id]?.[index];
  });
}

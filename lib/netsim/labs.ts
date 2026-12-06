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
  bundled,
  stpRootIs,
  stpPriorityIs,
  stpRole,
  rapidPvst,
  edgeGuarded,
  hsrp,
  ospfRid,
  ospfFull,
  ospfPassive,
  ospfRoute,
  trunk,
  vlan,
  vlanNamed,
  ran,
  ipv6Routing,
  ipv6Addr,
  ipv6LinkLocal,
  reaches6,
  duplexOk,
  voiceVlan,
  nativeVlan,
  allowedExactly,
  cdpDisabledOn,
  cdpRunOff,
  lldpRunning,
  stpGuard,
  errDisabled,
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
  {
    id: "etherchannel-lacp",
    title: "EtherChannel with LACP",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Medium",
    minutes: 30,
    summary: "Bundle two uplinks into one LACP port-channel, trunk it and keep VLAN 10 working across both switches.",
    scenario:
      "SW1 and SW2 are joined by two cables (Fa0/23 and Fa0/24). Right now spanning tree blocks one of them, so half the bandwidth is wasted. Bundle them into Port-channel 1 with LACP so both links forward, then trunk the bundle so VLAN 10 users on each switch can talk.",
    flagWord: "lacp_bundle",
    tasks: [
      {
        title: "Create VLAN 10 for the users",
        detail: "On both switches create VLAN 10 and put Fa0/1 (the PC port) in it as an access port.",
        check: all(vlan("sw1", 10), vlan("sw2", 10), accessPort("sw1", "FastEthernet0/1", 10), accessPort("sw2", "FastEthernet0/1", 10)),
      },
      {
        title: "Bundle the uplinks with LACP",
        detail: "Put Fa0/23 and Fa0/24 into channel-group 1. Use mode active on SW1 and mode passive on SW2. Both ports must show (P) in show etherchannel summary.",
        check: all(bundled("sw1", 1, 2, "LACP"), bundled("sw2", 1, 2, "LACP")),
      },
      {
        title: "Trunk the port-channel",
        detail: "Configure interface Port-channel 1 on both switches as a static 802.1Q trunk. Settings on the port-channel are copied to its member ports.",
        check: all(trunk("sw1", "Port-channel1"), trunk("sw2", "Port-channel1"), bundled("sw1", 1, 2), bundled("sw2", 1, 2)),
      },
      {
        title: "One logical link for spanning tree",
        detail: "Spanning tree now sees Po1 as a single port, so nothing is blocked between the switches. Check with show spanning-tree vlan 10.",
        check: all(
          (t) => !!t.devices.sw1.stp?.[10]?.ports["Port-channel1"] && !!t.devices.sw2.stp?.[10]?.ports["Port-channel1"],
          (t) => [t.devices.sw1, t.devices.sw2].every((dev) => Object.values(dev.stp?.[10]?.ports ?? {}).every((port) => port.state === "FWD"))
        ),
      },
      {
        title: "Verify end to end",
        detail: "PC1 (192.168.10.11) must reach PC2 (192.168.10.12) across the bundle.",
        check: reaches("pc1", "192.168.10.12"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.11", "192.168.10.1"),
      pc("pc2", "PC2", "192.168.10.12", "192.168.10.1"),
      { id: "sw1", label: "SW1", model: "2960", preset: ["hostname SW1"] },
      { id: "sw2", label: "SW2", model: "2960", preset: ["hostname SW2"] },
    ],
    links: [
      ["sw1", "FastEthernet0/23", "sw2", "FastEthernet0/23"],
      ["sw1", "FastEthernet0/24", "sw2", "FastEthernet0/24"],
      ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "sw2", "FastEthernet0/1"],
    ],
    start: "sw1",
  },
  {
    id: "stp-root",
    title: "Spanning tree root bridge election",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Medium",
    minutes: 35,
    summary: "Control which switch becomes root, predict the blocked port and protect the edge with PortFast and BPDU guard.",
    scenario:
      "Three switches are cabled in a triangle with trunks between them. Right now spanning tree picked its root by lowest MAC address, which happens to be an access switch. SW3 is the distribution switch, so make it root for every VLAN, make SW2 the backup root, move to Rapid PVST+ and harden the PC ports.",
    flagWord: "root_bridge",
    tasks: [
      {
        title: "Make SW3 the root bridge",
        detail: "SW3 must be the root for VLANs 1, 10 and 20. Use spanning-tree vlan ... root primary (or set priority 24576).",
        check: all(...[1, 10, 20].flatMap((v) => ["sw1", "sw2", "sw3"].map((id) => stpRootIs(id, v, "sw3")))),
      },
      {
        title: "Make SW2 the backup root",
        detail: "Give SW2 bridge priority 28672 for VLANs 1, 10 and 20 (spanning-tree vlan ... root secondary).",
        check: all(stpPriorityIs("sw2", 1, 28672), stpPriorityIs("sw2", 10, 28672), stpPriorityIs("sw2", 20, 28672)),
      },
      {
        title: "Find the blocked port",
        detail: "With SW3 as root, SW1 and SW2 both reach it at cost 4. On the SW1–SW2 link the switch with the lower bridge ID wins, so SW1 Gi0/1 must be the Alternate (blocking) port for VLAN 10. Confirm with show spanning-tree vlan 10.",
        check: all(stpRole("sw1", "GigabitEthernet0/1", 10, "Altn"), stpRole("sw2", "GigabitEthernet0/1", 10, "Desg"), stpRole("sw1", "GigabitEthernet0/2", 10, "Root")),
      },
      {
        title: "Run Rapid PVST+",
        detail: "Change the spanning tree mode to rapid-pvst on all three switches.",
        check: all(rapidPvst("sw1"), rapidPvst("sw2"), rapidPvst("sw3")),
      },
      {
        title: "Protect the edge",
        detail: "Enable PortFast and BPDU guard on Fa0/1 of SW1 and SW2 (the PC ports). PC1 must still reach PC2.",
        check: all(edgeGuarded("sw1", "FastEthernet0/1"), edgeGuarded("sw2", "FastEthernet0/1"), reaches("pc1", "192.168.10.12")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.11", "192.168.10.1"),
      pc("pc2", "PC2", "192.168.10.12", "192.168.10.1"),
      ...(["sw1", "sw2", "sw3"] as const).map((id) => ({
        id,
        label: id.toUpperCase(),
        model: "2960" as const,
        preset: [
          `hostname ${id.toUpperCase()}`,
          "vlan 10",
          "name USERS",
          "vlan 20",
          "name VOICE",
          "exit",
          "interface range gigabitethernet0/1 - 2",
          "switchport mode trunk",
          ...(id === "sw3" ? [] : ["interface fastethernet0/1", "switchport mode access", "switchport access vlan 10"]),
        ],
      })),
    ],
    links: [
      ["sw1", "GigabitEthernet0/1", "sw2", "GigabitEthernet0/1"],
      ["sw1", "GigabitEthernet0/2", "sw3", "GigabitEthernet0/1"],
      ["sw2", "GigabitEthernet0/2", "sw3", "GigabitEthernet0/2"],
      ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "sw2", "FastEthernet0/1"],
    ],
    start: "sw3",
  },
  {
    id: "hsrp-gateway",
    title: "First-hop redundancy with HSRP",
    level: "CCNP",
    topic: "Routing",
    difficulty: "Medium",
    minutes: 30,
    summary: "Give the LAN a virtual default gateway shared by two routers, make R1 active and prove R2 takes over.",
    scenario:
      "PCs on 192.168.1.0/24 use 192.168.1.254 as their gateway, but no device owns that address yet. R1 and R2 both connect to the LAN switch. Configure HSRP group 1 so the gateway survives a router failure, with R1 as the preferred active router.",
    flagWord: "hsrp_vip",
    tasks: [
      {
        title: "Address the routers",
        detail: "R1 Gi0/0 is 192.168.1.1/24 and R2 Gi0/0 is 192.168.1.2/24. Both must be up.",
        check: all(
          ifaceIp("r1", "GigabitEthernet0/0", "192.168.1.1", MASK24),
          ifaceIp("r2", "GigabitEthernet0/0", "192.168.1.2", MASK24),
          ifaceUp("r1", "GigabitEthernet0/0"),
          ifaceUp("r2", "GigabitEthernet0/0")
        ),
      },
      {
        title: "Create HSRP group 1",
        detail: "On both routers' Gi0/0 configure HSRP group 1 with virtual IP 192.168.1.254.",
        check: all(hsrp("r1", "GigabitEthernet0/0", 1, { ip: "192.168.1.254" }), hsrp("r2", "GigabitEthernet0/0", 1, { ip: "192.168.1.254" })),
      },
      {
        title: "Make R1 the active router",
        detail: "Give R1 priority 110 and enable preempt so it takes the active role (and takes it back after a failure). Without preempt a higher priority router just waits.",
        check: all(hsrp("r1", "GigabitEthernet0/0", 1, { priority: 110, preempt: true, state: "Active" }), hsrp("r2", "GigabitEthernet0/0", 1, { state: "Standby" })),
      },
      {
        title: "Use the virtual gateway",
        detail: "PC1 must reach its gateway 192.168.1.254. Optional: shut R1 Gi0/0, watch R2 go active and ping again, then bring R1 back.",
        check: all(reaches("pc1", "192.168.1.254"), hsrp("r1", "GigabitEthernet0/0", 1, { state: "Active" })),
      },
      {
        title: "Save both routers",
        detail: "Save the running configuration on R1 and R2.",
        check: all(saved("r1"), saved("r2")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.254"),
      { id: "r1", label: "R1", model: "2911", preset: ["hostname R1"] },
      { id: "r2", label: "R2", model: "2911", preset: ["hostname R2"] },
      { id: "sw1", label: "SW1", model: "2960", preset: ["hostname SW1"] },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "sw1", "GigabitEthernet0/1"],
      ["r2", "GigabitEthernet0/0", "sw1", "GigabitEthernet0/2"],
      ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
    ],
    start: "r1",
  },
  {
    id: "ospf-area0",
    title: "Single-area OSPF with a default route",
    level: "CCNA",
    topic: "Routing",
    difficulty: "Hard",
    minutes: 40,
    summary: "Bring up OSPF on three routers, form adjacencies, silence the LANs and advertise a default route.",
    scenario:
      "Three routers in a line are already addressed: R1 (LAN 192.168.1.0/24) – R2 – R3 (LAN 192.168.3.0/24). R3 also holds the internet edge (8.8.8.8 is on R3's Loopback1, with a default route pointing at it). Run OSPF process 1 in area 0 so every network is reachable and the default route reaches R1.",
    flagWord: "ospf_full",
    tasks: [
      {
        title: "Start OSPF with fixed router IDs",
        detail: "Create OSPF process 1 on each router with router-id 1.1.1.1 (R1), 2.2.2.2 (R2) and 3.3.3.3 (R3).",
        check: all(ospfRid("r1", "1.1.1.1"), ospfRid("r2", "2.2.2.2"), ospfRid("r3", "3.3.3.3")),
      },
      {
        title: "Form the adjacencies",
        detail: "Advertise every connected network (not Loopback1 on R3) in area 0. R2 must have two FULL neighbours: check show ip ospf neighbor.",
        check: all(ospfFull("r2", 2), ospfFull("r1", 1), ospfFull("r3", 1)),
      },
      {
        title: "Silence the LANs",
        detail: "Make Gi0/0 on R1 and R3 passive interfaces. No routers live there, so hellos are wasted (and a security risk).",
        check: all(ospfPassive("r1", "GigabitEthernet0/0"), ospfPassive("r3", "GigabitEthernet0/0"), ospfRoute("r1", "192.168.3.0", 24, "O")),
      },
      {
        title: "Advertise the default route",
        detail: "On R3 use default-information originate. R1 should learn an O*E2 0.0.0.0/0 route.",
        check: ospfRoute("r1", "0.0.0.0", 0, "O*E2"),
      },
      {
        title: "Verify end to end",
        detail: "PC1 must reach PC3 (192.168.3.10) and the internet (8.8.8.8).",
        check: all(reaches("pc1", "192.168.3.10"), reaches("pc1", "8.8.8.8")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      pc("pc3", "PC3", "192.168.3.10", "192.168.3.1"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: [
          "hostname R1",
          "interface gigabitethernet0/0",
          "ip address 192.168.1.1 255.255.255.0",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.0.12.1 255.255.255.252",
          "no shutdown",
          "interface loopback0",
          "ip address 1.1.1.1 255.255.255.255",
        ],
      },
      {
        id: "r2",
        label: "R2",
        model: "4331",
        preset: [
          "hostname R2",
          "interface gigabitethernet0/0/0",
          "ip address 10.0.12.2 255.255.255.252",
          "no shutdown",
          "interface gigabitethernet0/0/1",
          "ip address 10.0.23.1 255.255.255.252",
          "no shutdown",
          "interface loopback0",
          "ip address 2.2.2.2 255.255.255.255",
        ],
      },
      {
        id: "r3",
        label: "R3",
        model: "2911",
        preset: [
          "hostname R3",
          "interface gigabitethernet0/0",
          "ip address 192.168.3.1 255.255.255.0",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.0.23.2 255.255.255.252",
          "no shutdown",
          "interface loopback0",
          "ip address 3.3.3.3 255.255.255.255",
          "interface loopback1",
          "description INTERNET",
          "ip address 8.8.8.8 255.255.255.255",
          "exit",
          "ip route 0.0.0.0 0.0.0.0 Loopback1",
        ],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/0/0"],
      ["r2", "GigabitEthernet0/0/1", "r3", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/0"],
      ["pc3", "FastEthernet0", "r3", "GigabitEthernet0/0"],
    ],
    start: "r1",
  },
  {
    id: "network-tour",
    title: "Explore your first network",
    level: "CCNA",
    topic: "Fundamentals",
    difficulty: "Easy",
    minutes: 15,
    summary: "Two PCs, a switch and a router that are already working. Look around with real commands.",
    scenario:
      "You have just joined the IT team at a small office. The network is already set up and working: two PCs, a Catalyst 2960 switch and a Cisco 2911 router on 192.168.10.0/24. Before you change anything, take a guided tour: check a PC's settings, test connectivity, and see what the switch and router know about the network.",
    flagWord: "first_look",
    tasks: [
      {
        title: "Check PC1's IP settings",
        detail: "On PC1, run ipconfig and find its IPv4 address, subnet mask and default gateway.",
        check: ran("pc1", /^ipconfig/),
      },
      {
        title: "Test the LAN",
        detail: "From PC1, ping PC2 (192.168.10.12) and the router R1 (192.168.10.1).",
        check: all(ran("pc1", /^ping .*192\.168\.10\.12$/), ran("pc1", /^ping .*192\.168\.10\.1$/)),
      },
      {
        title: "Read the switch's MAC address table",
        detail: "On S1, enter privileged EXEC mode and run show mac address-table. Find which port each device is connected to.",
        check: ran("s1", /^show mac address-table/),
      },
      {
        title: "Discover neighbors with CDP",
        detail: "On S1, run show cdp neighbors to see which Cisco device is connected to the switch, and on which ports.",
        check: ran("s1", /^show cdp neighbors/),
      },
      {
        title: "Check the router's interfaces",
        detail: "On R1, enter privileged EXEC mode and run show ip interface brief. Which interface is up, and what is its address?",
        check: ran("r1", /^show ip interface brief/),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.11", "192.168.10.1"),
      pc("pc2", "PC2", "192.168.10.12", "192.168.10.1"),
      {
        id: "s1",
        label: "S1",
        model: "2960",
        preset: ["hostname S1", "interface vlan 1", "ip address 192.168.10.2 255.255.255.0", "no shutdown", "exit", "ip default-gateway 192.168.10.1"],
      },
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: ["hostname R1", "interface GigabitEthernet0/0", "ip address 192.168.10.1 255.255.255.0", "no shutdown"],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
    ],
    start: "pc1",
  },
  {
    id: "mac-learning",
    title: "How a switch learns MAC addresses",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Easy",
    minutes: 15,
    summary: "Watch a switch's MAC address table fill up, then clear it and see it learn again.",
    scenario:
      "Switch S1 has just been powered on, so its MAC address table is empty. Three PCs and a router are connected to it on 192.168.20.0/24. Generate traffic and watch how the switch learns where each device is, then clear the table and watch it learn again.",
    flagWord: "mac_learner",
    tasks: [
      {
        title: "Look at the empty table",
        detail: "On S1, enter privileged EXEC mode and run show mac address-table. Nothing has sent a frame yet, so the table is empty.",
        check: ran("s1", /^show mac address-table/),
      },
      {
        title: "Generate traffic",
        detail: "From PC1, ping PC2 (192.168.20.12). The switch learns MAC addresses from the frames this creates.",
        check: ran("pc1", /^ping .*192\.168\.20\.12$/),
      },
      {
        title: "Count what the switch learned",
        detail: "On S1, run show mac address-table count to see how many dynamic addresses the switch has learned in VLAN 1.",
        check: ran("s1", /^show mac address-table count$/),
      },
      {
        title: "Clear the table and relearn",
        detail: "On S1, run clear mac address-table dynamic. Then from PC1, ping PC3 (192.168.20.13) and look at the table again.",
        check: all(ran("s1", /^clear mac address-table dynamic$/), ran("pc1", /^ping .*192\.168\.20\.13$/)),
      },
      {
        title: "Check the aging timer",
        detail: "On S1, run show mac address-table aging-time to see how long an unused entry stays in the table.",
        check: ran("s1", /^show mac address-table aging-time$/),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.20.11", "192.168.20.1"),
      pc("pc2", "PC2", "192.168.20.12", "192.168.20.1"),
      pc("pc3", "PC3", "192.168.20.13", "192.168.20.1"),
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      { id: "r1", label: "R1", model: "2911", preset: ["hostname R1", "interface GigabitEthernet0/0", "ip address 192.168.20.1 255.255.255.0", "no shutdown"] },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
      ["pc3", "FastEthernet0", "s1", "FastEthernet0/3"],
    ],
    start: "s1",
  },
  {
    id: "arp-explorer",
    title: "ARP on the local network and beyond",
    level: "CCNA",
    topic: "Fundamentals",
    difficulty: "Easy",
    minutes: 15,
    summary: "See which MAC address a PC resolves for a local neighbor, and which one it resolves for a remote server.",
    scenario:
      "PC1 and PC2 share the LAN 192.168.30.0/24. A server sits on a different network, 10.0.0.0/24, behind router R1. Use ARP to discover how PC1 finds the MAC address it needs, both for a local neighbor and for the remote server.",
    flagWord: "who_has",
    tasks: [
      {
        title: "Check the empty ARP cache",
        detail: "On PC1, run arp -a. PC1 hasn't talked to anyone yet, so its ARP cache is empty.",
        check: ran("pc1", /^arp -a$/),
      },
      {
        title: "Resolve a local neighbor",
        detail: "From PC1, ping PC2 (192.168.30.12), then run arp -a again. PC1 now knows PC2's MAC address.",
        check: ran("pc1", /^ping .*192\.168\.30\.12$/),
      },
      {
        title: "Reach the remote server",
        detail: "From PC1, ping the server (10.0.0.100), then run arp -a. Notice which IP address PC1 resolved this time.",
        check: ran("pc1", /^ping .*10\.0\.0\.100$/),
      },
      {
        title: "See the router's ARP table",
        detail: "On R1, enter privileged EXEC mode and run show ip arp. The router has an entry on each of its networks.",
        check: ran("r1", /^show (ip )?arp$/),
      },
      {
        title: "Clear the cache",
        detail: "On PC1, run arp -d to delete the ARP cache, then run arp -a to confirm it is empty again.",
        check: ran("pc1", /^arp -d/),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.30.11", "192.168.30.1"),
      pc("pc2", "PC2", "192.168.30.12", "192.168.30.1"),
      pc("srv", "Server", "10.0.0.100", "10.0.0.1"),
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: [
          "hostname R1",
          "interface GigabitEthernet0/0",
          "ip address 192.168.30.1 255.255.255.0",
          "no shutdown",
          "interface GigabitEthernet0/1",
          "ip address 10.0.0.1 255.255.255.0",
          "no shutdown",
        ],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
      ["srv", "FastEthernet0", "r1", "GigabitEthernet0/1"],
    ],
    start: "pc1",
  },
  {
    id: "ipv6-addressing",
    title: "IPv6 addressing on a router",
    level: "CCNA",
    topic: "Fundamentals",
    difficulty: "Easy",
    minutes: 20,
    summary: "Turn on IPv6 routing, address two LANs (one manually, one with EUI-64), and watch the PCs configure themselves with SLAAC.",
    scenario:
      "The office is adding IPv6. Router R1 connects two LANs: 2001:db8:acad:1::/64 on G0/0 (behind S1) and 2001:db8:acad:2::/64 on G0/1 (behind S2). The PCs are IPv6-only and already set to obtain their addresses automatically, so as soon as R1 starts sending router advertisements they will build their own addresses with SLAAC.",
    flagWord: "dual_stack",
    tasks: [
      {
        title: "Turn on IPv6 routing",
        detail: "On R1, enable IPv6 unicast routing so the router forwards IPv6 packets and sends router advertisements.",
        check: ipv6Routing("r1"),
      },
      {
        title: "Address the first LAN manually",
        detail: "Give R1 G0/0 the address 2001:db8:acad:1::1/64 and bring the interface up.",
        check: all(ipv6Addr("r1", "GigabitEthernet0/0", "2001:db8:acad:1::1", 64), ifaceUp("r1", "GigabitEthernet0/0")),
      },
      {
        title: "Address the second LAN with EUI-64",
        detail: "Give R1 G0/1 an address in 2001:db8:acad:2::/64 using the eui-64 keyword, and bring it up. Run show ipv6 interface brief to see the interface ID the router built from its MAC address.",
        check: all(ipv6Addr("r1", "GigabitEthernet0/1", "2001:db8:acad:2::", 64, true), ifaceUp("r1", "GigabitEthernet0/1"), ran("r1", /^show ipv6 interface brief$/)),
      },
      {
        title: "Use an easy-to-read link-local address",
        detail: "Set the link-local address FE80::1 on both G0/0 and G0/1, so the PCs' default gateway is easy to recognise.",
        check: all(ipv6LinkLocal("r1", "GigabitEthernet0/0", "fe80::1"), ipv6LinkLocal("r1", "GigabitEthernet0/1", "fe80::1")),
      },
      {
        title: "Verify SLAAC and end-to-end IPv6",
        detail: "On PC1, run ipconfig to see the IPv6 address it built and its default gateway. Then ping PC2's IPv6 address (find it with ipconfig on PC2).",
        check: all(ran("pc1", /^ipconfig/), reaches6("pc1", "pc2"), ran("pc1", /^ping .*2001:db8:acad:2:/)),
      },
    ],
    devices: [
      pc("pc1", "PC1", "", "", ""),
      pc("pc2", "PC2", "", "", ""),
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      { id: "s2", label: "S2", model: "2960", preset: ["hostname S2"] },
      { id: "r1", label: "R1", model: "2911", preset: ["hostname R1"] },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["r1", "GigabitEthernet0/1", "s2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s2", "FastEthernet0/1"],
    ],
    start: "r1",
  },
  {
    id: "interface-troubleshoot",
    title: "Troubleshoot interface and cable problems",
    level: "CCNA",
    topic: "Fundamentals",
    difficulty: "Medium",
    minutes: 25,
    summary: "Three users are complaining. Find a disabled port, a speed mismatch and a duplex mismatch, and fix them.",
    scenario:
      "Users on 192.168.40.0/24 report problems. PC2 has no network at all, PC3 (on switch S2) can't reach anyone, and everyone says the connection to the router R1 (192.168.40.1) is slow. Someone has been changing port settings on S1. Use show commands to find each fault before you fix it.",
    flagWord: "link_doctor",
    tasks: [
      {
        title: "Survey the switch ports",
        detail: "On S1, run show interfaces status and look at the Status, Duplex and Speed columns for every connected port.",
        check: ran("s1", /^show interfaces status$/),
      },
      {
        title: "Bring PC2 back online",
        detail: "PC2 is on S1 Fa0/2. Find out why that port is down and fix it.",
        check: ifaceUp("s1", "FastEthernet0/2"),
      },
      {
        title: "Fix the link to S2",
        detail: "The uplink between S1 G0/2 and S2 G0/1 is down even though the cable is fine. Compare the speed settings on both ends and fix the mismatch.",
        check: all(ifaceUp("s1", "GigabitEthernet0/2"), ifaceUp("s2", "GigabitEthernet0/1")),
      },
      {
        title: "Fix the slow link to R1",
        detail: "Run show interfaces g0/1 on S1 and show interfaces g0/0 on R1. Compare the duplex on each end and the error counters, then fix the duplex mismatch.",
        check: all(duplexOk("s1", "GigabitEthernet0/1"), ran("r1", /^show interfaces GigabitEthernet0\/0$/)),
      },
      {
        title: "Verify every user",
        detail: "From PC1, ping R1 (192.168.40.1), PC2 (192.168.40.12) and PC3 (192.168.40.13).",
        check: all(reaches("pc1", "192.168.40.1"), reaches("pc1", "192.168.40.12"), reaches("pc1", "192.168.40.13")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.40.11", "192.168.40.1"),
      pc("pc2", "PC2", "192.168.40.12", "192.168.40.1"),
      pc("pc3", "PC3", "192.168.40.13", "192.168.40.1"),
      {
        id: "s1",
        label: "S1",
        model: "2960",
        preset: [
          "hostname S1",
          "interface FastEthernet0/2",
          "shutdown",
          "interface GigabitEthernet0/1",
          "speed 100",
          "duplex full",
          "interface GigabitEthernet0/2",
          "speed 100",
        ],
      },
      { id: "s2", label: "S2", model: "2960", preset: ["hostname S2", "interface GigabitEthernet0/1", "speed 1000"] },
      { id: "r1", label: "R1", model: "2911", preset: ["hostname R1", "interface GigabitEthernet0/0", "ip address 192.168.40.1 255.255.255.0", "no shutdown"] },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["s1", "GigabitEthernet0/2", "s2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
      ["pc3", "FastEthernet0", "s2", "FastEthernet0/1"],
    ],
    start: "s1",
  },
  {
    id: "vlans-trunks",
    title: "VLANs and 802.1Q trunks across two switches",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Easy",
    minutes: 25,
    summary: "Create data and voice VLANs on two switches, assign access ports, and join the switches with a trunk that uses a dedicated native VLAN.",
    scenario:
      "Sales (VLAN 10, 192.168.10.0/24) and Engineering (VLAN 20, 192.168.20.0/24) have staff on both floors. S1 is on the first floor and S2 on the second, joined by G0/1. PC1 also has an IP phone, which needs voice VLAN 150. Security policy says the trunk's native VLAN must be an unused VLAN 99, and the trunk must carry only the VLANs that are needed.",
    flagWord: "tagged_up",
    tasks: [
      {
        title: "Create and name the VLANs",
        detail: "On both S1 and S2, create VLAN 10 named SALES, VLAN 20 named ENGINEERING and VLAN 99 named NATIVE.",
        check: all(
          vlanNamed("s1", 10, "SALES"), vlanNamed("s1", 20, "ENGINEERING"), vlanNamed("s1", 99, "NATIVE"),
          vlanNamed("s2", 10, "SALES"), vlanNamed("s2", 20, "ENGINEERING"), vlanNamed("s2", 99, "NATIVE")
        ),
      },
      {
        title: "Assign the access ports",
        detail: "On each switch, make Fa0/1 a static access port in VLAN 10 and Fa0/2 a static access port in VLAN 20.",
        check: all(
          accessPort("s1", "FastEthernet0/1", 10), accessPort("s1", "FastEthernet0/2", 20),
          accessPort("s2", "FastEthernet0/1", 10), accessPort("s2", "FastEthernet0/2", 20)
        ),
      },
      {
        title: "Add the voice VLAN",
        detail: "PC1's desk has an IP phone between the PC and S1 Fa0/1. Configure voice VLAN 150 on that port, then check it with show interfaces fa0/1 switchport.",
        check: all(voiceVlan("s1", "FastEthernet0/1", 150), ran("s1", /^show interfaces FastEthernet0\/1 switchport$/)),
      },
      {
        title: "Build the trunk",
        detail: "Make G0/1 on both switches a static 802.1Q trunk with native VLAN 99, allowing only VLANs 10, 20, 99 and 150.",
        check: all(
          trunk("s1", "GigabitEthernet0/1"), trunk("s2", "GigabitEthernet0/1"),
          nativeVlan("s1", "GigabitEthernet0/1", 99), nativeVlan("s2", "GigabitEthernet0/1", 99),
          allowedExactly("s1", "GigabitEthernet0/1", [10, 20, 99, 150]), allowedExactly("s2", "GigabitEthernet0/1", [10, 20, 99, 150])
        ),
      },
      {
        title: "Verify across the trunk",
        detail: "Run show interfaces trunk on S1. Then from PC1 ping PC3 (192.168.10.13), and from PC2 ping PC4 (192.168.20.14).",
        check: all(ran("s1", /^show interfaces trunk$/), reaches("pc1", "192.168.10.13"), reaches("pc2", "192.168.20.14")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.11", "192.168.10.1"),
      pc("pc2", "PC2", "192.168.20.12", "192.168.20.1"),
      pc("pc3", "PC3", "192.168.10.13", "192.168.10.1"),
      pc("pc4", "PC4", "192.168.20.14", "192.168.20.1"),
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      { id: "s2", label: "S2", model: "2960", preset: ["hostname S2"] },
    ],
    links: [
      ["s1", "GigabitEthernet0/1", "s2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
      ["pc3", "FastEthernet0", "s2", "FastEthernet0/1"],
      ["pc4", "FastEthernet0", "s2", "FastEthernet0/2"],
    ],
    start: "s1",
  },
  {
    id: "discovery-protocols",
    title: "Map the network with CDP and LLDP",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Easy",
    minutes: 20,
    summary: "Discover neighbors with CDP, limit where CDP is sent, then turn on the open-standard LLDP.",
    scenario:
      "You have inherited a network with no diagram. Router R1 connects to switch S1, which connects to switch S2, which serves PC1. The new monitoring system only understands LLDP, and the security team wants discovery protocols turned off where they aren't needed: on user ports and on the router, which will soon face the internet.",
    flagWord: "who_is_there",
    tasks: [
      {
        title: "Map the neighbors with CDP",
        detail: "On S1, run show cdp neighbors, then show cdp neighbors detail to find R1's IP address and IOS version.",
        check: all(ran("s1", /^show cdp neighbors$/), ran("s1", /^show cdp neighbors detail$/)),
      },
      {
        title: "Stop CDP on the user port",
        detail: "On S2, disable CDP on Fa0/1 only, the port that connects to PC1.",
        check: cdpDisabledOn("s2", "FastEthernet0/1"),
      },
      {
        title: "Turn on LLDP everywhere",
        detail: "Enable LLDP globally on R1, S1 and S2.",
        check: all(lldpRunning("r1"), lldpRunning("s1"), lldpRunning("s2")),
      },
      {
        title: "Check the LLDP neighbors",
        detail: "On S1, run show lldp neighbors. You should see both R1 and S2.",
        check: all(ran("s1", /^show lldp neighbors/), lldpRunning("r1"), lldpRunning("s2")),
      },
      {
        title: "Turn CDP off on the router",
        detail: "R1 will face the internet, so disable CDP globally on R1 and confirm with show cdp.",
        check: all(cdpRunOff("r1"), ran("r1", /^show cdp$/)),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.50.11", "192.168.50.1"),
      {
        id: "s1",
        label: "S1",
        model: "2960",
        preset: ["hostname S1", "interface vlan 1", "ip address 192.168.50.2 255.255.255.0", "no shutdown", "exit", "ip default-gateway 192.168.50.1"],
      },
      {
        id: "s2",
        label: "S2",
        model: "2960",
        preset: ["hostname S2", "interface vlan 1", "ip address 192.168.50.3 255.255.255.0", "no shutdown", "exit", "ip default-gateway 192.168.50.1"],
      },
      { id: "r1", label: "R1", model: "2911", preset: ["hostname R1", "interface GigabitEthernet0/0", "ip address 192.168.50.1 255.255.255.0", "no shutdown"] },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["s1", "GigabitEthernet0/2", "s2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s2", "FastEthernet0/1"],
    ],
    start: "s1",
  },
  {
    id: "stp-guards",
    title: "Protect spanning tree from a rogue switch",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Medium",
    minutes: 25,
    summary: "A switch plugged into a desk port has taken over as root bridge. Contain it with root guard, then shut it out with PortFast and BPDU guard.",
    scenario:
      "S1 is the distribution switch and should always be the root bridge (priority 4096). S2 is an access switch for PC1 and PC2. Someone has plugged a small switch, ROGUE, into the desk port S2 Fa0/24, and it has priority 0, so it has become the root bridge for VLAN 1. Traffic between floors now flows through a cheap switch under someone's desk.",
    flagWord: "root_guardian",
    tasks: [
      {
        title: "Find the problem",
        detail: "On S1, run show spanning-tree. Is S1 still the root bridge? Which port is now its root port?",
        check: ran("s1", /^show spanning-tree$/),
      },
      {
        title: "Put root guard on the downlink",
        detail: "A superior BPDU should never arrive on S1's downlink to the access layer. Enable root guard on S1 G0/1.",
        check: stpGuard("s1", "GigabitEthernet0/1", "root"),
      },
      {
        title: "See root guard at work",
        detail: "On S1, run show spanning-tree inconsistentports and show spanning-tree. G0/1 is now blocked as root-inconsistent and S1 is root again.",
        check: ran("s1", /^show spanning-tree inconsistentports$/),
      },
      {
        title: "Shut the rogue switch out",
        detail: "On S2, enable PortFast and BPDU guard on the user ports Fa0/1, Fa0/2 and Fa0/24. The port to ROGUE should go err-disabled.",
        check: all(edgeGuarded("s2", "FastEthernet0/1"), edgeGuarded("s2", "FastEthernet0/2"), edgeGuarded("s2", "FastEthernet0/24"), errDisabled("s2", "FastEthernet0/24")),
      },
      {
        title: "Confirm the network has healed",
        detail: "With the rogue switch gone, root guard lets G0/1 forward again by itself. Check with show spanning-tree on S2 that S1 is the root bridge, then ping PC2 (192.168.60.12) from PC1.",
        check: all(stpRootIs("s2", 1, "s1"), ran("s2", /^show spanning-tree/), reaches("pc1", "192.168.60.12")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.60.11", "192.168.60.1"),
      pc("pc2", "PC2", "192.168.60.12", "192.168.60.1"),
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1", "spanning-tree vlan 1 priority 4096"] },
      { id: "s2", label: "S2", model: "2960", preset: ["hostname S2"] },
      { id: "rogue", label: "ROGUE", model: "2960", preset: ["hostname ROGUE", "spanning-tree vlan 1 priority 0"] },
    ],
    links: [
      ["s1", "GigabitEthernet0/1", "s2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s2", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s2", "FastEthernet0/2"],
      ["rogue", "GigabitEthernet0/1", "s2", "FastEthernet0/24"],
    ],
    start: "s1",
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
  "ipv6-addressing": [
    [...enterConfig("R1"), ["R1(config)#", "ipv6 unicast-routing"]],
    [
      ["R1(config)#", "interface g0/0"],
      ["R1(config-if)#", "ipv6 address 2001:db8:acad:1::1/64"],
      ["R1(config-if)#", "no shutdown"],
    ],
    [
      ["R1(config-if)#", "interface g0/1"],
      ["R1(config-if)#", "ipv6 address 2001:db8:acad:2::/64 eui-64"],
      ["R1(config-if)#", "no shutdown"],
      ["R1(config-if)#", "do show ipv6 interface brief"],
    ],
    [
      ["R1(config-if)#", "interface g0/0"],
      ["R1(config-if)#", "ipv6 address fe80::1 link-local"],
      ["R1(config-if)#", "interface g0/1"],
      ["R1(config-if)#", "ipv6 address fe80::1 link-local"],
    ],
    [
      ["C:\\>", "ipconfig"],
      ["", "— on PC2, run ipconfig and note its IPv6 address —"],
      ["C:\\>", "ping 2001:db8:acad:2:..."],
    ],
  ],
  "interface-troubleshoot": [
    [
      ["S1>", "enable"],
      ["S1#", "show interfaces status"],
    ],
    [
      ["S1#", "configure terminal"],
      ["S1(config)#", "interface fa0/2"],
      ["S1(config-if)#", "no shutdown"],
    ],
    [
      ["S1(config-if)#", "interface g0/2"],
      ["S1(config-if)#", "no speed"],
      ["", "— on S2 —"],
      ["S2(config)#", "interface g0/1"],
      ["S2(config-if)#", "no speed"],
    ],
    [
      ["S1#", "show interfaces g0/1"],
      ["R1#", "show interfaces g0/0"],
      ["S1(config)#", "interface g0/1"],
      ["S1(config-if)#", "no duplex"],
      ["S1(config-if)#", "no speed"],
    ],
    [
      ["C:\\>", "ping 192.168.40.1"],
      ["C:\\>", "ping 192.168.40.12"],
      ["C:\\>", "ping 192.168.40.13"],
    ],
  ],
  "vlans-trunks": [
    [
      ...enterConfig("S1"),
      ["S1(config)#", "vlan 10"],
      ["S1(config-vlan)#", "name SALES"],
      ["S1(config-vlan)#", "vlan 20"],
      ["S1(config-vlan)#", "name ENGINEERING"],
      ["S1(config-vlan)#", "vlan 99"],
      ["S1(config-vlan)#", "name NATIVE"],
      ["", "— repeat on S2 —"],
    ],
    [
      ["S1(config)#", "interface fa0/1"],
      ["S1(config-if)#", "switchport mode access"],
      ["S1(config-if)#", "switchport access vlan 10"],
      ["S1(config-if)#", "interface fa0/2"],
      ["S1(config-if)#", "switchport mode access"],
      ["S1(config-if)#", "switchport access vlan 20"],
      ["", "— repeat on S2 —"],
    ],
    [
      ["S1(config)#", "interface fa0/1"],
      ["S1(config-if)#", "switchport voice vlan 150"],
      ["S1(config-if)#", "do show interfaces fa0/1 switchport"],
    ],
    [
      ["S1(config)#", "interface g0/1"],
      ["S1(config-if)#", "switchport mode trunk"],
      ["S1(config-if)#", "switchport trunk native vlan 99"],
      ["S1(config-if)#", "switchport trunk allowed vlan 10,20,99,150"],
      ["", "— repeat on S2 —"],
    ],
    [
      ["S1#", "show interfaces trunk"],
      ["C:\\>", "ping 192.168.10.13"],
    ],
  ],
  "discovery-protocols": [
    [
      ["S1>", "enable"],
      ["S1#", "show cdp neighbors"],
      ["S1#", "show cdp neighbors detail"],
    ],
    [
      ...enterConfig("S2"),
      ["S2(config)#", "interface fa0/1"],
      ["S2(config-if)#", "no cdp enable"],
    ],
    [
      ["S1(config)#", "lldp run"],
      ["", "— repeat on R1 and S2 —"],
    ],
    [["S1#", "show lldp neighbors"]],
    [
      ["R1(config)#", "no cdp run"],
      ["R1#", "show cdp"],
    ],
  ],
  "stp-guards": [
    [
      ["S1>", "enable"],
      ["S1#", "show spanning-tree"],
    ],
    [
      ["S1#", "configure terminal"],
      ["S1(config)#", "interface g0/1"],
      ["S1(config-if)#", "spanning-tree guard root"],
    ],
    [
      ["S1#", "show spanning-tree inconsistentports"],
      ["S1#", "show spanning-tree"],
    ],
    [
      ...enterConfig("S2"),
      ["S2(config)#", "interface range fa0/1 - 2, fa0/24"],
      ["S2(config-if-range)#", "spanning-tree portfast"],
      ["S2(config-if-range)#", "spanning-tree bpduguard enable"],
    ],
    [
      ["S2#", "show spanning-tree"],
      ["C:\\>", "ping 192.168.60.12"],
    ],
  ],
  "mac-learning": [
    [
      ["S1>", "enable"],
      ["S1#", "show mac address-table"],
    ],
    [["C:\\>", "ping 192.168.20.12"]],
    [["S1#", "show mac address-table count"]],
    [
      ["S1#", "clear mac address-table dynamic"],
      ["", "— on PC1 —"],
      ["C:\\>", "ping 192.168.20.13"],
      ["", "— on S1 —"],
      ["S1#", "show mac address-table"],
    ],
    [["S1#", "show mac address-table aging-time"]],
  ],
  "arp-explorer": [
    [["C:\\>", "arp -a"]],
    [
      ["C:\\>", "ping 192.168.30.12"],
      ["C:\\>", "arp -a"],
    ],
    [
      ["C:\\>", "ping 10.0.0.100"],
      ["C:\\>", "arp -a"],
    ],
    [
      ["R1>", "enable"],
      ["R1#", "show ip arp"],
    ],
    [
      ["C:\\>", "arp -d"],
      ["C:\\>", "arp -a"],
    ],
  ],
  "network-tour": [
    [["C:\\>", "ipconfig"]],
    [
      ["C:\\>", "ping 192.168.10.12"],
      ["C:\\>", "ping 192.168.10.1"],
    ],
    [
      ["S1>", "enable"],
      ["S1#", "show mac address-table"],
    ],
    [["S1#", "show cdp neighbors"]],
    [
      ["R1>", "enable"],
      ["R1#", "show ip interface brief"],
    ],
  ],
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
  "etherchannel-lacp": [
    [
      ...enterConfig("SW1"),
      ["SW1(config)#", "vlan 10"],
      ["SW1(config-vlan)#", "exit"],
      ["SW1(config)#", "interface fastethernet0/1"],
      ["SW1(config-if)#", "switchport mode access"],
      ["SW1(config-if)#", "switchport access vlan 10"],
      ["SW1(config-if)#", "end"],
      ["", "— repeat on SW2 —"],
    ],
    [
      ["SW1#", "configure terminal"],
      ["SW1(config)#", "interface range fastethernet0/23 - 24"],
      ["SW1(config-if-range)#", "channel-group 1 mode active"],
      ["SW1(config-if-range)#", "end"],
      ["", "— on SW2 —"],
      ["SW2(config)#", "interface range fastethernet0/23 - 24"],
      ["SW2(config-if-range)#", "channel-group 1 mode passive"],
      ["SW2(config-if-range)#", "end"],
      ["SW2#", "show etherchannel summary"],
    ],
    [
      ["SW1(config)#", "interface port-channel 1"],
      ["SW1(config-if)#", "switchport mode trunk"],
      ["SW1(config-if)#", "end"],
      ["", "— on SW2 —"],
      ["SW2(config)#", "interface port-channel 1"],
      ["SW2(config-if)#", "switchport mode trunk"],
      ["SW2(config-if)#", "end"],
      ["SW2#", "show interfaces trunk"],
    ],
    [["SW1#", "show spanning-tree vlan 10"]],
    [["C:\\>", "ping 192.168.10.12"]],
  ],
  "stp-root": [
    [
      ["SW3#", "show spanning-tree root"],
      ["SW3#", "configure terminal"],
      ["SW3(config)#", "spanning-tree vlan 1,10,20 root primary"],
      ["SW3(config)#", "end"],
      ["SW3#", "show spanning-tree vlan 10"],
    ],
    [
      ["", "— on SW2 —"],
      ...enterConfig("SW2"),
      ["SW2(config)#", "spanning-tree vlan 1,10,20 root secondary"],
      ["SW2(config)#", "end"],
    ],
    [
      ["", "— on SW1 —"],
      ["SW1>", "enable"],
      ["SW1#", "show spanning-tree vlan 10"],
    ],
    [
      ["SW1#", "configure terminal"],
      ["SW1(config)#", "spanning-tree mode rapid-pvst"],
      ["", "— repeat on SW2 and SW3 —"],
    ],
    [
      ["SW1(config)#", "interface fastethernet0/1"],
      ["SW1(config-if)#", "spanning-tree portfast"],
      ["SW1(config-if)#", "spanning-tree bpduguard enable"],
      ["SW1(config-if)#", "end"],
      ["", "— repeat on SW2, then on PC1 —"],
      ["C:\\>", "ping 192.168.10.12"],
    ],
  ],
  "hsrp-gateway": [
    [
      ...enterConfig("R1"),
      ["R1(config)#", "interface gigabitethernet0/0"],
      ["R1(config-if)#", "ip address 192.168.1.1 255.255.255.0"],
      ["R1(config-if)#", "no shutdown"],
      ["", "— on R2 —"],
      ...enterConfig("R2"),
      ["R2(config)#", "interface gigabitethernet0/0"],
      ["R2(config-if)#", "ip address 192.168.1.2 255.255.255.0"],
      ["R2(config-if)#", "no shutdown"],
    ],
    [
      ["R1(config-if)#", "standby 1 ip 192.168.1.254"],
      ["", "— on R2 —"],
      ["R2(config-if)#", "standby 1 ip 192.168.1.254"],
    ],
    [
      ["R1(config-if)#", "standby 1 priority 110"],
      ["R1(config-if)#", "standby 1 preempt"],
      ["R1(config-if)#", "end"],
      ["R1#", "show standby brief"],
    ],
    [
      ["C:\\>", "ping 192.168.1.254"],
      ["", "— optional failover test on R1 —"],
      ["R1(config-if)#", "shutdown"],
      ["R1(config-if)#", "no shutdown"],
    ],
    [
      ["R1#", "copy running-config startup-config"],
      ["", "— on R2 —"],
      ["R2#", "copy running-config startup-config"],
    ],
  ],
  "ospf-area0": [
    [
      ...enterConfig("R1"),
      ["R1(config)#", "router ospf 1"],
      ["R1(config-router)#", "router-id 1.1.1.1"],
      ["", "— on R2 (2.2.2.2) and R3 (3.3.3.3) the same way —"],
    ],
    [
      ["R1(config-router)#", "network 192.168.1.0 0.0.0.255 area 0"],
      ["R1(config-router)#", "network 10.0.12.0 0.0.0.3 area 0"],
      ["R1(config-router)#", "network 1.1.1.1 0.0.0.0 area 0"],
      ["", "— on R2 —"],
      ["R2(config-router)#", "network 10.0.12.0 0.0.0.3 area 0"],
      ["R2(config-router)#", "network 10.0.23.0 0.0.0.3 area 0"],
      ["R2(config-router)#", "network 2.2.2.2 0.0.0.0 area 0"],
      ["", "— on R3 —"],
      ["R3(config-router)#", "network 192.168.3.0 0.0.0.255 area 0"],
      ["R3(config-router)#", "network 10.0.23.0 0.0.0.3 area 0"],
      ["R3(config-router)#", "network 3.3.3.3 0.0.0.0 area 0"],
      ["R3(config-router)#", "do show ip ospf neighbor"],
    ],
    [
      ["R1(config-router)#", "passive-interface gigabitethernet0/0"],
      ["", "— on R3 —"],
      ["R3(config-router)#", "passive-interface gigabitethernet0/0"],
    ],
    [
      ["R3(config-router)#", "default-information originate"],
      ["", "— on R1 —"],
      ["R1#", "show ip route ospf"],
    ],
    [
      ["C:\\>", "ping 192.168.3.10"],
      ["C:\\>", "tracert 8.8.8.8"],
    ],
  ],
};

for (const lab of LABS) {
  lab.tasks.forEach((task, index) => {
    task.hint = HINTS[lab.id]?.[index];
  });
}

import type { LabDeviceSpec, LabSpec } from "./labs";
import {
  accessPort,
  aclApplied,
  aclKindIs,
  all,
  allowedExactly,
  blocked,
  bundled,
  defaultRoute,
  dhcpExcludes,
  dhcpLeased,
  dhcpPool,
  dhcpPoolDns,
  domainAndKeys,
  edgeGuarded,
  enableSecretSet,
  ipv6Route,
  ipv6Routing,
  localUser,
  loggingHost,
  natOverload,
  natRole,
  nativeVlan,
  ntpSynced,
  ospfFull,
  ospfP2p,
  ospfPassive,
  ospfRid,
  portSecurity,
  rapidPvst,
  reaches,
  routeIs,
  snoopTrusted,
  snoopingOn,
  sshV2,
  staticRoute,
  stpRootIs,
  trunk,
  vlanNamed,
  vtySshOnly,
} from "./checks";

/**
 * Exam labs: simulations inside the timed mock exams, like the configuration
 * questions on the real CCNA. They use the same simulator as the practice labs
 * but are not in the lab catalogue, have no hints, and are only marked when the
 * exam is submitted. Each task is worth one mark, so a half-finished lab still
 * earns the tasks that are right.
 */
export type ExamLabSpec = LabSpec & {
  /** The exam domain the marks count towards, e.g. "2.0". */
  domain: string;
};

const pc = (id: string, label: string, ip: string, gateway: string, mask = "255.255.255.0"): LabDeviceSpec => ({ id, label, model: "pc", ip, mask, gateway });
const dhcpPc = (id: string, label: string): LabDeviceSpec => ({ id, label, model: "pc", ip: "", mask: "", gateway: "", dhcp: true });

const MASK24 = "255.255.255.0";

export const EXAM_LABS: ExamLabSpec[] = [
  {
    id: "exam-access-layer",
    domain: "2.0",
    title: "Exam lab: VLANs, trunk and port security",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Medium",
    minutes: 12,
    summary: "Two access switches: create the VLANs, assign the ports, build a restricted trunk and secure a port.",
    scenario:
      "SW1 and SW2 are joined by Gi0/1. On each switch, Fa0/1 is a Sales PC and Fa0/2 is an HR PC. Sales PCs are in 192.168.10.0/24 and HR PCs in 192.168.20.0/24. Nothing has been configured yet except the hostnames.",
    flagWord: "exam_access",
    tasks: [
      {
        title: "VLANs",
        detail: "On both switches, create VLAN 10 named SALES and VLAN 20 named HR.",
        check: all(vlanNamed("sw1", 10, "SALES"), vlanNamed("sw1", 20, "HR"), vlanNamed("sw2", 10, "SALES"), vlanNamed("sw2", 20, "HR")),
      },
      {
        title: "Access ports",
        detail: "On both switches, make Fa0/1 a static access port in VLAN 10 and Fa0/2 a static access port in VLAN 20.",
        check: all(
          accessPort("sw1", "FastEthernet0/1", 10),
          accessPort("sw1", "FastEthernet0/2", 20),
          accessPort("sw2", "FastEthernet0/1", 10),
          accessPort("sw2", "FastEthernet0/2", 20)
        ),
      },
      {
        title: "Trunk",
        detail: "Make Gi0/1 on both switches a static 802.1Q trunk with native VLAN 99 that allows only VLANs 10, 20 and 99.",
        check: all(
          trunk("sw1", "GigabitEthernet0/1"),
          trunk("sw2", "GigabitEthernet0/1"),
          nativeVlan("sw1", "GigabitEthernet0/1", 99),
          nativeVlan("sw2", "GigabitEthernet0/1", 99),
          allowedExactly("sw1", "GigabitEthernet0/1", [10, 20, 99]),
          allowedExactly("sw2", "GigabitEthernet0/1", [10, 20, 99])
        ),
      },
      {
        title: "Port security",
        detail: "On SW1 Fa0/1, enable port security with a maximum of 2 MAC addresses, sticky learning and violation mode shutdown.",
        check: portSecurity("sw1", "FastEthernet0/1", { max: 2, sticky: true, violation: "shutdown" }),
      },
      {
        title: "Connectivity",
        detail: "Each Sales PC must reach the other Sales PC (192.168.10.11 ↔ 192.168.10.12), and each HR PC the other HR PC (192.168.20.11 ↔ 192.168.20.12).",
        // Only counts once the traffic really crosses the VLANs and the trunk (everything works in VLAN 1 at the start).
        check: all(
          accessPort("sw1", "FastEthernet0/1", 10),
          accessPort("sw2", "FastEthernet0/2", 20),
          trunk("sw1", "GigabitEthernet0/1"),
          reaches("pc1", "192.168.10.12"),
          reaches("pc2", "192.168.20.12")
        ),
      },
    ],
    devices: [
      pc("pc1", "SALES-1", "192.168.10.11", "192.168.10.1"),
      pc("pc2", "HR-1", "192.168.20.11", "192.168.20.1"),
      pc("pc3", "SALES-2", "192.168.10.12", "192.168.10.1"),
      pc("pc4", "HR-2", "192.168.20.12", "192.168.20.1"),
      { id: "sw1", label: "SW1", model: "2960", preset: ["hostname SW1"] },
      { id: "sw2", label: "SW2", model: "2960", preset: ["hostname SW2"] },
    ],
    links: [
      ["sw1", "GigabitEthernet0/1", "sw2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "sw1", "FastEthernet0/2"],
      ["pc3", "FastEthernet0", "sw2", "FastEthernet0/1"],
      ["pc4", "FastEthernet0", "sw2", "FastEthernet0/2"],
    ],
    start: "sw1",
  },
  {
    id: "exam-etherchannel-stp",
    domain: "2.0",
    title: "Exam lab: EtherChannel and spanning tree",
    level: "CCNA",
    topic: "Switching",
    difficulty: "Medium",
    minutes: 12,
    summary: "Bundle two uplinks with LACP, trunk the bundle, choose the root bridge and protect an edge port.",
    scenario:
      "SW1 (distribution) and SW2 (access) are joined by Fa0/23 and Fa0/24. VLAN 10 already exists on both switches and PC1 (SW1 Fa0/1) and PC2 (SW2 Fa0/1) are access ports in VLAN 10. Right now spanning tree blocks one of the two uplinks.",
    flagWord: "exam_bundle",
    tasks: [
      {
        title: "Rapid PVST+",
        detail: "Run Rapid PVST+ on both switches.",
        check: all(rapidPvst("sw1"), rapidPvst("sw2")),
      },
      {
        title: "LACP bundle",
        detail: "Put Fa0/23 and Fa0/24 on both switches into port-channel 1 using LACP, so that both links are bundled.",
        check: all(bundled("sw1", 1, 2, "LACP"), bundled("sw2", 1, 2, "LACP")),
      },
      {
        title: "Trunk the bundle",
        detail: "Make Port-channel 1 a static 802.1Q trunk on both switches.",
        check: all(trunk("sw1", "Port-channel1"), trunk("sw2", "Port-channel1"), bundled("sw1", 1, 2), bundled("sw2", 1, 2)),
      },
      {
        title: "Root bridge",
        detail: "Make SW1 the root bridge for VLAN 10. SW2 must agree that SW1 is the root.",
        check: all(stpRootIs("sw2", 10, "sw1"), stpRootIs("sw1", 10, "sw1")),
      },
      {
        title: "Edge port",
        detail: "On SW2 Fa0/1, enable PortFast and BPDU Guard.",
        check: edgeGuarded("sw2", "FastEthernet0/1"),
      },
      {
        title: "Connectivity",
        detail: "PC1 (192.168.10.11) must reach PC2 (192.168.10.12).",
        check: reaches("pc1", "192.168.10.12"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.11", "192.168.10.1"),
      pc("pc2", "PC2", "192.168.10.12", "192.168.10.1"),
      {
        id: "sw1",
        label: "SW1",
        model: "2960",
        preset: ["hostname SW1", "vlan 10", "name USERS", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10"],
      },
      {
        id: "sw2",
        label: "SW2",
        model: "2960",
        preset: ["hostname SW2", "spanning-tree vlan 10 priority 4096", "vlan 10", "name USERS", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10"],
      },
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
    id: "exam-ospf",
    domain: "3.0",
    title: "Exam lab: single-area OSPF",
    level: "CCNA",
    topic: "Routing",
    difficulty: "Medium",
    minutes: 12,
    summary: "Bring up OSPF area 0 across three routers, silence the LANs and share the internet default route.",
    scenario:
      "R1, R2 and R3 are in a line: R1 Gi0/1 – Gi0/0 R2 on 10.0.12.0/30 and R2 Gi0/1 – Gi0/1 R3 on 10.0.23.0/30. R1's LAN (192.168.1.0/24, Gi0/0) has PC1. R3 Gi0/0 connects to the ISP on 203.0.113.0/30, and the ISP already routes 192.168.0.0/16 back to R3. All interfaces are addressed and up; no routing is configured.",
    flagWord: "exam_ospf",
    tasks: [
      {
        title: "Router IDs",
        detail: "Start OSPF process 1 on R1, R2 and R3 with router IDs 1.1.1.1, 2.2.2.2 and 3.3.3.3.",
        check: all(ospfRid("r1", "1.1.1.1"), ospfRid("r2", "2.2.2.2"), ospfRid("r3", "3.3.3.3")),
      },
      {
        title: "Area 0 adjacencies",
        detail: "Advertise R1's LAN and the two router-to-router links in area 0 (not the ISP link). R2 must have full adjacencies with R1 and R3.",
        check: all(ospfFull("r2", 2), routeIs("r3", "192.168.1.0", 24, "O")),
      },
      {
        title: "Passive LAN",
        detail: "Stop OSPF hellos on R1's LAN interface Gi0/0 while still advertising its network.",
        check: all(ospfPassive("r1", "GigabitEthernet0/0"), routeIs("r3", "192.168.1.0", 24, "O")),
      },
      {
        title: "Point-to-point",
        detail: "Set the OSPF network type to point-to-point on both ends of the R1–R2 link.",
        check: all(ospfP2p("r1", "GigabitEthernet0/1"), ospfP2p("r2", "GigabitEthernet0/0"), ospfFull("r2", 2)),
      },
      {
        title: "Default route",
        detail: "On R3, add a default route to the ISP (203.0.113.1) and advertise it into OSPF. R1 must learn it as an OSPF external route.",
        check: all(defaultRoute("r3"), routeIs("r1", "0.0.0.0", 0, "O*E2")),
      },
      {
        title: "Connectivity",
        detail: "PC1 must reach the ISP's server at 8.8.8.8.",
        check: reaches("pc1", "8.8.8.8"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: ["hostname R1", "interface gigabitethernet0/0", "ip address 192.168.1.1 255.255.255.0", "no shutdown", "interface gigabitethernet0/1", "ip address 10.0.12.1 255.255.255.252", "no shutdown"],
      },
      {
        id: "r2",
        label: "R2",
        model: "2911",
        preset: ["hostname R2", "interface gigabitethernet0/0", "ip address 10.0.12.2 255.255.255.252", "no shutdown", "interface gigabitethernet0/1", "ip address 10.0.23.1 255.255.255.252", "no shutdown"],
      },
      {
        id: "r3",
        label: "R3",
        model: "2911",
        preset: ["hostname R3", "interface gigabitethernet0/1", "ip address 10.0.23.2 255.255.255.252", "no shutdown", "interface gigabitethernet0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown"],
      },
      {
        id: "isp",
        label: "ISP",
        model: "4331",
        preset: [
          "hostname ISP",
          "interface gigabitethernet0/0/0",
          "ip address 203.0.113.1 255.255.255.252",
          "no shutdown",
          "interface loopback 0",
          "ip address 8.8.8.8 255.255.255.255",
          "ip route 192.168.0.0 255.255.0.0 203.0.113.2",
          "ip route 10.0.0.0 255.0.0.0 203.0.113.2",
        ],
      },
    ],
    links: [
      ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/0"],
      ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/0"],
      ["r2", "GigabitEthernet0/1", "r3", "GigabitEthernet0/1"],
      ["r3", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
    ],
    start: "r1",
  },
  {
    id: "exam-static-routing",
    domain: "3.0",
    title: "Exam lab: static and floating static routes (IPv4 and IPv6)",
    level: "CCNA",
    topic: "Routing",
    difficulty: "Medium",
    minutes: 10,
    summary: "Route between two sites over a primary and a backup link, with a floating static route and IPv6 routes.",
    scenario:
      "R1 and R2 are joined by two links: the primary on Gi0/1 (10.1.1.0/30, R1 is .1) and the backup on Gi0/2 (10.2.2.0/30, R1 is .1). PC1 is on R1's LAN 192.168.1.0/24 and PC2 on R2's LAN 192.168.2.0/24. IPv6 is addressed: the primary link is 2001:db8:12::/64 (R1 ::1, R2 ::2) and R2's LAN is 2001:db8:2::/64. No routes are configured.",
    flagWord: "exam_static",
    tasks: [
      {
        title: "Primary route",
        detail: "On R1, add a static route to 192.168.2.0/24 through R2's primary address 10.1.1.2.",
        check: staticRoute("r1", "192.168.2.0", MASK24, "10.1.1.2"),
      },
      {
        title: "Floating static route",
        detail: "On R1, add a backup route to 192.168.2.0/24 through 10.2.2.2 with administrative distance 5, so it is only used if the primary fails.",
        check: all(staticRoute("r1", "192.168.2.0", MASK24, "10.2.2.2", 5), routeIs("r1", "192.168.2.0", 24, "S")),
      },
      {
        title: "Default route",
        detail: "On R2, add a default route through R1's primary address 10.1.1.1.",
        check: staticRoute("r2", "0.0.0.0", "0.0.0.0", "10.1.1.1"),
      },
      {
        title: "IPv6 route",
        detail: "Enable IPv6 routing on R1 and add a static route to 2001:db8:2::/64 through 2001:db8:12::2.",
        check: all(ipv6Routing("r1"), ipv6Route("r1", "2001:db8:2::", 64, "2001:db8:12::2")),
      },
      {
        title: "Connectivity",
        detail: "PC1 (192.168.1.10) must reach PC2 (192.168.2.10).",
        check: reaches("pc1", "192.168.2.10"),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.2.10", "192.168.2.1"),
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
          "ip address 10.1.1.1 255.255.255.252",
          "ipv6 address 2001:db8:12::1/64",
          "no shutdown",
          "interface gigabitethernet0/2",
          "ip address 10.2.2.1 255.255.255.252",
          "no shutdown",
        ],
      },
      {
        id: "r2",
        label: "R2",
        model: "2911",
        preset: [
          "hostname R2",
          "ipv6 unicast-routing",
          "interface gigabitethernet0/0",
          "ip address 192.168.2.1 255.255.255.0",
          "ipv6 address 2001:db8:2::1/64",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.1.1.2 255.255.255.252",
          "ipv6 address 2001:db8:12::2/64",
          "no shutdown",
          "interface gigabitethernet0/2",
          "ip address 10.2.2.2 255.255.255.252",
          "no shutdown",
        ],
      },
    ],
    links: [
      ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/0"],
      ["pc2", "FastEthernet0", "r2", "GigabitEthernet0/0"],
      ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/1"],
      ["r1", "GigabitEthernet0/2", "r2", "GigabitEthernet0/2"],
    ],
    start: "r1",
  },
  {
    id: "exam-ip-services",
    domain: "4.0",
    title: "Exam lab: DHCP, NAT, NTP and syslog",
    level: "CCNA",
    topic: "Services",
    difficulty: "Medium",
    minutes: 12,
    summary: "Make the branch router the DHCP server, translate the LAN with PAT, sync its clock and send logs to a server.",
    scenario:
      "R1 Gi0/0 is the LAN (192.168.10.1/24) with two DHCP client PCs, and Gi0/1 connects to the ISP (203.0.113.2/30). R1 already has a default route to the ISP at 203.0.113.1, which is also an NTP server. The ISP only routes public addresses.",
    flagWord: "exam_services",
    tasks: [
      {
        title: "DHCP pool",
        detail: "On R1, create a DHCP pool for 192.168.10.0/24 with default router 192.168.10.1 and DNS server 8.8.8.8. Exclude 192.168.10.1 to 192.168.10.10 from the pool.",
        check: all(dhcpPool("r1", "192.168.10.0", "192.168.10.1"), dhcpPoolDns("r1", "192.168.10.0", "8.8.8.8"), dhcpExcludes("r1", "192.168.10.1"), dhcpExcludes("r1", "192.168.10.10")),
      },
      {
        title: "Clients get addresses",
        detail: "Both PCs must lease an address from 192.168.10.0/24 (run ipconfig /renew on each PC).",
        check: all(dhcpLeased("pc1", "192.168.10.0", MASK24), dhcpLeased("pc2", "192.168.10.0", MASK24)),
      },
      {
        title: "PAT",
        detail: "Translate 192.168.10.0/24 to R1's Gi0/1 address with NAT overload (Gi0/0 inside, Gi0/1 outside).",
        check: all(natRole("r1", "GigabitEthernet0/0", "inside"), natRole("r1", "GigabitEthernet0/1", "outside"), natOverload("r1")),
      },
      {
        title: "NTP",
        detail: "Make R1 an NTP client of 203.0.113.1. Its clock must be synchronised.",
        check: ntpSynced("r1"),
      },
      {
        title: "Syslog",
        detail: "Send R1's log messages to the syslog server at 192.168.10.50.",
        check: loggingHost("r1", "192.168.10.50"),
      },
      {
        title: "Connectivity",
        detail: "Both PCs must reach 8.8.8.8.",
        check: all(reaches("pc1", "8.8.8.8"), reaches("pc2", "8.8.8.8")),
      },
    ],
    devices: [
      dhcpPc("pc1", "PC1"),
      dhcpPc("pc2", "PC2"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: [
          "hostname R1",
          "interface gigabitethernet0/0",
          "ip address 192.168.10.1 255.255.255.0",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 203.0.113.2 255.255.255.252",
          "no shutdown",
          "ip route 0.0.0.0 0.0.0.0 203.0.113.1",
        ],
      },
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      {
        id: "isp",
        label: "ISP",
        model: "4331",
        preset: [
          "hostname ISP",
          "interface gigabitethernet0/0/0",
          "ip address 203.0.113.1 255.255.255.252",
          "no shutdown",
          "interface loopback 0",
          "ip address 8.8.8.8 255.255.255.255",
          "ntp master 3",
        ],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/1", "isp", "GigabitEthernet0/0/0"],
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
    ],
    start: "r1",
  },
  {
    id: "exam-device-security",
    domain: "5.0",
    title: "Exam lab: device access, ACL and Layer 2 security",
    level: "CCNA",
    topic: "Security",
    difficulty: "Hard",
    minutes: 14,
    summary: "Lock down management access with SSH, filter one host with an extended ACL and secure the access switch.",
    scenario:
      "R1 Gi0/0 is the user LAN (192.168.1.0/24) behind switch S1, and Gi0/1 is the server LAN (192.168.2.0/24) with the file server at 192.168.2.100. PC1 is 192.168.1.11 on S1 Fa0/1 and PC2 is 192.168.1.12 on S1 Fa0/2. S1's uplink to R1 is Gi0/1. Everything is addressed; nothing is secured.",
    flagWord: "exam_security",
    tasks: [
      {
        title: "Privileged access",
        detail: "On R1, set an enable secret and create local user admin with a secret password.",
        check: all(enableSecretSet("r1"), localUser("r1", "admin")),
      },
      {
        title: "SSH only",
        detail: "On R1, set domain name passpath.lab, generate RSA keys of at least 1024 bits, use SSH version 2, and allow only SSH with local login on the VTY lines.",
        check: all(domainAndKeys("r1"), sshV2("r1"), vtySshOnly("r1")),
      },
      {
        title: "Extended ACL",
        detail: "Create named extended ACL BLOCK-PC2 on R1 that denies PC2 (192.168.1.12) from reaching the server LAN 192.168.2.0/24 and permits all other traffic. Apply it inbound on Gi0/0.",
        check: all(aclKindIs("r1", "BLOCK-PC2", "extended"), aclApplied("r1", "GigabitEthernet0/0", "in", "BLOCK-PC2"), blocked("pc2", "192.168.2.100"), reaches("pc1", "192.168.2.100")),
      },
      {
        title: "Port security",
        detail: "On S1 Fa0/1 and Fa0/2, make each a static access port and enable port security: maximum 1 address, sticky learning, violation mode restrict.",
        check: all(
          portSecurity("s1", "FastEthernet0/1", { max: 1, sticky: true, violation: "restrict" }),
          portSecurity("s1", "FastEthernet0/2", { max: 1, sticky: true, violation: "restrict" })
        ),
      },
      {
        title: "DHCP snooping",
        detail: "On S1, enable DHCP snooping for VLAN 1 and trust only the uplink Gi0/1.",
        check: all(snoopingOn("s1", 1), snoopTrusted("s1", "GigabitEthernet0/1")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.1.11", "192.168.1.1"),
      pc("pc2", "PC2", "192.168.1.12", "192.168.1.1"),
      pc("srv", "FILE-SRV", "192.168.2.100", "192.168.2.1"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: ["hostname R1", "interface gigabitethernet0/0", "ip address 192.168.1.1 255.255.255.0", "no shutdown", "interface gigabitethernet0/1", "ip address 192.168.2.1 255.255.255.0", "no shutdown"],
      },
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
      ["srv", "FastEthernet0", "r1", "GigabitEthernet0/1"],
    ],
    start: "r1",
  },
];

export function findExamLab(id: string) {
  return EXAM_LABS.find((lab) => lab.id === id);
}

import type { LabDeviceSpec, LabSpec } from "./labs";
import {
  accessPort,
  aclApplied,
  aclEntry,
  aclPermitsNet,
  all,
  allowedIncludes,
  blocked,
  bundled,
  dhcpLeased,
  dhcpPool,
  domainAndKeys,
  edgeGuarded,
  helperAddress,
  ifaceIp,
  ifaceUp,
  ipRouting,
  localUser,
  natOverload,
  natRole,
  not,
  ospfHelloIs,
  ospfNbrFull,
  ospfPassive,
  ospfRid,
  pcGateway,
  portSecurity,
  ran,
  reaches,
  routeIs,
  routedPort,
  saved,
  sshV2,
  staticRoute,
  stpRootIs,
  trunk,
  vlanNamed,
  vtySshOnly,
} from "./checks";

/**
 * Master labs: one network that uses everything in the CCNA. The build lab starts
 * from blank devices and is checked piece by piece; the troubleshooting lab is the
 * same network fully configured, with faults hidden in every layer.
 *
 * The network: ASW1 (access, 2960) – two-link LACP EtherChannel – DSW1 (Layer 3
 * switch, 3650) – routed link – R1 (edge router) – ISP. VLAN 10 USERS and VLAN 20
 * GUESTS, DHCP from R1 relayed by DSW1, OSPF between DSW1 and R1, PAT to the internet.
 */

const pc = (id: string, label: string, ip: string, gateway: string, mask = "255.255.255.0"): LabDeviceSpec => ({ id, label, model: "pc", ip, mask, gateway });
const dhcpPc = (id: string, label: string): LabDeviceSpec => ({ id, label, model: "pc", ip: "", mask: "", gateway: "", dhcp: true });

const MASK24 = "255.255.255.0";
const MASK30 = "255.255.255.252";

const ISP: LabDeviceSpec = {
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: ["hostname ISP", "interface gigabitethernet0/0/0", "ip address 203.0.113.1 255.255.255.252", "no shutdown", "interface loopback 0", "ip address 8.8.8.8 255.255.255.255"],
};

const LINKS: LabSpec["links"] = [
  ["r1", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["r1", "GigabitEthernet0/1", "dsw1", "GigabitEthernet1/0/24"],
  ["dsw1", "GigabitEthernet1/0/1", "asw1", "GigabitEthernet0/1"],
  ["dsw1", "GigabitEthernet1/0/2", "asw1", "GigabitEthernet0/2"],
  ["pc1", "FastEthernet0", "asw1", "FastEthernet0/1"],
  ["pc2", "FastEthernet0", "asw1", "FastEthernet0/2"],
  ["srv", "FastEthernet0", "asw1", "FastEthernet0/3"],
];

const PLAN =
  "Addressing plan. VLAN 10 USERS 192.168.10.0/24 and VLAN 20 GUESTS 192.168.20.0/24, gateway .1 on DSW1 for each. R1 Gi0/1 10.0.0.1/30 to DSW1 Gi1/0/24 10.0.0.2/30. R1 Gi0/0 203.0.113.2/30 to the ISP (203.0.113.1), which hosts 8.8.8.8 and only routes public addresses. On ASW1: Fa0/1 PC1 (VLAN 10, DHCP), Fa0/2 PC2 (VLAN 20, DHCP), Fa0/3 the file server SRV 192.168.10.100 (VLAN 10). ASW1 Gi0/1–2 connect to DSW1 Gi1/0/1–2.";

export const MASTER_LABS: LabSpec[] = [
  /* ---------------- Build ---------------- */
  {
    id: "master-build",
    title: "Master lab: build a branch network from scratch",
    level: "CCNA",
    topic: "Master",
    difficulty: "Hard",
    minutes: 90,
    summary:
      "Every CCNA skill in one network: VLANs, an LACP trunk, STP, a Layer 3 switch, OSPF, a default route, DHCP relay, PAT, an ACL, port security and SSH. Blank devices, no hand-holding.",
    scenario: `You're building a new branch. Every device has only its hostname (the ISP is already set up). ${PLAN} Work through the tasks in any order: each one is checked against the live network. When you finish, every user reaches the internet, guests can't reach the users' VLAN, and the edge router only accepts SSH.`,
    flagWord: "ccna_master_builder",
    tasks: [
      {
        title: "VLANs",
        detail: "On DSW1 and ASW1, create VLAN 10 named USERS and VLAN 20 named GUESTS.",
        check: all(vlanNamed("dsw1", 10, "USERS"), vlanNamed("dsw1", 20, "GUESTS"), vlanNamed("asw1", 10, "USERS"), vlanNamed("asw1", 20, "GUESTS")),
      },
      {
        title: "Access ports",
        detail: "On ASW1, make Fa0/1 and Fa0/3 access ports in VLAN 10 and Fa0/2 an access port in VLAN 20. Enable PortFast and BPDU Guard on all three.",
        check: all(
          accessPort("asw1", "FastEthernet0/1", 10),
          accessPort("asw1", "FastEthernet0/3", 10),
          accessPort("asw1", "FastEthernet0/2", 20),
          edgeGuarded("asw1", "FastEthernet0/1"),
          edgeGuarded("asw1", "FastEthernet0/2"),
          edgeGuarded("asw1", "FastEthernet0/3")
        ),
      },
      {
        title: "EtherChannel",
        detail: "Bundle the two links between DSW1 (Gi1/0/1–2) and ASW1 (Gi0/1–2) into port-channel 1 using LACP. Both links must be in the bundle.",
        check: all(bundled("dsw1", 1, 2, "LACP"), bundled("asw1", 1, 2, "LACP")),
      },
      {
        title: "Trunk the bundle",
        detail: "Make Port-channel 1 a static 802.1Q trunk on both switches, carrying VLANs 10 and 20.",
        check: all(trunk("dsw1", "Port-channel1"), trunk("asw1", "Port-channel1"), allowedIncludes("dsw1", "Port-channel1", [10, 20]), allowedIncludes("asw1", "Port-channel1", [10, 20])),
      },
      {
        title: "Root bridge",
        detail: "Make DSW1 the root bridge for VLANs 10 and 20. ASW1 must agree.",
        check: all(stpRootIs("asw1", 10, "dsw1"), stpRootIs("asw1", 20, "dsw1")),
      },
      {
        title: "Inter-VLAN routing",
        detail: "On DSW1, turn on IP routing and create the SVIs for VLAN 10 (192.168.10.1/24) and VLAN 20 (192.168.20.1/24). Both must be up.",
        check: all(
          ipRouting("dsw1"),
          ifaceIp("dsw1", "Vlan10", "192.168.10.1", MASK24),
          ifaceIp("dsw1", "Vlan20", "192.168.20.1", MASK24),
          ifaceUp("dsw1", "Vlan10"),
          ifaceUp("dsw1", "Vlan20")
        ),
      },
      {
        title: "Routed uplink",
        detail: "Make DSW1 Gi1/0/24 a routed port with 10.0.0.2/30, and give R1 Gi0/1 10.0.0.1/30 and Gi0/0 203.0.113.2/30. All three must be up.",
        check: all(
          routedPort("dsw1", "GigabitEthernet1/0/24"),
          ifaceIp("dsw1", "GigabitEthernet1/0/24", "10.0.0.2", MASK30),
          ifaceIp("r1", "GigabitEthernet0/1", "10.0.0.1", MASK30),
          ifaceIp("r1", "GigabitEthernet0/0", "203.0.113.2", MASK30),
          ifaceUp("r1", "GigabitEthernet0/0"),
          ifaceUp("r1", "GigabitEthernet0/1"),
          ifaceUp("dsw1", "GigabitEthernet1/0/24")
        ),
      },
      {
        title: "OSPF",
        detail: "Run OSPF process 1 in area 0 on R1 (router ID 1.1.1.1) and DSW1 (router ID 2.2.2.2). Advertise the uplink and both VLAN subnets, make the SVIs passive, and bring the adjacency to FULL.",
        check: all(
          ospfRid("r1", "1.1.1.1"),
          ospfRid("dsw1", "2.2.2.2"),
          ospfNbrFull("r1", "2.2.2.2"),
          ospfPassive("dsw1", "Vlan10"),
          ospfPassive("dsw1", "Vlan20"),
          routeIs("r1", "192.168.10.0", 24, "O"),
          routeIs("r1", "192.168.20.0", 24, "O")
        ),
      },
      {
        title: "Default route",
        detail: "Give R1 a default route to the ISP (203.0.113.1) and advertise it into OSPF, so that DSW1 learns it as O*E2.",
        check: all(staticRoute("r1", "0.0.0.0", "0.0.0.0", "203.0.113.1"), routeIs("dsw1", "0.0.0.0", 0, "O*E2")),
      },
      {
        title: "DHCP through a relay",
        detail: "Make R1 the DHCP server: pool USERS for 192.168.10.0/24 and pool GUESTS for 192.168.20.0/24, each with default router .1 and DNS 8.8.8.8, excluding .1 to .10 in each subnet. On DSW1, relay both VLANs' requests to 10.0.0.1. Then run ipconfig /renew on PC1 and PC2.",
        check: all(
          dhcpPool("r1", "192.168.10.0", "192.168.10.1"),
          dhcpPool("r1", "192.168.20.0", "192.168.20.1"),
          helperAddress("dsw1", "Vlan10", "10.0.0.1"),
          helperAddress("dsw1", "Vlan20", "10.0.0.1"),
          dhcpLeased("pc1", "192.168.10.0", MASK24),
          dhcpLeased("pc2", "192.168.20.0", MASK24)
        ),
      },
      {
        title: "Internet access with PAT",
        detail: "On R1, translate 192.168.0.0/16 (use access list 1) to the Gi0/0 address with NAT overload. Gi0/1 is inside, Gi0/0 outside. PC1, PC2 and SRV must all reach 8.8.8.8.",
        check: all(
          natRole("r1", "GigabitEthernet0/1", "inside"),
          natRole("r1", "GigabitEthernet0/0", "outside"),
          natOverload("r1"),
          reaches("pc1", "8.8.8.8"),
          reaches("pc2", "8.8.8.8"),
          reaches("srv", "8.8.8.8")
        ),
      },
      {
        title: "Isolate the guests",
        detail: "Guests must not reach anything in VLAN 10 but must keep internet access. Write named extended ACL GUEST-IN on DSW1 and apply it inbound on the VLAN 20 SVI.",
        check: all(aclApplied("dsw1", "Vlan20", "in", "GUEST-IN"), blocked("pc2", "192.168.10.100"), reaches("pc2", "8.8.8.8"), reaches("pc1", "192.168.10.100")),
      },
      {
        title: "Port security",
        detail: "On ASW1 Fa0/1, allow at most 2 MAC addresses, learned sticky, with violation mode restrict.",
        check: portSecurity("asw1", "FastEthernet0/1", { max: 2, sticky: true, violation: "restrict" }),
      },
      {
        title: "SSH-only management",
        detail: "On R1: domain name passpath.lab, local user admin with a secret, RSA keys of at least 1024 bits, SSH version 2, and VTY lines that accept SSH only with local login.",
        check: all(domainAndKeys("r1"), sshV2("r1"), vtySshOnly("r1"), localUser("r1", "admin")),
      },
      {
        title: "Save everything",
        detail:
          "Ping 8.8.8.8 from PC1, then save the running configuration on R1, DSW1 and ASW1. Save last: anything that changes the running config after a save (even ASW1 learning a sticky MAC address) means it has to be saved again.",
        check: all(saved("r1"), saved("dsw1"), saved("asw1"), ospfNbrFull("r1", "2.2.2.2"), reaches("pc1", "8.8.8.8")),
      },
    ],
    devices: [
      dhcpPc("pc1", "PC1"),
      dhcpPc("pc2", "PC2"),
      pc("srv", "SRV", "192.168.10.100", "192.168.10.1"),
      { id: "r1", label: "R1", model: "2911", preset: ["hostname R1"] },
      { id: "dsw1", label: "DSW1", model: "3650", preset: ["hostname DSW1"] },
      { id: "asw1", label: "ASW1", model: "2960", preset: ["hostname ASW1"] },
      ISP,
    ],
    links: LINKS,
    start: "asw1",
  },

  /* ---------------- Troubleshoot ---------------- */
  {
    id: "master-troubleshoot",
    title: "Master lab: troubleshoot the branch network",
    level: "CCNA",
    topic: "Master",
    difficulty: "Hard",
    minutes: 75,
    summary:
      "The finished branch network, after a bad week of changes. Eight faults in eight different technologies, some hiding behind others. Find every one with show commands.",
    scenario: `This is the network from the build master lab, fully configured, but things went wrong after several change windows. ${PLAN} Routing uses OSPF process 1, area 0 (R1 1.1.1.1, DSW1 2.2.2.2); R1 is the DHCP server and does PAT for 192.168.0.0/16. The help desk reports: users and guests have no internet, guests sometimes get no address, users who do get an address can't leave their VLAN, and guests can reach the file server, which they never should. Fix every fault without removing any feature.`,
    flagWord: "ccna_master_fixer",
    tasks: [
      {
        title: "Survey the network",
        detail: "Work layer by layer: show etherchannel summary and show interfaces trunk on the switches, show ip interface brief and show ip route on DSW1, show ip ospf neighbor and show ip nat statistics on R1, show ip dhcp pool on R1, and show access-lists on DSW1.",
        check: all(
          ran("asw1", /^show etherchannel summary$/),
          ran("dsw1", /^show interfaces trunk$/),
          ran("dsw1", /^show ip route/),
          ran("r1", /^show ip ospf neighbor$/),
          ran("r1", /^show ip nat statistics$/),
          ran("dsw1", /^show (ip )?access-lists/)
        ),
      },
      {
        title: "Layer 2: the bundle",
        detail: "One end of port-channel 1 doesn't negotiate. Make both ends use LACP with both links bundled.",
        check: all(bundled("dsw1", 1, 2, "LACP"), bundled("asw1", 1, 2, "LACP")),
      },
      {
        title: "Layer 2: the trunk",
        detail: "The port-channel trunk on DSW1 is missing a VLAN. Make it carry VLANs 10 and 20.",
        check: all(allowedIncludes("dsw1", "Port-channel1", [10, 20]), allowedIncludes("asw1", "Port-channel1", [10, 20]), trunk("dsw1", "Port-channel1")),
      },
      {
        title: "Routing: the adjacency",
        detail: "R1 and DSW1 never reach FULL. Find the setting that doesn't match across the link and fix it (OSPF defaults are the standard here).",
        check: all(ospfHelloIs("r1", "GigabitEthernet0/1", 10), ospfHelloIs("dsw1", "GigabitEthernet1/0/24", 10), ospfNbrFull("r1", "2.2.2.2")),
      },
      {
        title: "Routing: the way out",
        detail: "With OSPF up, DSW1 still has no route to the internet. R1 has a default route but doesn't share it. Fix that.",
        check: routeIs("dsw1", "0.0.0.0", 0, "O*E2"),
      },
      {
        title: "Services: DHCP",
        detail: "Guests' DHCP requests never reach R1, and users get the wrong default gateway. Fix the relay on DSW1 and the USERS pool on R1, then run ipconfig /renew on both PCs.",
        check: all(
          helperAddress("dsw1", "Vlan20", "10.0.0.1"),
          dhcpPool("r1", "192.168.10.0", "192.168.10.1"),
          dhcpLeased("pc1", "192.168.10.0", MASK24),
          dhcpLeased("pc2", "192.168.20.0", MASK24),
          pcGateway("pc1", "192.168.10.1"),
          pcGateway("pc2", "192.168.20.1")
        ),
      },
      {
        title: "Services: NAT",
        detail: "The PAT rule only translates part of the network. Correct access list 1 so that it matches 192.168.0.0/16.",
        check: all(aclPermitsNet("r1", "1", "192.168.0.0", "0.0.255.255"), reaches("pc1", "8.8.8.8"), reaches("pc2", "8.8.8.8")),
      },
      {
        title: "Security: guest isolation",
        detail: "GUEST-IN on the VLAN 20 SVI is meant to stop guests reaching VLAN 10, but guests still reach the file server. Read the ACL's order and fix it, keeping it applied inbound on Vlan20.",
        check: all(aclApplied("dsw1", "Vlan20", "in", "GUEST-IN"), blocked("pc2", "192.168.10.100"), reaches("pc2", "8.8.8.8")),
      },
      {
        title: "Verify end to end",
        detail: "PC1, PC2 and SRV reach 8.8.8.8, PC1 reaches SRV, and PC2 can't reach SRV.",
        check: all(
          reaches("pc1", "8.8.8.8"),
          reaches("pc2", "8.8.8.8"),
          reaches("srv", "8.8.8.8"),
          reaches("pc1", "192.168.10.100"),
          blocked("pc2", "192.168.10.100"),
          not(aclEntry("r1", "1", "permit", "192.168.0.0", "0.0.0.255"))
        ),
      },
    ],
    devices: [
      dhcpPc("pc1", "PC1"),
      dhcpPc("pc2", "PC2"),
      pc("srv", "SRV", "192.168.10.100", "192.168.10.1"),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: [
          "hostname R1",
          "interface gigabitethernet0/0",
          "ip address 203.0.113.2 255.255.255.252",
          "ip nat outside",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ip address 10.0.0.1 255.255.255.252",
          "ip nat inside",
          "ip ospf hello-interval 5",
          "no shutdown",
          "exit",
          "ip route 0.0.0.0 0.0.0.0 203.0.113.1",
          "router ospf 1",
          "router-id 1.1.1.1",
          "network 10.0.0.0 0.0.0.3 area 0",
          "exit",
          "access-list 1 permit 192.168.0.0 0.0.0.255",
          "ip nat inside source list 1 interface gigabitethernet0/0 overload",
          "ip dhcp excluded-address 192.168.10.1 192.168.10.10",
          "ip dhcp excluded-address 192.168.20.1 192.168.20.10",
          "ip dhcp pool USERS",
          "network 192.168.10.0 255.255.255.0",
          "default-router 192.168.10.254",
          "dns-server 8.8.8.8",
          "ip dhcp pool GUESTS",
          "network 192.168.20.0 255.255.255.0",
          "default-router 192.168.20.1",
          "dns-server 8.8.8.8",
        ],
      },
      {
        id: "dsw1",
        label: "DSW1",
        model: "3650",
        preset: [
          "hostname DSW1",
          "ip routing",
          "spanning-tree mode rapid-pvst",
          "spanning-tree vlan 10,20 root primary",
          "vlan 10",
          "name USERS",
          "vlan 20",
          "name GUESTS",
          "exit",
          "ip access-list extended GUEST-IN",
          "permit ip any any",
          "deny ip 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255",
          "exit",
          "interface range gigabitethernet1/0/1 - 2",
          "channel-group 1 mode active",
          "interface port-channel 1",
          "switchport mode trunk",
          "switchport trunk allowed vlan 10",
          "interface vlan 10",
          "ip address 192.168.10.1 255.255.255.0",
          "ip helper-address 10.0.0.1",
          "no shutdown",
          "interface vlan 20",
          "ip address 192.168.20.1 255.255.255.0",
          "ip helper-address 10.0.0.5",
          "ip access-group GUEST-IN in",
          "no shutdown",
          "interface gigabitethernet1/0/24",
          "no switchport",
          "ip address 10.0.0.2 255.255.255.252",
          "no shutdown",
          "router ospf 1",
          "router-id 2.2.2.2",
          "network 10.0.0.0 0.0.0.3 area 0",
          "network 192.168.10.0 0.0.0.255 area 0",
          "network 192.168.20.0 0.0.0.255 area 0",
          "passive-interface vlan 10",
          "passive-interface vlan 20",
        ],
      },
      {
        id: "asw1",
        label: "ASW1",
        model: "2960",
        preset: [
          "hostname ASW1",
          "spanning-tree mode rapid-pvst",
          "vlan 10",
          "name USERS",
          "vlan 20",
          "name GUESTS",
          "exit",
          "interface fastethernet0/1",
          "switchport mode access",
          "switchport access vlan 10",
          "spanning-tree portfast",
          "spanning-tree bpduguard enable",
          "interface fastethernet0/2",
          "switchport mode access",
          "switchport access vlan 20",
          "spanning-tree portfast",
          "spanning-tree bpduguard enable",
          "interface fastethernet0/3",
          "switchport mode access",
          "switchport access vlan 10",
          "spanning-tree portfast",
          "spanning-tree bpduguard enable",
          "interface range gigabitethernet0/1 - 2",
          "channel-group 1 mode on",
          "interface port-channel 1",
          "switchport mode trunk",
        ],
      },
      ISP,
    ],
    links: LINKS,
    start: "r1",
  },
];

/* ---------------- Hints ---------------- */
type Hint = [string, string][];
const note = (text: string): [string, string] => ["", `— ${text} —`];

const HINTS: Record<string, Hint[]> = {
  "master-build": [
    [["DSW1(config)#", "vlan 10"], ["DSW1(config-vlan)#", "name USERS"], ["DSW1(config-vlan)#", "vlan 20"], ["DSW1(config-vlan)#", "name GUESTS"], note("same on ASW1")],
    [
      ["ASW1(config)#", "interface range fa0/1 , fa0/3"],
      ["ASW1(config-if-range)#", "switchport mode access"],
      ["ASW1(config-if-range)#", "switchport access vlan 10"],
      ["ASW1(config-if-range)#", "spanning-tree portfast"],
      ["ASW1(config-if-range)#", "spanning-tree bpduguard enable"],
      note("then Fa0/2 the same way in VLAN 20"),
    ],
    [["DSW1(config)#", "interface range g1/0/1 - 2"], ["DSW1(config-if-range)#", "channel-group 1 mode active"], ["ASW1(config)#", "interface range g0/1 - 2"], ["ASW1(config-if-range)#", "channel-group 1 mode active"], ["ASW1#", "show etherchannel summary"]],
    [["DSW1(config)#", "interface port-channel 1"], ["DSW1(config-if)#", "switchport mode trunk"], ["DSW1(config-if)#", "switchport trunk allowed vlan 10,20"], note("same on ASW1"), ["ASW1#", "show interfaces trunk"]],
    [["DSW1(config)#", "spanning-tree vlan 10,20 root primary"], ["ASW1#", "show spanning-tree vlan 10"]],
    [["DSW1(config)#", "ip routing"], ["DSW1(config)#", "interface vlan 10"], ["DSW1(config-if)#", "ip address 192.168.10.1 255.255.255.0"], ["DSW1(config-if)#", "no shutdown"], note("then interface vlan 20 with 192.168.20.1")],
    [
      ["DSW1(config)#", "interface g1/0/24"],
      ["DSW1(config-if)#", "no switchport"],
      ["DSW1(config-if)#", "ip address 10.0.0.2 255.255.255.252"],
      ["R1(config)#", "interface g0/1"],
      ["R1(config-if)#", "ip address 10.0.0.1 255.255.255.252"],
      ["R1(config-if)#", "no shutdown"],
      ["R1(config)#", "interface g0/0"],
      ["R1(config-if)#", "ip address 203.0.113.2 255.255.255.252"],
      ["R1(config-if)#", "no shutdown"],
    ],
    [
      ["R1(config)#", "router ospf 1"],
      ["R1(config-router)#", "router-id 1.1.1.1"],
      ["R1(config-router)#", "network 10.0.0.0 0.0.0.3 area 0"],
      ["DSW1(config)#", "router ospf 1"],
      ["DSW1(config-router)#", "router-id 2.2.2.2"],
      ["DSW1(config-router)#", "network 10.0.0.0 0.0.0.3 area 0"],
      ["DSW1(config-router)#", "network 192.168.10.0 0.0.0.255 area 0"],
      ["DSW1(config-router)#", "network 192.168.20.0 0.0.0.255 area 0"],
      ["DSW1(config-router)#", "passive-interface vlan 10"],
      ["DSW1(config-router)#", "passive-interface vlan 20"],
    ],
    [["R1(config)#", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"], ["R1(config)#", "router ospf 1"], ["R1(config-router)#", "default-information originate"], ["DSW1#", "show ip route ospf"]],
    [
      ["R1(config)#", "ip dhcp excluded-address 192.168.10.1 192.168.10.10"],
      ["R1(config)#", "ip dhcp pool USERS"],
      ["R1(dhcp-config)#", "network 192.168.10.0 255.255.255.0"],
      ["R1(dhcp-config)#", "default-router 192.168.10.1"],
      ["R1(dhcp-config)#", "dns-server 8.8.8.8"],
      note("same for GUESTS and 192.168.20.0"),
      ["DSW1(config)#", "interface vlan 10"],
      ["DSW1(config-if)#", "ip helper-address 10.0.0.1"],
      note("and on interface vlan 20"),
      ["C:\\>", "ipconfig /renew"],
    ],
    [
      ["R1(config)#", "access-list 1 permit 192.168.0.0 0.0.255.255"],
      ["R1(config)#", "ip nat inside source list 1 interface g0/0 overload"],
      ["R1(config)#", "interface g0/1"],
      ["R1(config-if)#", "ip nat inside"],
      ["R1(config)#", "interface g0/0"],
      ["R1(config-if)#", "ip nat outside"],
    ],
    [
      ["DSW1(config)#", "ip access-list extended GUEST-IN"],
      ["DSW1(config-ext-nacl)#", "deny ip 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255"],
      ["DSW1(config-ext-nacl)#", "permit ip any any"],
      ["DSW1(config)#", "interface vlan 20"],
      ["DSW1(config-if)#", "ip access-group GUEST-IN in"],
    ],
    [
      ["ASW1(config)#", "interface fa0/1"],
      ["ASW1(config-if)#", "switchport port-security"],
      ["ASW1(config-if)#", "switchport port-security maximum 2"],
      ["ASW1(config-if)#", "switchport port-security mac-address sticky"],
      ["ASW1(config-if)#", "switchport port-security violation restrict"],
    ],
    [
      ["R1(config)#", "ip domain-name passpath.lab"],
      ["R1(config)#", "username admin secret Admin123"],
      ["R1(config)#", "crypto key generate rsa modulus 2048"],
      ["R1(config)#", "ip ssh version 2"],
      ["R1(config)#", "line vty 0 4"],
      ["R1(config-line)#", "login local"],
      ["R1(config-line)#", "transport input ssh"],
    ],
    [
      note("test first: PC1's first frames teach ASW1 its sticky MAC address, which is added to the running config"),
      ["C:\\>", "ping 8.8.8.8"],
      note("then save (write memory, wr, do wr and copy run start all do the same)"),
      ["R1#", "copy running-config startup-config"],
      ["DSW1#", "copy running-config startup-config"],
      ["ASW1#", "copy running-config startup-config"],
    ],
  ],
  "master-troubleshoot": [
    [["ASW1#", "show etherchannel summary"], ["DSW1#", "show interfaces trunk"], ["DSW1#", "show ip route"], ["R1#", "show ip ospf neighbor"], ["R1#", "show ip nat statistics"], ["DSW1#", "show access-lists"]],
    [note("ASW1's members are mode on, DSW1's active"), ["ASW1(config)#", "interface range g0/1 - 2"], ["ASW1(config-if-range)#", "no channel-group 1"], ["ASW1(config-if-range)#", "channel-group 1 mode passive"], ["ASW1(config)#", "interface port-channel 1"], ["ASW1(config-if)#", "switchport mode trunk"]],
    [["DSW1(config)#", "interface port-channel 1"], ["DSW1(config-if)#", "switchport trunk allowed vlan 10,20"]],
    [["R1#", "show ip ospf interface g0/1"], note("Hello 5 on R1, 10 on DSW1"), ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "no ip ospf hello-interval"]],
    [["R1(config)#", "router ospf 1"], ["R1(config-router)#", "default-information originate"]],
    [
      ["DSW1(config)#", "interface vlan 20"],
      ["DSW1(config-if)#", "no ip helper-address 10.0.0.5"],
      ["DSW1(config-if)#", "ip helper-address 10.0.0.1"],
      ["R1(config)#", "ip dhcp pool USERS"],
      ["R1(dhcp-config)#", "default-router 192.168.10.1"],
      ["C:\\>", "ipconfig /renew"],
    ],
    [note("0.0.0.255 only matches 192.168.0.x"), ["R1(config)#", "no access-list 1"], ["R1(config)#", "access-list 1 permit 192.168.0.0 0.0.255.255"]],
    [note("permit ip any any is line 10, so the deny is never reached"), ["DSW1(config)#", "ip access-list extended GUEST-IN"], ["DSW1(config-ext-nacl)#", "no 10"], ["DSW1(config-ext-nacl)#", "30 permit ip any any"], ["DSW1#", "show access-lists GUEST-IN"]],
    [["C:\\>", "ping 8.8.8.8"], ["C:\\>", "ping 192.168.10.100"], note("from PC2 this must fail")],
  ],
};

for (const lab of MASTER_LABS) lab.tasks.forEach((task, index) => (task.hint = HINTS[lab.id]?.[index]));

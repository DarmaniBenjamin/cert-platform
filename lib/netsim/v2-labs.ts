import type { LabDeviceSpec, LabSpec } from "./labs";
import { all, ifaceIp, ospf6Full, ospf6Passive, ospf6Rid, ospf6Route, pcGatewayIs, pcIpIs, ran, reaches, reaches6 } from "./checks";

/**
 * Labs written for the CCNA 200-301 v2.0 course. v2.0 asks candidates to troubleshoot far more
 * than v1.1 did, so most of these start broken: the first task finds the faults with show
 * commands, and every other task is checked against the live network, so any correct fix counts.
 */

const pc = (id: string, label: string, ip: string, gateway: string, mask = "255.255.255.0"): LabDeviceSpec => ({ id, label, model: "pc", ip, mask, gateway });

export const V2_LABS: LabSpec[] = [
  {
    id: "ts-ipv4-addressing",
    title: "Troubleshoot IPv4 addressing",
    level: "CCNA",
    topic: "Troubleshooting",
    difficulty: "Medium",
    minutes: 20,
    summary: "Three users on two LANs can't reach each other. Find a wrong mask, a wrong default gateway and a router interface in the wrong subnet.",
    scenario:
      "R1 routes between two LANs: Gi0/0 is the office LAN 192.168.10.0/24 (router .1) with PC1 (.11) and PC2 (.12), and Gi0/1 is the lab LAN 192.168.20.0/24 (router .1) with PC3 (.13). Every PC was set up by hand, and R1 has proxy ARP turned off, as most security guides recommend. PC1 reaches its own LAN but nothing in the lab, PC2 can't leave its own LAN, and PC3 can't even reach its gateway.",
    flagWord: "subnets_sorted",
    tasks: [
      {
        title: "Gather the evidence",
        detail: "Run ipconfig on PC1, PC2 and PC3, and show ip interface brief on R1. Compare every address, mask and gateway with the scenario.",
        check: all(ran("pc1", /^ipconfig/), ran("pc2", /^ipconfig/), ran("pc3", /^ipconfig/), ran("r1", /^show ip interface brief$/)),
      },
      {
        title: "Fix PC1's subnet mask",
        detail: "PC1's mask makes the whole of 192.168.x.x look local, so it ARPs for lab hosts instead of sending them to the router. Keep its address and gateway and give it the LAN's /24 mask.",
        check: pcIpIs("pc1", "192.168.10.11", "255.255.255.0"),
      },
      {
        title: "Fix PC2's default gateway",
        detail: "PC2's gateway isn't R1's address on the office LAN. Point it at the router.",
        check: pcGatewayIs("pc2", "192.168.10.1"),
      },
      {
        title: "Fix R1's lab interface",
        detail: "R1 Gi0/1 has the right address but the wrong mask, so PC3 (192.168.20.13) is outside the router's subnet. Give Gi0/1 the lab LAN's /24 mask.",
        check: ifaceIp("r1", "GigabitEthernet0/1", "192.168.20.1", "255.255.255.0"),
      },
      {
        title: "Verify",
        detail: "From PC1 and from PC2, ping PC3 at 192.168.20.13.",
        check: all(reaches("pc1", "192.168.20.13"), reaches("pc2", "192.168.20.13")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "192.168.10.11", "192.168.10.1", "255.255.0.0"),
      pc("pc2", "PC2", "192.168.10.12", "192.168.1.1"),
      pc("pc3", "PC3", "192.168.20.13", "192.168.20.1"),
      { id: "s1", label: "S1", model: "2960", preset: ["hostname S1"] },
      { id: "s2", label: "S2", model: "2960", preset: ["hostname S2"] },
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
          "ip address 192.168.20.1 255.255.255.252",
          "no shutdown",
        ],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "s1", "GigabitEthernet0/1"],
      ["r1", "GigabitEthernet0/1", "s2", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "s1", "FastEthernet0/1"],
      ["pc2", "FastEthernet0", "s1", "FastEthernet0/2"],
      ["pc3", "FastEthernet0", "s2", "FastEthernet0/1"],
    ],
    start: "pc1",
  },
  {
    id: "ospfv3-single-area",
    title: "Single-area OSPFv3 for IPv6",
    level: "CCNA",
    topic: "Routing",
    difficulty: "Medium",
    minutes: 30,
    summary: "Bring two IPv6-only routers into OSPFv3 area 0: set router IDs by hand, enable OSPFv3 per interface, make the LANs passive and read the IPv6 routes.",
    scenario:
      "R1 already runs OSPFv3 process 1 in area 0. R2 and R3 are new and have no IPv4 addresses, so OSPFv3 can't choose a router ID on its own. Bring both into area 0 so PC1 and PC3 can reach each other over IPv6. The PCs configure themselves with SLAAC once their router sends router advertisements.",
    flagWord: "ospfv3_area0",
    tasks: [
      {
        title: "Give R2 a router ID",
        detail: "On R2 start ipv6 router ospf 1. With no IPv4 address it logs %OSPFv3-4-NORTRID. Set router-id 2.2.2.2 under the process.",
        check: ospf6Rid("r2", "2.2.2.2"),
      },
      {
        title: "Form the R1–R2 adjacency",
        detail: "OSPFv3 is enabled on interfaces, not with network statements. Put R2 G0/0/0 in area 0 with ipv6 ospf 1 area 0. R1 must list R2 as FULL in show ipv6 ospf neighbor.",
        check: all(ospf6Full("r1", "2.2.2.2"), ospf6Full("r2", "1.1.1.1")),
      },
      {
        title: "Bring R3 into area 0",
        detail: "R3 isn't routing IPv6 yet. Enable ipv6 unicast-routing, start OSPFv3 process 1 with router-id 3.3.3.3 and put G0/1 and G0/0 in area 0. Put R2 G0/0/1 in area 0 too.",
        check: all(ospf6Rid("r3", "3.3.3.3"), ospf6Full("r3", "2.2.2.2"), ospf6Full("r2", "3.3.3.3")),
      },
      {
        title: "Silence the LANs",
        detail: "No routers live on the PC LANs. Make G0/0 passive under ipv6 router ospf 1 on R1 and on R3.",
        check: all(ospf6Passive("r1", "GigabitEthernet0/0"), ospf6Passive("r3", "GigabitEthernet0/0")),
      },
      {
        title: "Verify the IPv6 routes",
        detail: "show ipv6 route ospf on R1 must list 2001:db8:acad:3::/64 as an O route via R2's link-local address, and R3 must learn 2001:db8:acad:1::/64. Then ping PC3 from PC1 (find PC3's address with ipconfig).",
        check: all(ospf6Route("r1", "2001:db8:acad:3::", 64, "O"), ospf6Route("r3", "2001:db8:acad:1::", 64, "O"), ran("r1", /^show ipv6 route ospf/), reaches6("pc1", "pc3")),
      },
    ],
    devices: [
      pc("pc1", "PC1", "", "", ""),
      pc("pc3", "PC3", "", "", ""),
      {
        id: "r1",
        label: "R1",
        model: "2911",
        preset: [
          "hostname R1",
          "ipv6 unicast-routing",
          "interface gigabitethernet0/0",
          "ipv6 address 2001:db8:acad:1::1/64",
          "ipv6 address fe80::1 link-local",
          "no shutdown",
          "interface gigabitethernet0/1",
          "ipv6 address 2001:db8:acad:12::1/64",
          "ipv6 address fe80::1 link-local",
          "no shutdown",
          "interface loopback0",
          "ip address 1.1.1.1 255.255.255.255",
          "ipv6 router ospf 1",
          "interface gigabitethernet0/0",
          "ipv6 ospf 1 area 0",
          "interface gigabitethernet0/1",
          "ipv6 ospf 1 area 0",
        ],
      },
      {
        id: "r2",
        label: "R2",
        model: "4331",
        preset: [
          "hostname R2",
          "ipv6 unicast-routing",
          "interface gigabitethernet0/0/0",
          "ipv6 address 2001:db8:acad:12::2/64",
          "ipv6 address fe80::2 link-local",
          "no shutdown",
          "interface gigabitethernet0/0/1",
          "ipv6 address 2001:db8:acad:23::1/64",
          "ipv6 address fe80::2 link-local",
          "no shutdown",
        ],
      },
      {
        id: "r3",
        label: "R3",
        model: "2911",
        preset: [
          "hostname R3",
          "interface gigabitethernet0/1",
          "ipv6 address 2001:db8:acad:23::2/64",
          "ipv6 address fe80::3 link-local",
          "no shutdown",
          "interface gigabitethernet0/0",
          "ipv6 address 2001:db8:acad:3::1/64",
          "ipv6 address fe80::3 link-local",
          "no shutdown",
        ],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/1", "r2", "GigabitEthernet0/0/0"],
      ["r2", "GigabitEthernet0/0/1", "r3", "GigabitEthernet0/1"],
      ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/0"],
      ["pc3", "FastEthernet0", "r3", "GigabitEthernet0/0"],
    ],
    start: "r2",
  },
];

/* Hints: the commands that reveal each fault, then one way to fix it. */
type Hint = [string, string][];
const look = (text: string): [string, string] => ["", `— ${text} —`];

const HINTS: Record<string, Hint[]> = {
  "ospfv3-single-area": [
    [["R2>", "enable"], ["R2#", "configure terminal"], ["R2(config)#", "ipv6 router ospf 1"], ["R2(config-rtr)#", "router-id 2.2.2.2"]],
    [["R2(config)#", "interface gigabitethernet0/0/0"], ["R2(config-if)#", "ipv6 ospf 1 area 0"], ["R2#", "show ipv6 ospf neighbor"]],
    [["R2(config)#", "interface gigabitethernet0/0/1"], ["R2(config-if)#", "ipv6 ospf 1 area 0"], look("on R3"), ["R3(config)#", "ipv6 unicast-routing"], ["R3(config)#", "ipv6 router ospf 1"], ["R3(config-rtr)#", "router-id 3.3.3.3"], ["R3(config)#", "interface range gigabitethernet0/0 - 1"], ["R3(config-if-range)#", "ipv6 ospf 1 area 0"]],
    [["R3(config)#", "ipv6 router ospf 1"], ["R3(config-rtr)#", "passive-interface gigabitethernet0/0"], look("the same on R1")],
    [["R1#", "show ipv6 route ospf"], look("on PC3, run ipconfig; then from PC1"), ["C:\\>", "ping 2001:db8:acad:3:..."]],
  ],
  "ts-ipv4-addressing": [
    [["C:\\>", "ipconfig"], look("on each PC: read the mask and the gateway"), ["R1#", "show ip interface brief"], ["R1#", "show running-config interface gigabitethernet0/1"], look("compare the mask")],
    [["C:\\>", 'netsh interface ip set address "Ethernet" static 192.168.10.11 255.255.255.0 192.168.10.1'], look("on PC1")],
    [["C:\\>", 'netsh interface ip set address "Ethernet" static 192.168.10.12 255.255.255.0 192.168.10.1'], look("on PC2")],
    [["R1(config)#", "interface gigabitethernet0/1"], ["R1(config-if)#", "ip address 192.168.20.1 255.255.255.0"]],
    [["C:\\>", "ping 192.168.20.13"], look("on PC1, then on PC2")],
  ],
};

for (const lab of V2_LABS) lab.tasks.forEach((task, index) => (task.hint = HINTS[lab.id]?.[index]));

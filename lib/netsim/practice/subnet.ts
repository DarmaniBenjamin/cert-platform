import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK25, MASK26, MASK30, dev, ifc, on, pc, type Practice } from "./kit";

/*
 * Subnetting put to work: carve 172.16.10.0/24 with VLSM and address R1 from the plan.
 *
 *   PC-A ── R1 Gi0/0   LAN A: 100 hosts → 172.16.10.0/25
 *   PC-B ── R1 Gi0/1   LAN B:  50 hosts → 172.16.10.128/26
 *           R1 Gi0/2 ── R2 Gi0/0   link → 172.16.10.192/30 (R2 is .194)
 *   R2 has 10.99.99.1 (Loopback0) and routes 172.16.10.0/24 back to R1.
 */


const R2: LabDeviceSpec = dev("r2", "R2", "2911", [
  ...ifc("gigabitethernet0/0", "172.16.10.194", MASK30),
  "interface loopback 0",
  "ip address 10.99.99.1 255.255.255.255",
  "exit",
  "ip route 172.16.10.0 255.255.255.0 172.16.10.193",
]);

const links: Practice["links"] = [
  ["pca", "FastEthernet0", "r1", "GigabitEthernet0/0"],
  ["pcb", "FastEthernet0", "r1", "GigabitEthernet0/1"],
  ["r1", "GigabitEthernet0/2", "r2", "GigabitEthernet0/0"],
];

const PLAN =
  "Network. You have 172.16.10.0/24. LAN A on R1 Gi0/0 needs 100 hosts and LAN B on R1 Gi0/1 needs 50 hosts. The link from R1 Gi0/2 to R2 needs 2 addresses. Allocate biggest first from the start of the block, each subnet as small as possible, with R1 taking the first usable address of each LAN. R2 already uses the last usable address of the link and has a test address, 10.99.99.1. PC-A is 172.16.10.100 and PC-B is 172.16.10.170, already set up with the masks and gateways from that plan.";

const devices = (): LabDeviceSpec[] => [
  pc("pca", "PC-A", "172.16.10.100", "172.16.10.1", MASK25),
  pc("pcb", "PC-B", "172.16.10.170", "172.16.10.129", MASK26),
  dev("r1", "R1", "2911"),
  R2,
];

const ADDR = {
  a: ["interface g0/0", "ip address 172.16.10.1 255.255.255.128", "no shutdown"],
  b: ["interface g0/1", "ip address 172.16.10.129 255.255.255.192", "no shutdown"],
  link: ["interface g0/2", "ip address 172.16.10.193 255.255.255.252", "no shutdown", "exit"],
};
const G0 = "GigabitEthernet0/0";
const G1 = "GigabitEthernet0/1";
const G2 = "GigabitEthernet0/2";

export const SUBNET_PRACTICE: Practice[] = [
  {
    id: "p-subnet-plan",
    topic: "Fundamentals",
    student: ["r1"],
    links,
    start: "r1",
    devices: devices(),
    build: {
      title: "Subnetting practice: plan a /24 with VLSM and address the router",
      difficulty: "Medium",
      minutes: 20,
      summary: "Work out a VLSM plan for two LANs and a link, then configure R1 from it. The PCs and R2 are already set up from the same plan, so a wrong subnet shows up straight away.",
      scenario: `R1 is new and has no addresses. Work out the plan on paper first, then configure it. ${PLAN}`,
      flagWord: "subnet_plan",
      tasks: [
        {
          title: "LAN A: 100 hosts",
          detail: "The smallest block for 100 hosts, starting at 172.16.10.0. Put R1's Gi0/0 on its first usable address, with the matching mask, and bring it up. PC-A must reach R1.",
          check: c.all(c.ifaceIp("r1", G0, "172.16.10.1", MASK25), c.ifaceUp("r1", G0), c.reaches("pca", "172.16.10.1")),
          do: on("r1", ...ADDR.a),
        },
        {
          title: "LAN B: 50 hosts",
          detail: "The next block, right after LAN A, sized for 50 hosts. R1's Gi0/1 gets its first usable address. PC-B must reach R1.",
          check: c.all(c.ifaceIp("r1", G1, "172.16.10.129", MASK26), c.ifaceUp("r1", G1), c.reaches("pcb", "172.16.10.129")),
          do: on("r1", ...ADDR.b),
        },
        {
          title: "The link to R2",
          detail: "The next block after LAN B, sized for 2 hosts. R1's Gi0/2 takes the first usable address (R2 has the other). R1 must reach R2.",
          check: c.all(c.ifaceIp("r1", G2, "172.16.10.193", MASK30), c.reaches("r1", "172.16.10.194")),
          do: on("r1", ...ADDR.link),
        },
        {
          title: "Out through R2",
          detail: "Give R1 a default route to R2, then ping 10.99.99.1 from both PCs.",
          check: c.all(c.staticRoute("r1", "0.0.0.0", "0.0.0.0", "172.16.10.194"), c.reaches("pca", "10.99.99.1"), c.reaches("pcb", "10.99.99.1")),
          do: [...on("r1", "ip route 0.0.0.0 0.0.0.0 172.16.10.194"), ...on("pca", "ping 10.99.99.1"), ...on("pcb", "ping 10.99.99.1")],
        },
        {
          title: "Check your plan",
          detail: "show ip interface brief and show ip route connected on R1: three connected subnets, /25, /26 and /30, with no overlap.",
          check: c.ran("r1", /^(do )?show ip (interface brief|route)/),
          do: on("r1", "do show ip route connected"),
        },
      ],
    },
    fix: {
      title: "Subnetting troubleshooting: three addressing mistakes",
      difficulty: "Medium",
      minutes: 20,
      summary: "Wrong masks and an address in the wrong subnet: the classic subnetting faults that leave interfaces up but traffic going nowhere.",
      scenario: `Someone configured R1 from a plan they worked out in a hurry. Every interface is up/up, but neither PC can reach R1 and R1 can't reach R2. Use the plan to find what's wrong. ${PLAN}`,
      flagWord: "subnet_fixed",
      faults: [
        { device: "r1", after: "interface g0/0", find: "ip address 172.16.10.1 255.255.255.128", with: ["ip address 172.16.10.1 255.255.255.192"] },
        { device: "r1", after: "interface g0/1", find: "ip address 172.16.10.129 255.255.255.192", with: ["ip address 172.16.10.129 255.255.255.224"] },
        { device: "r1", after: "interface g0/2", find: "ip address 172.16.10.193 255.255.255.252", with: ["ip address 172.16.10.197 255.255.255.252"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip interface brief and show running-config | section interface on R1. Write down each interface's subnet (network to broadcast) and compare it with the plan and with the PCs' addresses.",
          check: c.ran("r1", /^(do )?show (ip interface brief|running-config|ip route)/),
          do: on("r1", "do show running-config | section interface"),
        },
        {
          title: "PC-A is outside R1's subnet",
          detail: "With R1's current mask on Gi0/0, which addresses does LAN A cover? Is 172.16.10.100 one of them?",
          check: c.all(c.ifaceIp("r1", G0, "172.16.10.1", MASK25), c.reaches("pca", "172.16.10.1")),
          do: on("r1", "interface g0/0", "ip address 172.16.10.1 255.255.255.128"),
        },
        {
          title: "PC-B is outside R1's subnet",
          detail: "Same question on Gi0/1 for PC-B at 172.16.10.170. LAN B needs 50 hosts.",
          check: c.all(c.ifaceIp("r1", G1, "172.16.10.129", MASK26), c.reaches("pcb", "172.16.10.129")),
          do: on("r1", "interface g0/1", "ip address 172.16.10.129 255.255.255.192"),
        },
        {
          title: "R1 and R2 are in different subnets",
          detail: "R2 is 172.16.10.194/30. Which /30 is that in, and is R1's address in the same one?",
          check: c.all(c.ifaceIp("r1", G2, "172.16.10.193", MASK30), c.reaches("r1", "172.16.10.194")),
          do: on("r1", "interface g0/2", "ip address 172.16.10.193 255.255.255.252", "exit"),
        },
        {
          title: "Verify",
          detail: "Both PCs ping 10.99.99.1.",
          check: c.all(c.reaches("pca", "10.99.99.1"), c.reaches("pcb", "10.99.99.1")),
          do: [...on("pca", "ping 10.99.99.1"), ...on("pcb", "ping 10.99.99.1")],
        },
      ],
    },
  },
];


import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, dev, ifc, on, pc, type Practice } from "./kit";

/*
 * First hop redundancy practice: two routers share the LAN's gateway with HSRP, and OSPF
 * carries traffic to a core router whatever happens.
 *
 *      PC1, PC2 ── SW1 ── R1 (.2) ─10.1.13/30─┐
 *                   └──── R2 (.3) ─10.1.23/30─┴ CORE (server 10.255.255.1)
 */

const ospf = (rid: string, wan: string) => ["router ospf 1", `router-id ${rid}`, `network ${wan} 0.0.0.3 area 0`, "network 192.168.1.0 0.0.0.255 area 0", "passive-interface gigabitethernet0/1", "exit"];
const R1 = [...ifc("gigabitethernet0/0", "10.1.13.1", MASK30), ...ifc("gigabitethernet0/1", "192.168.1.2", MASK24), "exit", ...ospf("1.1.1.1", "10.1.13.0")];
const R2 = [...ifc("gigabitethernet0/0", "10.1.23.1", MASK30), ...ifc("gigabitethernet0/1", "192.168.1.3", MASK24), "exit", ...ospf("2.2.2.2", "10.1.23.0")];
const CORE: LabDeviceSpec = dev("core", "CORE", "2911", [
  ...ifc("gigabitethernet0/0", "10.1.13.2", MASK30),
  ...ifc("gigabitethernet0/1", "10.1.23.2", MASK30),
  "interface loopback 0",
  "ip address 10.255.255.1 255.255.255.255",
  "exit",
  "router ospf 1",
  "router-id 9.9.9.9",
  "network 10.1.13.0 0.0.0.3 area 0",
  "network 10.1.23.0 0.0.0.3 area 0",
  "network 10.255.255.1 0.0.0.0 area 0",
  "exit",
]);

const PLAN =
  "Network. LAN 192.168.1.0/24 on SW1: PC1 .11 and PC2 .12, both using gateway 192.168.1.1, an address no router owns yet. R1 Gi0/1 is .2 and R2 Gi0/1 is .3. R1 Gi0/0 and R2 Gi0/0 connect to CORE (10.1.13.0/30 and 10.1.23.0/30), which has the server address 10.255.255.1. OSPF already runs on all three routers.";

const devices = (r1: string[] = [], r2: string[] = []): LabDeviceSpec[] => [
  pc("pc1", "PC1", "192.168.1.11", "192.168.1.1"),
  pc("pc2", "PC2", "192.168.1.12", "192.168.1.1"),
  dev("r1", "R1", "2911", [...R1, ...r1]),
  dev("r2", "R2", "2911", [...R2, ...r2]),
  CORE,
  dev("sw1", "SW1", "2960"),
];
const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["r2", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/2"],
  ["r1", "GigabitEthernet0/0", "core", "GigabitEthernet0/0"],
  ["r2", "GigabitEthernet0/0", "core", "GigabitEthernet0/1"],
  ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["pc2", "FastEthernet0", "sw1", "FastEthernet0/2"],
];
const G1 = "GigabitEthernet0/1";

export const FHRP_PRACTICE: Practice[] = [
  {
    id: "p-hsrp",
    topic: "Routing",
    student: ["r1", "r2"],
    devices: devices(),
    links,
    start: "r1",
    build: {
      title: "HSRP practice: a gateway that survives a router",
      difficulty: "Medium",
      minutes: 20,
      summary: "Share a virtual gateway between two routers with HSRP, make one active with priority and preemption, and test failover.",
      scenario: `PC1 and PC2 point at 192.168.1.1, which nobody owns, so they can't leave the LAN. Make 192.168.1.1 an HSRP virtual IP (group 1) shared by R1 and R2, with R1 active whenever it's up. ${PLAN}`,
      flagWord: "hsrp",
      tasks: [
        {
          title: "R1",
          detail: "On R1 Gi0/1: standby 1 ip 192.168.1.1, standby 1 priority 110, standby 1 preempt. Preempt lets R1 take the role back after it recovers.",
          check: c.hsrp("r1", G1, 1, { ip: "192.168.1.1", priority: 110, preempt: true }),
          do: on("r1", "interface g0/1", "standby 1 ip 192.168.1.1", "standby 1 priority 110", "standby 1 preempt"),
        },
        {
          title: "R2",
          detail: "On R2 Gi0/1: standby 1 ip 192.168.1.1 (default priority 100).",
          check: c.all(c.hsrp("r1", G1, 1, { state: "Active" }), c.hsrp("r2", G1, 1, { ip: "192.168.1.1", state: "Standby" }), c.reaches("pc1", "10.255.255.1")),
          do: on("r2", "interface g0/1", "standby 1 ip 192.168.1.1"),
        },
        {
          title: "Test the failover",
          detail: "Shut R1 Gi0/1: show standby brief on R2 shows it Active, and PC1 still pings 10.255.255.1 (same gateway address, same virtual MAC). Then no shutdown: R1 takes over again thanks to preempt.",
          check: c.all(c.survivesShut("r1", G1, "pc1", "10.255.255.1", false, true), c.ran("r2", /^show standby/), c.ifaceEnabled("r1", G1), c.hsrp("r1", G1, 1, { state: "Active" })),
          do: [...on("r1", "interface g0/1", "shutdown"), ...on("r2", "show standby brief"), ...on("pc1", "ping 10.255.255.1"), ...on("r1", "interface g0/1", "no shutdown")],
        },
        {
          title: "Verify",
          detail: "show standby brief on R1 (Active, virtual IP 192.168.1.1). PC1 and PC2 ping 10.255.255.1.",
          check: c.all(c.ran("r1", /^show standby/), c.reaches("pc1", "10.255.255.1"), c.reaches("pc2", "10.255.255.1")),
          do: [...on("r1", "show standby brief"), ...on("pc1", "ping 10.255.255.1"), ...on("pc2", "ping 10.255.255.1")],
        },
      ],
    },
    fix: {
      title: "HSRP troubleshooting: two routers, no agreement",
      difficulty: "Medium",
      minutes: 20,
      summary: "HSRP routers in different groups and an active router that lost its priority.",
      scenario: `R1 and R2 should share 192.168.1.1 in HSRP group 1, with R1 active (priority 110, preempt). Both routers say they're active, and R2 is active even when R1 is fine. ${PLAN}`,
      flagWord: "hsrp_fixed",
      faults: [
        { device: "r2", find: "standby 1 ip 192.168.1.1", with: ["standby 2 ip 192.168.1.1"] },
        { device: "r1", find: "standby 1 priority 110", with: ["standby 1 priority 90"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show standby brief on both routers.",
          check: c.all(c.ran("r1", /^show standby/), c.ran("r2", /^show standby/)),
          do: [...on("r1", "show standby brief"), ...on("r2", "show standby brief")],
        },
        {
          title: "Two groups",
          detail: "R2 is in a different HSRP group, so it never hears R1 and makes itself active. Move it to group 1.",
          check: c.hsrp("r2", G1, 1, { ip: "192.168.1.1" }),
          do: on("r2", "interface g0/1", "no standby 2 ip 192.168.1.1", "standby 1 ip 192.168.1.1"),
        },
        {
          title: "R1 should win",
          detail: "R1's priority is below R2's default of 100.",
          check: c.all(c.hsrp("r1", G1, 1, { priority: 110, state: "Active" }), c.hsrp("r2", G1, 1, { state: "Standby" })),
          do: on("r1", "interface g0/1", "standby 1 priority 110"),
        },
        {
          title: "Verify",
          detail: "PC1 and PC2 ping 10.255.255.1, and it still works with R1 Gi0/1 shut (bring it back afterwards).",
          check: c.all(c.reaches("pc1", "10.255.255.1"), c.survivesShut("r1", G1, "pc2", "10.255.255.1", false, true), c.ifaceEnabled("r1", G1)),
          do: [...on("pc1", "ping 10.255.255.1"), ...on("r1", "interface g0/1", "shutdown"), ...on("pc2", "ping 10.255.255.1"), ...on("r1", "interface g0/1", "no shutdown")],
        },
      ],
    },
  },
];

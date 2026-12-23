import type { LabDeviceSpec, LabSpec } from "@/lib/netsim/labs";
import { MASK24, MASK30, dev, dhcpPc, ifc, pc, server } from "@/lib/netsim/practice/kit";

/*
 * Harbour & Pine Market: head office and two stores, joined by carrier circuits running OSPF.
 *
 *            NMS (10.0.10.50)   POS-SRV (10.0.10.20, POS app on tcp/8443)
 *                    \            /
 *                     HQ-SW1 ── HQ-R1 (10.0.10.1, RID 1.1.1.1)
 *                      Gi0/1 10.255.1.1/30    Gi0/2 10.255.2.1/30
 *                         |  circuit CIR-1104      |  circuit CIR-2210
 *        Bayside: S1-R1 Gi0/1 .2 (RID 2.2.2.2)    Harbourfront: S2-R1 Gi0/1 .2 (RID 3.3.3.3)
 *        LAN 10.1.10.0/24, DHCP on S1-R1          LAN 10.2.10.0/24, static tills
 *        S1-SW1: 3 tills + 3 handheld scanners    S2-SW1: 2 tills
 */

/** Every router and switch: the NOC's SSH login (user noc) and a management domain for the keys. */
const MGMT = [
  "ip domain-name harbourpine.local",
  "crypto key generate rsa modulus 2048",
  "ip ssh version 2",
  "username noc privilege 15 secret Noc-Shift-2026",
  "line vty 0 4",
  "login local",
  "transport input ssh",
  "exit",
];

const ospf = (rid: string, ...networks: string[]) => ["router ospf 1", `router-id ${rid}`, ...networks.map((net) => `network ${net} area 0`), "exit"];

export const HARBOUR_DEVICES: LabDeviceSpec[] = [
  dev("hqr", "HQ-R1", "2911", [
    ...MGMT,
    "service timestamps log datetime msec",
    ...ifc("gigabitethernet0/0", "10.0.10.1", MASK24, "description HQ LAN"),
    ...ifc("gigabitethernet0/1", "10.255.1.1", MASK30, "description CIR-1104 to Bayside (Carib Fibre)"),
    ...ifc("gigabitethernet0/2", "10.255.2.1", MASK30, "description CIR-2210 to Harbourfront (Carib Fibre)"),
    "exit",
    ...ospf("1.1.1.1", "10.0.10.0 0.0.0.255", "10.255.1.0 0.0.0.3", "10.255.2.0 0.0.0.3"),
    "router ospf 1",
    "passive-interface gigabitethernet0/0",
    "exit",
  ]),
  dev("hqsw", "HQ-SW1", "2960", [...MGMT, "interface vlan 1", "ip address 10.0.10.2 255.255.255.0", "no shutdown", "exit", "ip default-gateway 10.0.10.1"]),
  server("possrv", "POS-SRV", "10.0.10.20", "10.0.10.1", [8443, 443]),
  pc("nms", "NMS", "10.0.10.50", "10.0.10.1"),

  dev("s1r", "S1-R1", "2911", [
    ...MGMT,
    ...ifc("gigabitethernet0/0", "10.1.10.1", MASK24, "description Bayside store LAN"),
    ...ifc("gigabitethernet0/1", "10.255.1.2", MASK30, "description CIR-1104 to HQ (Carib Fibre)"),
    "exit",
    // The handheld vendor reserved ".1 to .249 for printers" last month, leaving five addresses.
    "ip dhcp excluded-address 10.1.10.1 10.1.10.249",
    "ip dhcp pool BAYSIDE",
    "network 10.1.10.0 255.255.255.0",
    "default-router 10.1.10.1",
    "dns-server 10.0.10.20",
    "exit",
    ...ospf("2.2.2.2", "10.1.10.0 0.0.0.255", "10.255.1.0 0.0.0.3"),
    "router ospf 1",
    "passive-interface gigabitethernet0/0",
    "exit",
  ]),
  dev("s1sw", "S1-SW1", "2960", [...MGMT, "interface vlan 1", "ip address 10.1.10.2 255.255.255.0", "no shutdown", "exit", "ip default-gateway 10.1.10.1"]),
  dhcpPc("t11", "TILL-B1"),
  dhcpPc("t12", "TILL-B2"),
  dhcpPc("t13", "TILL-B3"),
  dhcpPc("hh1", "SCAN-B1"),
  dhcpPc("hh2", "SCAN-B2"),
  dhcpPc("hh3", "SCAN-B3"),

  dev("s2r", "S2-R1", "2911", [
    ...MGMT,
    ...ifc("gigabitethernet0/0", "10.2.10.1", MASK24, "description Harbourfront store LAN"),
    ...ifc("gigabitethernet0/1", "10.255.2.2", MASK30, "description CIR-2210 to HQ (Carib Fibre)"),
    "exit",
    ...ospf("3.3.3.3", "10.2.10.0 0.0.0.255", "10.255.2.0 0.0.0.3"),
  ]),
  dev("s2sw", "S2-SW1", "2960", [...MGMT, "interface vlan 1", "ip address 10.2.10.2 255.255.255.0", "no shutdown", "exit", "ip default-gateway 10.2.10.1"]),
  pc("t21", "TILL-H1", "10.2.10.11", "10.2.10.1"),
  pc("t22", "TILL-H2", "10.2.10.12", "10.2.10.1"),
];

export const HARBOUR_LINKS: LabSpec["links"] = [
  ["hqr", "GigabitEthernet0/0", "hqsw", "GigabitEthernet0/1"],
  ["possrv", "FastEthernet0", "hqsw", "FastEthernet0/1"],
  ["nms", "FastEthernet0", "hqsw", "FastEthernet0/2"],
  ["hqr", "GigabitEthernet0/1", "s1r", "GigabitEthernet0/1"],
  ["hqr", "GigabitEthernet0/2", "s2r", "GigabitEthernet0/1"],
  ["s1r", "GigabitEthernet0/0", "s1sw", "GigabitEthernet0/1"],
  ["t11", "FastEthernet0", "s1sw", "FastEthernet0/1"],
  ["t12", "FastEthernet0", "s1sw", "FastEthernet0/2"],
  ["t13", "FastEthernet0", "s1sw", "FastEthernet0/3"],
  ["hh1", "FastEthernet0", "s1sw", "FastEthernet0/11"],
  ["hh2", "FastEthernet0", "s1sw", "FastEthernet0/12"],
  ["hh3", "FastEthernet0", "s1sw", "FastEthernet0/13"],
  ["s2r", "GigabitEthernet0/0", "s2sw", "GigabitEthernet0/1"],
  ["t21", "FastEthernet0", "s2sw", "FastEthernet0/1"],
  ["t22", "FastEthernet0", "s2sw", "FastEthernet0/2"],
];

/** The network as a lab, so the NOC shift can reuse the simulator, console and live map. */
export const HARBOUR_LAB: LabSpec = {
  id: "noc-harbour",
  title: "Harbour & Pine Market network",
  level: "CCNA",
  topic: "Troubleshooting",
  difficulty: "Medium",
  minutes: 40,
  summary: "Head office and two stores for the NOC shift.",
  scenario: "",
  flagWord: "noc",
  tasks: [],
  devices: HARBOUR_DEVICES,
  links: HARBOUR_LINKS,
  start: "hqr",
};

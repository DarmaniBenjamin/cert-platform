import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, dhcpPc, type Draft } from "./kit";

const PLAN =
  "Plan (IPv4 / IPv6). R1 and R2 (2911) both connect Gi0/1 to SW (2960): R1 to SW Gi0/1, R2 to SW Gi0/2. VLAN 10 PROD 10.70.10.0/24 and 2001:db8:70:10::/64; VLAN 20 OFFICE 10.70.20.0/24 and 2001:db8:70:20::/64. On each VLAN R1 is .2 and R2 is .3, with HSRP group 10 / group 20 sharing the gateway .1; R1 is active for VLAN 10 and R2 for VLAN 20. Both routers use EUI-64 IPv6 addresses on their LAN subinterfaces. WAN: R1 Gi0/0 10.70.1.2/30 and 2001:db8:70:1::2/64, R2 Gi0/0 10.70.2.2/30 and 2001:db8:70:2::2/64 (HQ is .1 and ::1 on each). OSPFv2 and OSPFv3 process 1, area 0, router IDs 1.1.1.1 (R1) and 2.2.2.2 (R2); the LAN subinterfaces are passive. HQ is the DHCP server and runs the ERP system on 10.99.99.99 and 2001:db8:99::99. SW: PLC-1 on Fa0/1 (VLAN 10) and OFFICE-PC on Fa0/2 (VLAN 20), both DHCP and SLAAC.";

const LINKS: LabSpec["links"] = [
  ["r1", "GigabitEthernet0/0", "hq", "GigabitEthernet0/0/0"],
  ["r2", "GigabitEthernet0/0", "hq", "GigabitEthernet0/0/1"],
  ["r1", "GigabitEthernet0/1", "sw", "GigabitEthernet0/1"],
  ["r2", "GigabitEthernet0/1", "sw", "GigabitEthernet0/2"],
  ["plc", "FastEthernet0", "sw", "FastEthernet0/1"],
  ["office", "FastEthernet0", "sw", "FastEthernet0/2"],
];

const HQ: LabDeviceSpec = {
  id: "hq",
  label: "HQ",
  model: "4331",
  preset: [
    "hostname HQ",
    "ipv6 unicast-routing",
    "interface gigabitethernet0/0/0",
    "ip address 10.70.1.1 255.255.255.252",
    "ipv6 address 2001:db8:70:1::1/64",
    "ipv6 ospf 1 area 0",
    "no shutdown",
    "interface gigabitethernet0/0/1",
    "ip address 10.70.2.1 255.255.255.252",
    "ipv6 address 2001:db8:70:2::1/64",
    "ipv6 ospf 1 area 0",
    "no shutdown",
    "interface loopback 0",
    "ip address 10.99.99.99 255.255.255.255",
    "ipv6 address 2001:db8:99::99/128",
    "ipv6 ospf 1 area 0",
    "router ospf 1",
    "router-id 9.9.9.9",
    "network 10.70.1.0 0.0.0.3 area 0",
    "network 10.70.2.0 0.0.0.3 area 0",
    "network 10.99.99.99 0.0.0.0 area 0",
    "ipv6 router ospf 1",
    "router-id 9.9.9.9",
    "exit",
    "ip dhcp excluded-address 10.70.10.1 10.70.10.20",
    "ip dhcp excluded-address 10.70.20.1 10.70.20.20",
    "ip dhcp pool PROD",
    "network 10.70.10.0 255.255.255.0",
    "default-router 10.70.10.1",
    "ip dhcp pool OFFICE",
    "network 10.70.20.0 255.255.255.0",
    "default-router 10.70.20.1",
  ],
};
const HOSTS = [dhcpPc("plc", "PLC-1"), dhcpPc("office", "OFFICE-PC")];
const ALL = ["r1", "r2", "sw"];
const ROUTERS = ["r1", "r2"];

export const FACTORY: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-factory-build",
    title: "Mega build: the factory that can't stop",
    difficulty: "Hard",
    minutes: 90,
    summary: "Two routers sharing the gateways with HSRP on router-on-a-stick subinterfaces, DHCP relayed to a central server, OSPFv2 and OSPFv3 to HQ, EUI-64 addressing, and a pulled-cable failover test.",
    scenario: `A bottling plant's production line stops (and costs money) the moment its PLCs lose the ERP system at HQ. The new design gives the plant two routers, each able to carry both VLANs alone, over both IPv4 and IPv6. R1, R2 and SW are at factory defaults; HQ is live. ${PLAN}`,
    flagWord: "line_keeps_running",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name R1, R2 and SW, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("r1", "R1"), c.hostname("r2", "R2"), c.hostname("sw", "SW"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "The switch",
        detail: "VLAN 10 PROD and VLAN 20 OFFICE. Gi0/1 and Gi0/2 are trunks; Fa0/1 is in VLAN 10 and Fa0/2 in VLAN 20, both with PortFast.",
        check: c.all(c.vlanNamed("sw", 10, "PROD"), c.vlanNamed("sw", 20, "OFFICE"), c.trunk("sw", "GigabitEthernet0/1"), c.trunk("sw", "GigabitEthernet0/2"), c.accessPort("sw", "FastEthernet0/1", 10), c.accessPort("sw", "FastEthernet0/2", 20)),
      },
      {
        title: "Addresses on both protocols",
        detail: "Turn on IPv6 routing on R1 and R2. WAN links and LAN subinterfaces get their IPv4 addresses from the plan; the WAN links get their IPv6 addresses and the LAN subinterfaces use EUI-64 (ipv6 address 2001:db8:70:10::/64 eui-64 and so on).",
        check: c.all(
          ...ROUTERS.map((id) => c.ipv6Routing(id)),
          c.ifaceIp("r1", "GigabitEthernet0/1.10", "10.70.10.2", MASK24),
          c.ifaceIp("r2", "GigabitEthernet0/1.20", "10.70.20.3", MASK24),
          c.ifaceIp("r2", "GigabitEthernet0/0", "10.70.2.2", MASK30),
          c.ipv6Addr("r1", "GigabitEthernet0/1.10", "2001:db8:70:10::", 64, true),
          c.ipv6Addr("r2", "GigabitEthernet0/1.20", "2001:db8:70:20::", 64, true),
          c.ipv6Addr("r2", "GigabitEthernet0/0", "2001:db8:70:2::2", 64),
          c.reaches("r1", "10.70.1.1")
        ),
      },
      {
        title: "OSPF to HQ, twice",
        detail: "OSPFv2 and OSPFv3 process 1 in area 0 on both routers, with the plan's router IDs, the WAN links active and the LAN subinterfaces passive.",
        check: c.all(c.ospfNbrFull("r1", "9.9.9.9"), c.ospfNbrFull("r2", "9.9.9.9"), c.ospf6Full("r1", "9.9.9.9"), c.ospf6Full("r2", "9.9.9.9"), c.ospfPassive("r1", "GigabitEthernet0/1.10"), c.ospf6Passive("r2", "GigabitEthernet0/1.20"), c.routeIs("hq", "10.70.10.0", 24, "O")),
      },
      {
        title: "Shared gateways",
        detail: "HSRP group 10 on the .10 subinterfaces and group 20 on the .20 subinterfaces, virtual IP .1. R1 is active for VLAN 10 and R2 for VLAN 20 (priority 110 and preempt on the active one).",
        check: c.all(
          c.hsrp("r1", "GigabitEthernet0/1.10", 10, { ip: "10.70.10.1", priority: 110, preempt: true, state: "Active" }),
          c.hsrp("r2", "GigabitEthernet0/1.10", 10, { ip: "10.70.10.1", state: "Standby" }),
          c.hsrp("r2", "GigabitEthernet0/1.20", 20, { ip: "10.70.20.1", priority: 110, preempt: true, state: "Active" }),
          c.hsrp("r1", "GigabitEthernet0/1.20", 20, { ip: "10.70.20.1", state: "Standby" })
        ),
      },
      {
        title: "DHCP from HQ",
        detail: "HQ already has pools for both VLANs. Relay to it: ip helper-address 10.99.99.99 on every LAN subinterface of both routers. Renew on both hosts.",
        check: c.all(c.helperAddress("r1", "GigabitEthernet0/1.10", "10.99.99.99"), c.helperAddress("r2", "GigabitEthernet0/1.20", "10.99.99.99"), c.dhcpLeased("plc", "10.70.10.0", MASK24), c.dhcpLeased("office", "10.70.20.0", MASK24), c.pcGateway("plc", "10.70.10.1"), c.reaches("plc", "10.99.99.99"), c.reaches6Ip("office", "2001:db8:99::99")),
      },
      {
        title: "Pull R1's LAN cable",
        detail: "Shut R1 Gi0/1, watch show standby brief on R2 and ping 10.99.99.99 from PLC-1, then bring Gi0/1 back. The line must keep talking to HQ.",
        check: c.all(c.survivesShut("r1", "GigabitEthernet0/1", "plc", "10.99.99.99", false, true), c.ran("r2", /^show standby/), c.ifaceEnabled("r1", "GigabitEthernet0/1"), c.hsrp("r1", "GigabitEthernet0/1.10", 10, { state: "Active" })),
      },
      {
        title: "Prove it and save",
        detail: "From PLC-1 and OFFICE-PC ping 10.99.99.99 and 2001:db8:99::99, then save R1, R2 and SW.",
        check: c.all(c.reaches("plc", "10.99.99.99"), c.reaches("office", "10.99.99.99"), c.reaches6Ip("plc", "2001:db8:99::99"), c.reaches6Ip("office", "2001:db8:99::99"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, blank("r1", "R1", "2911"), blank("r2", "R2", "2911"), blank("sw", "SW", "2960"), HQ],
    links: LINKS,
    start: "r1",
  },

  /* ============ Fix ============ */
  {
    id: "mega-factory-fix",
    title: "Mega fix: the line stopped twice this week",
    difficulty: "Hard",
    minutes: 50,
    summary: "The redundant plant with four faults hiding behind each other: an OSPF timer mismatch, a gateway on the wrong router, a trunk that breaks failover and a DHCP relay to nowhere.",
    scenario: `The office can't reach the ERP system, new office PCs get no address, and on Tuesday the production line stopped when R1 was rebooted, even though R2 was there to take over. The enable secret on every device is ${SECRET}. ${PLAN}`,
    flagWord: "line_redundant",
    tasks: [
      {
        title: "Look first",
        detail: "Run show standby brief and show ip ospf neighbor on both routers, and show interfaces trunk on SW.",
        check: c.all(...ROUTERS.flatMap((id) => [c.ran(id, /^show standby brief$/), c.ran(id, /^show ip ospf neighbor$/)]), c.ran("sw", /^show interfaces trunk$/)),
      },
      {
        title: "R2 has no route to HQ",
        detail: "R2 never forms an OSPF adjacency with HQ. Compare show ip ospf interface on both ends of the link.",
        check: c.all(c.ospfNbrFull("r2", "9.9.9.9"), c.routeIs("r2", "10.99.99.99", 32, "O")),
      },
      {
        title: "Office PCs get no address",
        detail: "Both routers relay VLAN 20's DHCP requests to the wrong place. Fix them and renew on OFFICE-PC.",
        check: c.all(c.helperAddress("r1", "GigabitEthernet0/1.20", "10.99.99.99"), c.helperAddress("r2", "GigabitEthernet0/1.20", "10.99.99.99"), c.dhcpLeased("office", "10.70.20.0", MASK24), c.reaches("office", "10.99.99.99")),
      },
      {
        title: "VLAN 10's gateway is on R2",
        detail: "R2 is active for both VLANs. Put R1 back in charge of VLAN 10.",
        check: c.all(c.hsrp("r1", "GigabitEthernet0/1.10", 10, { priority: 110, state: "Active" }), c.hsrp("r2", "GigabitEthernet0/1.10", 10, { state: "Standby" })),
      },
      {
        title: "Why Tuesday's reboot stopped the line",
        detail: "Even when R2 is standby for VLAN 10, it can't take over: show standby brief on R2 tells you it doesn't hear R1. Find out why and fix it, then test it by shutting R1 Gi0/1 and bringing it back.",
        check: c.all(c.allowedIncludes("sw", "GigabitEthernet0/2", [10, 20]), c.survivesShut("r1", "GigabitEthernet0/1", "plc", "10.99.99.99", false, true), c.ifaceEnabled("r1", "GigabitEthernet0/1")),
      },
      {
        title: "Prove it and save",
        detail: "From PLC-1 and OFFICE-PC ping 10.99.99.99 and 2001:db8:99::99, then save R1, R2 and SW.",
        check: c.all(c.reaches("plc", "10.99.99.99"), c.reaches("office", "10.99.99.99"), c.reaches6Ip("plc", "2001:db8:99::99"), c.reaches6Ip("office", "2001:db8:99::99"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, derived("r1", "R1", "2911"), derived("r2", "R2", "2911"), derived("sw", "SW", "2960"), HQ],
    links: LINKS,
    start: "r2",
  },
];

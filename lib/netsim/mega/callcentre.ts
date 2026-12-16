import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, dhcpPc, type Draft } from "./kit";

const PLAN =
  "Plan. VLAN 50 AGENTS 192.168.50.0/24 for PCs, VLAN 60 VOICE 192.168.60.0/24 for the desk phones, VLAN 998 NATIVE (unused, the trunks' native VLAN) and VLAN 999 PARKED for unused ports. R1 routes both VLANs on Gi0/1 subinterfaces (Gi0/1.50 192.168.50.1, Gi0/1.60 192.168.60.1) and is the only legitimate DHCP server. SW1 Gi0/1 goes to R1, SW1 Gi0/2 to SW2 Gi0/1. Agents: AGENT-1 on SW1 Fa0/1, AGENT-2 and AGENT-3 on SW2 Fa0/1 and Fa0/2, all DHCP; their phones share the same ports in VLAN 60. Someone has plugged a home router (ROGUE) into SW2 Fa0/24, and it hands out addresses too.";

const LINKS: LabSpec["links"] = [
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["sw1", "GigabitEthernet0/2", "sw2", "GigabitEthernet0/1"],
  ["agent1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["agent2", "FastEthernet0", "sw2", "FastEthernet0/1"],
  ["agent3", "FastEthernet0", "sw2", "FastEthernet0/2"],
  ["rogue", "GigabitEthernet0/0", "sw2", "FastEthernet0/24"],
];

/** A home router someone plugged in: it serves DHCP with itself as the gateway. */
const ROGUE: LabDeviceSpec = {
  id: "rogue",
  label: "ROGUE",
  model: "2911",
  preset: [
    "hostname ROGUE",
    "interface gigabitethernet0/0",
    "ip address 192.168.50.254 255.255.255.0",
    "no shutdown",
    "exit",
    "ip dhcp excluded-address 192.168.50.1 192.168.50.99",
    "ip dhcp pool FREE-WIFI",
    "network 192.168.50.0 255.255.255.0",
    "default-router 192.168.50.254",
    "dns-server 192.168.50.254",
  ],
};
const PCS = [dhcpPc("agent1", "AGENT-1"), dhcpPc("agent2", "AGENT-2"), dhcpPc("agent3", "AGENT-3")];
const ALL = ["r1", "sw1", "sw2"];
const AGENT_PORTS: [string, string][] = [
  ["sw1", "FastEthernet0/1"],
  ["sw2", "FastEthernet0/1"],
  ["sw2", "FastEthernet0/2"],
];

export const CALLCENTRE: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-callcentre-build",
    title: "Mega build: lock down the call centre floor",
    difficulty: "Hard",
    minutes: 80,
    summary: "Layer 2 security end to end: DHCP snooping against a rogue DHCP server, dynamic ARP inspection, port security, root guard, voice VLANs, a parked VLAN for unused ports and a safe native VLAN.",
    scenario: `A call centre floor is being rebuilt after an audit found that anyone could plug anything in. R1 and the two switches are at factory defaults; the rogue router is already on the network (and stays there: your job is to make it harmless, not to unplug it). ${PLAN}`,
    flagWord: "call_centre_locked",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name the devices R1, SW1 and SW2, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("r1", "R1"), c.hostname("sw1", "SW1"), c.hostname("sw2", "SW2"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "VLANs and safe trunks",
        detail: "On both switches create VLANs 50 AGENTS, 60 VOICE, 998 NATIVE and 999 PARKED. Make SW1 Gi0/1 (to R1) and the SW1–SW2 link static trunks carrying only 50 and 60. The SW1–SW2 trunk uses native VLAN 998 at both ends.",
        check: c.all(
          ...["sw1", "sw2"].flatMap((id) => [c.vlanNamed(id, 50, "AGENTS"), c.vlanNamed(id, 60, "VOICE"), c.vlanNamed(id, 998, "NATIVE"), c.vlanNamed(id, 999, "PARKED")]),
          c.trunk("sw1", "GigabitEthernet0/1"),
          c.allowedExactly("sw1", "GigabitEthernet0/2", [50, 60]),
          c.nativeVlan("sw1", "GigabitEthernet0/2", 998),
          c.nativeVlan("sw2", "GigabitEthernet0/1", 998)
        ),
      },
      {
        title: "Gateways on R1",
        detail: "Bring up R1 Gi0/1 with subinterfaces .50 and .60 (gateway .1 in each VLAN).",
        check: c.all(c.dot1q("r1", "GigabitEthernet0/1.50", 50), c.dot1q("r1", "GigabitEthernet0/1.60", 60), c.ifaceIp("r1", "GigabitEthernet0/1.50", "192.168.50.1", MASK24), c.ifaceIp("r1", "GigabitEthernet0/1.60", "192.168.60.1", MASK24)),
      },
      {
        title: "Agent desks",
        detail: "Agent ports (SW1 Fa0/1, SW2 Fa0/1–2): access VLAN 50, voice VLAN 60, PortFast and BPDU Guard.",
        check: c.all(...AGENT_PORTS.flatMap(([sw, port]) => [c.accessPort(sw, port, 50), c.voiceVlan(sw, port, 60), c.edgeGuarded(sw, port)])),
      },
      {
        title: "The real DHCP server",
        detail: "On R1, pools AGENTS and VOICE (router .1; AGENTS also gets DNS 8.8.8.8), excluding .1–.20 in each.",
        check: c.all(c.dhcpPool("r1", "192.168.50.0", "192.168.50.1"), c.dhcpPool("r1", "192.168.60.0", "192.168.60.1"), c.dhcpExcludes("r1", "192.168.50.20")),
      },
      {
        title: "Silence the rogue",
        detail: "Turn on DHCP snooping for VLANs 50 and 60 on both switches. Trust only the ports that lead to R1 (SW1 Gi0/1 and SW2 Gi0/1) and stop the switches inserting option 82. Renew on all three agents: each must get its address from R1, with gateway 192.168.50.1.",
        check: c.all(
          c.snoopingOn("sw1", 50),
          c.snoopingOn("sw2", 50),
          c.snoopTrusted("sw1", "GigabitEthernet0/1"),
          c.snoopTrusted("sw2", "GigabitEthernet0/1"),
          c.snoopOption82Off("sw1"),
          c.snoopOption82Off("sw2"),
          c.not(c.snoopTrusted("sw2", "FastEthernet0/24")),
          c.pcGatewayIs("agent1", "192.168.50.1"),
          c.pcGatewayIs("agent2", "192.168.50.1"),
          c.pcGatewayIs("agent3", "192.168.50.1")
        ),
      },
      {
        title: "No ARP spoofing",
        detail: "Turn on dynamic ARP inspection for VLAN 50 on both switches and trust the same uplinks.",
        check: c.all(c.daiOn("sw1", 50), c.daiOn("sw2", 50), c.daiTrusted("sw1", "GigabitEthernet0/1"), c.daiTrusted("sw2", "GigabitEthernet0/1"), c.reaches("agent2", "192.168.50.1")),
      },
      {
        title: "One PC per desk",
        detail: "On the agent ports: port security, at most 2 addresses (PC and phone), learned sticky, violation restrict.",
        check: c.all(...AGENT_PORTS.map(([sw, port]) => c.portSecurity(sw, port, { max: 2, sticky: true, violation: "restrict" }))),
      },
      {
        title: "Keep the root where it belongs",
        detail: "Make SW1 the root bridge for VLANs 50 and 60, and put root guard on SW1 Gi0/2 so nothing behind SW2 can take over.",
        check: c.all(c.stpRootIs("sw2", 50, "sw1"), c.stpGuard("sw1", "GigabitEthernet0/2", "root")),
      },
      {
        title: "Park the unused ports",
        detail: "Every unused FastEthernet port on SW1 (Fa0/2–24) and SW2 (Fa0/3–23) goes into VLAN 999 as a shut-down access port. Leave the rogue's port Fa0/24 as it is: it's harmless now.",
        check: c.all(c.accessPort("sw1", "FastEthernet0/2", 999), c.not(c.ifaceEnabled("sw1", "FastEthernet0/24")), c.accessPort("sw2", "FastEthernet0/23", 999), c.not(c.ifaceEnabled("sw2", "FastEthernet0/3"))),
      },
      {
        title: "Prove it and save",
        detail: "From each agent, ping 192.168.50.1. Save R1, SW1 and SW2.",
        check: c.all(c.reaches("agent1", "192.168.50.1"), c.reaches("agent2", "192.168.50.1"), c.reaches("agent3", "192.168.50.1"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("r1", "R1", "2911"), blank("sw1", "SW1", "2960"), blank("sw2", "SW2", "2960"), ROGUE],
    links: LINKS,
    start: "sw2",
  },

  /* ============ Fix ============ */
  {
    id: "mega-callcentre-fix",
    title: "Mega fix: the locked-down floor locked everyone out",
    difficulty: "Hard",
    minutes: 60,
    summary: "The secured call centre, where the security features themselves are the faults: snooping trust, option 82, DAI trust, root guard on the wrong port, a native VLAN mismatch and an over-strict port.",
    scenario: `The call centre from the build lab was 'hardened further' by a consultant. Now it's too secure to work. The enable secret on every device is ${SECRET}. Agents on SW2 get no addresses, AGENT-1 gets no address either, the switches log a native VLAN mismatch, SW2 is cut off from the root bridge, and AGENT-1's port went dead the moment a phone was plugged in. Fix it without turning any of the security features off. ${PLAN}`,
    flagWord: "call_centre_unlocked",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip dhcp snooping and show ip arp inspection on both switches, show spanning-tree inconsistentports on SW1 and show port-security on SW1.",
        check: c.all(c.ran("sw1", /^show ip dhcp snooping$/), c.ran("sw2", /^show ip dhcp snooping$/), c.ran("sw2", /^show ip arp inspection/), c.ran("sw1", /^show port-security/)),
      },
      {
        title: "SW2 is cut off",
        detail: "Root guard is blocking the very port SW2 needs. Put root guard back where it belongs (SW1's port toward SW2), not on SW2's uplink.",
        check: c.all(c.not(c.stpGuard("sw2", "GigabitEthernet0/1", "root")), c.stpGuard("sw1", "GigabitEthernet0/2", "root"), c.stpRootIs("sw2", 50, "sw1")),
      },
      {
        title: "The native VLAN complaint",
        detail: "The two ends of the SW1–SW2 trunk disagree about the native VLAN. Both must use 998.",
        check: c.all(c.nativeVlan("sw1", "GigabitEthernet0/2", 998), c.nativeVlan("sw2", "GigabitEthernet0/1", 998)),
      },
      {
        title: "Nobody gets an address",
        detail: "R1 receives the relayed requests but answers none of them, and SW2 drops R1's offers anyway. Fix both snooping problems without turning snooping off, then renew on all three agents.",
        check: c.all(c.snoopOption82Off("sw1"), c.snoopTrusted("sw2", "GigabitEthernet0/1"), c.dhcpLeased("agent2", "192.168.50.0", MASK24), c.pcGatewayIs("agent3", "192.168.50.1")),
      },
      {
        title: "Agents can't reach the gateway",
        detail: "With addresses, agents on SW1 can't reach 192.168.50.1: R1's ARP replies are being dropped. Fix DAI on SW1.",
        check: c.all(c.daiOn("sw1", 50), c.daiTrusted("sw1", "GigabitEthernet0/1"), c.reaches("agent1", "192.168.50.1")),
      },
      {
        title: "AGENT-1's dead port",
        detail: "Fa0/1 on SW1 shut down when the phone and PC both appeared. Make it allow 2 sticky addresses with violation restrict, recover the port, and renew on AGENT-1.",
        check: c.all(c.portSecurity("sw1", "FastEthernet0/1", { max: 2, sticky: true, violation: "restrict" }), c.notErrDisabled("sw1", "FastEthernet0/1"), c.dhcpLeased("agent1", "192.168.50.0", MASK24)),
      },
      {
        title: "Prove it and save",
        detail: "Ping 192.168.50.1 from all three agents, then save SW1 and SW2.",
        check: c.all(c.reaches("agent1", "192.168.50.1"), c.reaches("agent2", "192.168.50.1"), c.reaches("agent3", "192.168.50.1"), c.saved("sw1"), c.saved("sw2")),
      },
    ],
    devices: [...PCS, derived("r1", "R1", "2911"), derived("sw1", "SW1", "2960"), derived("sw2", "SW2", "2960"), ROGUE],
    links: LINKS,
    start: "sw2",
  },
];

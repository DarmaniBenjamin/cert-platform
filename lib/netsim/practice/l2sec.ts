import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, dev, dhcpPc, ifc, on, pc, type Practice } from "./kit";

/*
 * Layer 2 security practice on one access switch: port security, DHCP snooping against a
 * rogue DHCP server, and dynamic ARP inspection.
 */

const PS_PLAN =
  "Network. SW1 Fa0/1 is RECEPTION (192.168.1.11), Fa0/2 is a desk with an IP phone and a PC (DESK, 192.168.1.12), Fa0/3 is the lobby KIOSK (192.168.1.13). SW1 Gi0/1 goes to the gateway R1 (192.168.1.1). All ports are in VLAN 1.";

const psDevices = (sw1: string[] = []): LabDeviceSpec[] => [
  pc("reception", "RECEPTION", "192.168.1.11", "192.168.1.1"),
  pc("desk", "DESK", "192.168.1.12", "192.168.1.1"),
  pc("kiosk", "KIOSK", "192.168.1.13", "192.168.1.1"),
  dev("r1", "R1", "2911", [...ifc("gigabitethernet0/1", "192.168.1.1", MASK24), "exit"]),
  dev("sw1", "SW1", "2960", ["interface range fastethernet0/1 - 3", "switchport mode access", "exit", ...sw1]),
];
const psLinks: Practice["links"] = [
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["reception", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["desk", "FastEthernet0", "sw1", "FastEthernet0/2"],
  ["kiosk", "FastEthernet0", "sw1", "FastEthernet0/3"],
];

/* Snooping and DAI: R1 is the real DHCP server; a rogue router hands out a bad gateway. */
const SN_PLAN =
  "Network. SW1 Gi0/1 goes to R1 (192.168.1.1), the real DHCP server for 192.168.1.0/24. PC1 (Fa0/1) and PC2 (Fa0/2) use DHCP; the PRINTER (Fa0/3) is fixed at 192.168.1.5. Someone has plugged a home router (ROGUE) into Fa0/24 that answers DHCP with its own gateway, 192.168.1.66. Everything is in VLAN 1.";
const R1_DHCP = [...ifc("gigabitethernet0/1", "192.168.1.1", MASK24), "exit", "ip dhcp excluded-address 192.168.1.1 192.168.1.20", "ip dhcp pool LAN", "network 192.168.1.0 255.255.255.0", "default-router 192.168.1.1", "exit"];
const ROGUE: LabDeviceSpec = {
  id: "rogue",
  label: "ROGUE",
  model: "2911",
  preset: ["hostname ROGUE", ...ifc("gigabitethernet0/0", "192.168.1.66", MASK24), "exit", "ip dhcp excluded-address 192.168.1.1 192.168.1.99", "ip dhcp pool EVIL", "network 192.168.1.0 255.255.255.0", "default-router 192.168.1.66"],
};
const snDevices = (sw1: string[] = [], r1: string[] = []): LabDeviceSpec[] => [
  dhcpPc("pc1", "PC1"),
  dhcpPc("pc2", "PC2"),
  pc("printer", "PRINTER", "192.168.1.5", "192.168.1.1"),
  // The rogue comes first, so without snooping its offer wins the race.
  ROGUE,
  dev("r1", "R1", "2911", [...R1_DHCP, ...r1]),
  dev("sw1", "SW1", "2960", sw1),
];
const snLinks: Practice["links"] = [
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["rogue", "GigabitEthernet0/0", "sw1", "FastEthernet0/24"],
  ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["pc2", "FastEthernet0", "sw1", "FastEthernet0/2"],
  ["printer", "FastEthernet0", "sw1", "FastEthernet0/3"],
];
const SNOOP = ["ip dhcp snooping", "ip dhcp snooping vlan 1", "no ip dhcp snooping information option", "interface gigabitethernet0/1", "ip dhcp snooping trust", "exit"];

export const L2SEC_PRACTICE: Practice[] = [
  /* ---------- 1. Port security ---------- */
  {
    id: "p-l2-portsec",
    topic: "Security",
    student: ["sw1"],
    devices: psDevices(),
    links: psLinks,
    start: "sw1",
    build: {
      title: "Layer 2 security practice: port security three ways",
      difficulty: "Medium",
      minutes: 20,
      summary: "Sticky learning, a two-address desk port and a static MAC for a kiosk, each with the violation mode that suits it.",
      scenario: `Lock the access ports down: RECEPTION's port learns its PC and shuts down if anything else appears; the DESK port allows the phone and the PC (two addresses) and only drops and logs strangers; the KIOSK port accepts only the kiosk's own MAC. ${PS_PLAN}`,
      flagWord: "port_security",
      tasks: [
        {
          title: "Reception: sticky, shut down",
          detail: "Fa0/1: switchport port-security, maximum 1, mac-address sticky, violation shutdown (the default). Sticky learns the first MAC and writes it into the running config.",
          check: c.portSecurity("sw1", "FastEthernet0/1", { max: 1, sticky: true, violation: "shutdown" }),
          do: on("sw1", "interface fa0/1", "switchport port-security", "switchport port-security maximum 1", "switchport port-security mac-address sticky", "switchport port-security violation shutdown"),
        },
        {
          title: "Desk: two addresses, restrict",
          detail: "Fa0/2: port security with maximum 2, sticky, violation restrict (drop and log, but the port stays up for the phone).",
          check: c.portSecurity("sw1", "FastEthernet0/2", { max: 2, sticky: true, violation: "restrict" }),
          do: on("sw1", "interface fa0/2", "switchport port-security", "switchport port-security maximum 2", "switchport port-security mac-address sticky", "switchport port-security violation restrict"),
        },
        {
          title: "Kiosk: one known MAC",
          detail: "Find the kiosk's MAC (getmac on KIOSK, or show mac address-table on SW1), then on Fa0/3: switchport port-security and switchport port-security mac-address <its MAC>.",
          check: c.all(c.portSecurity("sw1", "FastEthernet0/3", { max: 1 }), c.portSecStatic("sw1", "FastEthernet0/3", "kiosk")),
          do: [...on("kiosk", "getmac"), ...on("sw1", "interface fa0/3", "switchport port-security", "switchport port-security mac-address {mac:kiosk}")],
        },
        {
          title: "Verify",
          detail: "Each PC pings 192.168.1.1, then show port-security on SW1 and show port-security interface fa0/1 (the sticky MAC is RECEPTION's).",
          check: c.all(c.reaches("reception", "192.168.1.1"), c.reaches("desk", "192.168.1.1"), c.reaches("kiosk", "192.168.1.1"), c.stickyIs("sw1", "FastEthernet0/1", "reception"), c.ran("sw1", /^show port-security/)),
          do: [...on("reception", "ping 192.168.1.1"), ...on("desk", "ping 192.168.1.1"), ...on("kiosk", "ping 192.168.1.1"), ...on("sw1", "show port-security", "show port-security interface fa0/1")],
        },
      ],
    },
    fix: {
      title: "Layer 2 security troubleshooting: the kiosk is offline",
      difficulty: "Medium",
      minutes: 20,
      summary: "A static MAC that doesn't match the device, a port with port-security settings but no port security, and the wrong violation mode.",
      scenario: `RECEPTION's port should learn one MAC and shut down on a violation; the DESK port allows two and only restricts; the KIOSK port allows only the kiosk's MAC. The kiosk is offline, the auditor says Fa0/1 isn't protected at all, and the desk port drops strangers without logging them. ${PS_PLAN}`,
      flagWord: "port_security_fixed",
      faults: [
        { device: "sw1", find: "switchport port-security mac-address {mac:kiosk}", with: ["switchport port-security mac-address 0060.2f00.1234"] },
        { device: "sw1", after: "interface fa0/1", find: "switchport port-security", with: [] },
        { device: "sw1", find: "switchport port-security violation restrict", with: ["switchport port-security violation protect"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show port-security, show port-security interface fa0/3 and show interfaces status err-disabled on SW1.",
          check: c.all(c.ran("sw1", /^show port-security/), c.ran("sw1", /^show interfaces status/)),
          do: on("sw1", "show port-security", "show port-security interface fa0/3", "show interfaces status err-disabled"),
        },
        {
          title: "The kiosk",
          detail: "Fa0/3 allows a MAC that isn't the kiosk's, so the kiosk's first frame shut the port. Replace the MAC (getmac on KIOSK), then reset the port with shutdown and no shutdown.",
          check: c.all(c.portSecStatic("sw1", "FastEthernet0/3", "kiosk"), c.notErrDisabled("sw1", "FastEthernet0/3"), c.reaches("kiosk", "192.168.1.1")),
          do: [...on("kiosk", "getmac"), ...on("sw1", "interface fa0/3", "no switchport port-security mac-address 0060.2f00.1234", "switchport port-security mac-address {mac:kiosk}", "shutdown", "no shutdown")],
        },
        {
          title: "Reception isn't protected",
          detail: "Fa0/1 has a maximum, sticky and a violation mode, but nothing turns them on.",
          check: c.portSecurity("sw1", "FastEthernet0/1", { max: 1, sticky: true, violation: "shutdown" }),
          do: on("sw1", "interface fa0/1", "switchport port-security"),
        },
        {
          title: "Strangers on the desk port go unlogged",
          detail: "protect drops silently; the plan says restrict (drop, log and count).",
          check: c.portSecurity("sw1", "FastEthernet0/2", { max: 2, violation: "restrict" }),
          do: on("sw1", "interface fa0/2", "switchport port-security violation restrict"),
        },
        {
          title: "Verify",
          detail: "RECEPTION, DESK and KIOSK ping 192.168.1.1.",
          check: c.all(c.reaches("reception", "192.168.1.1"), c.reaches("desk", "192.168.1.1"), c.reaches("kiosk", "192.168.1.1")),
          do: [...on("reception", "ping 192.168.1.1"), ...on("desk", "ping 192.168.1.1"), ...on("kiosk", "ping 192.168.1.1")],
        },
      ],
    },
  },

  /* ---------- 2. DHCP snooping ---------- */
  {
    id: "p-l2-snooping",
    topic: "Security",
    student: ["sw1"],
    devices: snDevices(),
    links: snLinks,
    start: "sw1",
    build: {
      title: "Layer 2 security practice: stop a rogue DHCP server",
      difficulty: "Medium",
      minutes: 20,
      summary: "See a rogue DHCP server win, then turn on DHCP snooping, trust only the real server's port and handle option 82.",
      scenario: `PCs are getting gateway 192.168.1.66 and can't reach anything. Turn on DHCP snooping on SW1 so only R1's port may send DHCP offers. ${SN_PLAN}`,
      flagWord: "dhcp_snooping",
      tasks: [
        {
          title: "See the problem",
          detail: "ipconfig /renew and ipconfig /all on PC1: the DHCP server and gateway are 192.168.1.66.",
          check: c.ran("pc1", /^ipconfig/),
          do: on("pc1", "ipconfig /renew", "ipconfig /all"),
        },
        {
          title: "Turn on snooping",
          detail: "ip dhcp snooping and ip dhcp snooping vlan 1. Every port is now untrusted: offers arriving on them are dropped.",
          check: c.snoopingOn("sw1", 1),
          do: on("sw1", "ip dhcp snooping", "ip dhcp snooping vlan 1"),
        },
        {
          title: "Trust the real server",
          detail: "On Gi0/1 (toward R1): ip dhcp snooping trust. Also no ip dhcp snooping information option: by default the switch adds option 82 to requests, and an IOS DHCP server drops those when they come without a relay address.",
          check: c.all(c.snoopTrusted("sw1", "GigabitEthernet0/1"), c.snoopOption82Off("sw1"), c.not(c.snoopTrusted("sw1", "FastEthernet0/24"))),
          do: on("sw1", "no ip dhcp snooping information option", "interface g0/1", "ip dhcp snooping trust"),
        },
        {
          title: "Verify",
          detail: "ipconfig /release and /renew on PC1 and PC2: their gateway is now 192.168.1.1. show ip dhcp snooping binding on SW1 lists both, and PC1 pings 192.168.1.1.",
          check: c.all(c.pcGateway("pc1", "192.168.1.1"), c.pcGateway("pc2", "192.168.1.1"), c.ran("sw1", /^show ip dhcp snooping binding/), c.reaches("pc1", "192.168.1.1")),
          do: [...on("pc1", "ipconfig /release", "ipconfig /renew"), ...on("pc2", "ipconfig /release", "ipconfig /renew"), ...on("sw1", "show ip dhcp snooping binding"), ...on("pc1", "ping 192.168.1.1")],
        },
      ],
    },
    fix: {
      title: "Layer 2 security troubleshooting: snooping blocks the wrong server",
      difficulty: "Medium",
      minutes: 15,
      summary: "DHCP snooping that trusts the rogue's port instead of the real server's, and option 82 left on.",
      scenario: `DHCP snooping on SW1 should let only R1 (on Gi0/1) answer DHCP. PCs are getting 192.168.1.66 as their gateway again. ${SN_PLAN}`,
      flagWord: "dhcp_snooping_fixed",
      faults: [
        { device: "sw1", find: "interface g0/1", with: ["interface fa0/24"] },
        { device: "sw1", find: "no ip dhcp snooping information option", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip dhcp snooping on SW1, and ipconfig /all on PC1.",
          check: c.all(c.ran("sw1", /^show ip dhcp snooping/), c.ran("pc1", /^ipconfig/)),
          do: [...on("sw1", "show ip dhcp snooping"), ...on("pc1", "ipconfig /all")],
        },
        {
          title: "The wrong port is trusted",
          detail: "Trust only the port toward the real DHCP server.",
          check: c.all(c.snoopTrusted("sw1", "GigabitEthernet0/1"), c.not(c.snoopTrusted("sw1", "FastEthernet0/24"))),
          do: on("sw1", "interface fa0/24", "no ip dhcp snooping trust", "interface g0/1", "ip dhcp snooping trust"),
        },
        {
          title: "R1 ignores the requests",
          detail: "With option 82 inserted and no relay address, R1 drops the requests. Stop the switch adding it.",
          check: c.all(c.snoopOption82Off("sw1"), c.pcGateway("pc1", "192.168.1.1")),
          do: [...on("sw1", "no ip dhcp snooping information option"), ...on("pc1", "ipconfig /release", "ipconfig /renew")],
        },
        {
          title: "Verify",
          detail: "Renew PC2 too; both get gateway 192.168.1.1 and ping it.",
          check: c.all(c.pcGateway("pc2", "192.168.1.1"), c.reaches("pc2", "192.168.1.1"), c.reaches("pc1", "192.168.1.1")),
          do: [...on("pc2", "ipconfig /release", "ipconfig /renew", "ping 192.168.1.1"), ...on("pc1", "ping 192.168.1.1")],
        },
      ],
    },
  },

  /* ---------- 3. Dynamic ARP inspection ---------- */
  {
    id: "p-l2-dai",
    topic: "Security",
    student: ["sw1"],
    devices: snDevices(SNOOP),
    links: snLinks,
    start: "sw1",
    build: {
      title: "Layer 2 security practice: dynamic ARP inspection",
      difficulty: "Hard",
      minutes: 20,
      summary: "Check every ARP message against the DHCP snooping table, trust the uplink, and see what happens to a device with a fixed address.",
      scenario: `DHCP snooping already works on SW1 (Gi0/1 trusted). Now stop ARP spoofing: turn on dynamic ARP inspection for VLAN 1. ${SN_PLAN}`,
      flagWord: "dai",
      tasks: [
        {
          title: "Bindings first",
          detail: "DAI checks ARP against the snooping bindings, so the PCs need DHCP leases: ipconfig /renew on PC1 and PC2, then show ip dhcp snooping binding.",
          check: c.all(c.dhcpLeased("pc1", "192.168.1.0", MASK24), c.dhcpLeased("pc2", "192.168.1.0", MASK24), c.ran("sw1", /^show ip dhcp snooping binding/)),
          do: [...on("pc1", "ipconfig /renew"), ...on("pc2", "ipconfig /renew"), ...on("sw1", "show ip dhcp snooping binding")],
        },
        {
          title: "Turn on DAI",
          detail: "ip arp inspection vlan 1. PC1 can no longer reach R1: R1's ARP replies arrive on Gi0/1, and R1 has no binding (its address is fixed).",
          check: c.daiOn("sw1", 1),
          do: on("sw1", "ip arp inspection vlan 1"),
        },
        {
          title: "Trust the uplink",
          detail: "On Gi0/1: ip arp inspection trust. Trusted ports skip the check; trust only links to routers and other switches.",
          check: c.all(c.daiTrusted("sw1", "GigabitEthernet0/1"), c.reaches("pc1", "192.168.1.1")),
          do: on("sw1", "interface g0/1", "ip arp inspection trust"),
        },
        {
          title: "Verify",
          detail: "PC1 and PC2 ping 192.168.1.1. The PRINTER (fixed address, no binding) is blocked: in production you'd give it an ARP ACL or a DHCP reservation. show ip arp inspection on SW1 shows the drops.",
          check: c.all(c.reaches("pc1", "192.168.1.1"), c.reaches("pc2", "192.168.1.1"), c.blocked("printer", "192.168.1.1"), c.ran("sw1", /^show ip arp inspection/)),
          do: [...on("pc1", "ping 192.168.1.1"), ...on("pc2", "ping 192.168.1.1"), ...on("printer", "ping 192.168.1.1"), ...on("sw1", "show ip arp inspection")],
        },
      ],
    },
    fix: {
      title: "Layer 2 security troubleshooting: nobody reaches the gateway",
      difficulty: "Hard",
      minutes: 15,
      summary: "DAI with an untrusted uplink, and DHCP snooping switched off so there are no bindings to check against.",
      scenario: `SW1 should run DHCP snooping (Gi0/1 trusted) and DAI on VLAN 1 (Gi0/1 trusted). PC1 and PC2 can't reach 192.168.1.1, and they can't renew either. ${SN_PLAN}`,
      flagWord: "dai_fixed",
      faults: [
        { device: "sw1", find: "ip arp inspection trust", with: [] },
        { device: "sw1", find: "ip dhcp snooping vlan 1", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip arp inspection interfaces and show ip dhcp snooping on SW1.",
          check: c.all(c.ran("sw1", /^show ip arp inspection/), c.ran("sw1", /^show ip dhcp snooping/)),
          do: on("sw1", "show ip arp inspection interfaces", "show ip dhcp snooping"),
        },
        {
          title: "No bindings",
          detail: "Snooping is on globally but not for VLAN 1, so it builds no bindings and DAI drops the PCs' ARPs too. Then renew both PCs.",
          check: c.all(c.snoopingOn("sw1", 1), c.dhcpLeased("pc1", "192.168.1.0", MASK24), c.pcGateway("pc2", "192.168.1.1")),
          do: [...on("sw1", "ip dhcp snooping vlan 1"), ...on("pc1", "ipconfig /renew"), ...on("pc2", "ipconfig /renew")],
        },
        {
          title: "The router's ARP is dropped",
          detail: "R1 has a fixed address and no binding. Trust its port for DAI.",
          check: c.all(c.daiTrusted("sw1", "GigabitEthernet0/1"), c.reaches("pc1", "192.168.1.1")),
          do: on("sw1", "interface g0/1", "ip arp inspection trust"),
        },
        {
          title: "Verify",
          detail: "PC1 and PC2 ping 192.168.1.1.",
          check: c.all(c.reaches("pc1", "192.168.1.1"), c.reaches("pc2", "192.168.1.1")),
          do: [...on("pc1", "ping 192.168.1.1"), ...on("pc2", "ping 192.168.1.1")],
        },
      ],
    },
  },
];

import type { LabSpec } from "./labs";
import * as c from "./checks";
import { MEGA_HINTS, MEGA_PRESETS } from "./mega-data";
import { DERIVED, MASK24, MASK30, SECRET, blank, derived, dhcpPc, isp, pc, type Draft } from "./mega/kit";
import { HOTEL } from "./mega/hotel";
import { SCHOOL } from "./mega/school";
import { LOGISTICS } from "./mega/logistics";
import { DMZ } from "./mega/dmz";
import { DUALSTACK } from "./mega/dualstack";
import { CALLCENTRE } from "./mega/callcentre";
import { OSPF_AREAS } from "./mega/ospfareas";
import { WAREHOUSE } from "./mega/warehouse";
import { SERVICES } from "./mega/services";
import { CAFE } from "./mega/cafe";
import { HOSPITAL } from "./mega/hospital";
import { RETAIL } from "./mega/retail";
import { OSPF_LAN } from "./mega/ospflan";
import { EXPO } from "./mega/expo";
import { SCANNERS } from "./mega/scanners";
import { SOHO } from "./mega/soho";
import { HARDENING } from "./mega/hardening";
import { DUALWAN } from "./mega/dualwan";
import { DATAHALL } from "./mega/datahall";
import { PBR } from "./mega/pbr";
import { BGP } from "./mega/bgp";
import { L3CORE } from "./mega/l3core";
import { LIBRARY } from "./mega/library";
import { FACTORY } from "./mega/factory";

/**
 * Mega labs: bigger networks that mix technologies, each in its own setting (a clinic, a
 * hotel, a school, an ISP edge...). Build labs start from a written brief and blank devices;
 * troubleshooting labs start from a finished network with several faults hidden in
 * different layers, and the task list says what's broken from the users' side, not where.
 *
 * Every lab is solved by scripts/mega-labs.ts using lib/netsim/mega-solutions.ts, which is
 * also where the hints come from. A troubleshooting lab's broken network is generated too:
 * the matching build lab's solution, with the faults in mega-solutions.ts injected
 * (lib/netsim/mega-data.ts holds both).
 */

const DRAFTS: Draft[] = [
  /* ============ 1. Build: dental clinic ============ */
  {
    id: "mega-clinic-build",
    title: "Mega build: the dental clinic",
    difficulty: "Medium",
    minutes: 60,
    summary: "One router, one switch, four VLANs. Router-on-a-stick, DHCP, PAT, a guest ACL and SSH management for a small clinic.",
    scenario:
      "Bright Smile Dental is opening a new clinic. The router and switch are straight out of the box, at factory defaults. The brief from the owner: staff PCs, the X-ray imaging system and patients' guest Wi-Fi laptops must be kept apart; staff and guests get addresses automatically; everyone gets internet; guests must never reach anything inside the clinic; and IT wants to manage the switch over SSH only.\n\n" +
      "Plan. VLAN 10 STAFF 192.168.10.0/24, VLAN 20 IMAGING 192.168.20.0/24, VLAN 30 GUEST 192.168.30.0/24, VLAN 99 MGMT 192.168.99.0/24. The router is .1 in every VLAN, using subinterfaces on Gi0/1 (Gi0/1.10, .20, .30, .99). SW1 is managed at 192.168.99.2. SW1 ports: Fa0/1 RECEPTION (VLAN 10, DHCP), Fa0/2 GUEST-LAPTOP (VLAN 30, DHCP), Fa0/24 the imaging server IMG-SRV 192.168.20.10 (VLAN 20). SW1 Gi0/1 goes to R1 Gi0/1. The ISP link is R1 Gi0/0 203.0.113.2/30, provider at 203.0.113.1.",
    flagWord: "bright_smile_online",
    tasks: [
      {
        title: "Out of the box",
        detail: `Every device is at factory defaults. Name them (R1, SW1), and on each one set the enable secret to ${SECRET} and turn off DNS lookups of mistyped commands.`,
        check: c.all(c.hostname("r1", "R1"), c.enableSecretSet("r1"), c.hostname("sw1", "SW1"), c.enableSecretSet("sw1")),
      },
      {
        title: "VLANs",
        detail: "Create VLAN 10 STAFF, 20 IMAGING, 30 GUEST and 99 MGMT on SW1.",
        check: c.all(c.vlanNamed("sw1", 10, "STAFF"), c.vlanNamed("sw1", 20, "IMAGING"), c.vlanNamed("sw1", 30, "GUEST"), c.vlanNamed("sw1", 99, "MGMT")),
      },
      {
        title: "Edge ports",
        detail: "Make these access ports, with PortFast and BPDU Guard: Fa0/1 RECEPTION in VLAN 10, Fa0/2 GUEST-LAPTOP in VLAN 30, Fa0/24 IMG-SRV in VLAN 20.",
        check: c.all(
          c.accessPort("sw1", "FastEthernet0/1", 10),
          c.accessPort("sw1", "FastEthernet0/2", 30),
          c.accessPort("sw1", "FastEthernet0/24", 20),
          c.edgeGuarded("sw1", "FastEthernet0/1"),
          c.edgeGuarded("sw1", "FastEthernet0/2"),
          c.edgeGuarded("sw1", "FastEthernet0/24")
        ),
      },
      {
        title: "Uplink to the router",
        detail: "Make SW1 Gi0/1 a static 802.1Q trunk that carries only VLANs 10, 20, 30 and 99.",
        check: c.all(c.trunk("sw1", "GigabitEthernet0/1"), c.allowedExactly("sw1", "GigabitEthernet0/1", [10, 20, 30, 99])),
      },
      {
        title: "Router-on-a-stick",
        detail: "Enable R1 Gi0/1 and give it one subinterface per VLAN (Gi0/1.10, .20, .30, .99), each the .1 gateway of its VLAN.",
        check: c.all(
          c.ifaceUp("r1", "GigabitEthernet0/1"),
          c.dot1q("r1", "GigabitEthernet0/1.10", 10),
          c.dot1q("r1", "GigabitEthernet0/1.20", 20),
          c.dot1q("r1", "GigabitEthernet0/1.30", 30),
          c.dot1q("r1", "GigabitEthernet0/1.99", 99),
          c.ifaceIp("r1", "GigabitEthernet0/1.10", "192.168.10.1", MASK24),
          c.ifaceIp("r1", "GigabitEthernet0/1.20", "192.168.20.1", MASK24),
          c.ifaceIp("r1", "GigabitEthernet0/1.30", "192.168.30.1", MASK24),
          c.ifaceIp("r1", "GigabitEthernet0/1.99", "192.168.99.1", MASK24)
        ),
      },
      {
        title: "Switch management",
        detail: "Give SW1 the address 192.168.99.2/24 in VLAN 99 and a default gateway, so it can be reached from the other VLANs.",
        check: c.all(c.ifaceIp("sw1", "Vlan99", "192.168.99.2", MASK24), c.ifaceUp("sw1", "Vlan99"), c.defaultGateway("sw1", "192.168.99.1"), c.reaches("r1", "192.168.99.2")),
      },
      {
        title: "Addresses for staff and guests",
        detail: "On R1, DHCP pools STAFF and GUEST for their VLANs: default router .1, DNS 8.8.8.8, and .1 to .20 excluded in both. Then renew on RECEPTION and GUEST-LAPTOP.",
        check: c.all(
          c.dhcpPool("r1", "192.168.10.0", "192.168.10.1"),
          c.dhcpPool("r1", "192.168.30.0", "192.168.30.1"),
          c.dhcpPoolDns("r1", "192.168.10.0", "8.8.8.8"),
          c.dhcpExcludes("r1", "192.168.10.20"),
          c.dhcpExcludes("r1", "192.168.30.20"),
          c.dhcpLeased("reception", "192.168.10.0", MASK24),
          c.dhcpLeased("guest", "192.168.30.0", MASK24)
        ),
      },
      {
        title: "Internet",
        detail: "Address R1 Gi0/0 (203.0.113.2/30), add a default route to the provider, and PAT all of 192.168.0.0/16 to the Gi0/0 address (access list 1).",
        check: c.all(
          c.ifaceIp("r1", "GigabitEthernet0/0", "203.0.113.2", MASK30),
          c.staticRoute("r1", "0.0.0.0", "0.0.0.0", "203.0.113.1"),
          c.natOverload("r1"),
          c.natRole("r1", "GigabitEthernet0/0", "outside"),
          c.natRole("r1", "GigabitEthernet0/1.10", "inside"),
          c.natRole("r1", "GigabitEthernet0/1.30", "inside"),
          c.reaches("reception", "8.8.8.8")
        ),
      },
      {
        title: "Keep guests out",
        detail: "Guests may use the internet but must not reach any 192.168.x.x address except their own gateway for DHCP and DNS. Write extended ACL GUEST-IN and apply it inbound on Gi0/1.30.",
        check: c.all(c.aclApplied("r1", "GigabitEthernet0/1.30", "in", "GUEST-IN"), c.blocked("guest", "192.168.20.10"), c.blocked("guest", "192.168.10.1"), c.reaches("guest", "8.8.8.8"), c.reaches("reception", "192.168.20.10")),
      },
      {
        title: "SSH to the switch",
        detail: "On SW1: domain name brightsmile.lab, local user itadmin with a secret, RSA keys (2048 bits), SSH version 2 and VTY lines 0–15 that allow SSH only with local logins.",
        check: c.all(c.domainAndKeys("sw1"), c.sshV2("sw1"), c.vtySshOnly("sw1"), c.localUser("sw1", "itadmin")),
      },
      {
        title: "Prove it and save",
        detail: "From RECEPTION, ping 8.8.8.8 and IMG-SRV. From GUEST-LAPTOP, ping 8.8.8.8. Then save R1 and SW1.",
        check: c.all(c.reaches("reception", "8.8.8.8"), c.reaches("reception", "192.168.20.10"), c.reaches("guest", "8.8.8.8"), c.saved("r1"), c.saved("sw1")),
      },
    ],
    devices: [
      dhcpPc("reception", "RECEPTION"),
      dhcpPc("guest", "GUEST-LAPTOP"),
      pc("imgsrv", "IMG-SRV", "192.168.20.10", "192.168.20.1"),
      blank("r1", "R1", "2911"),
      blank("sw1", "SW1", "2960"),
      isp(),
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
      ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
      ["reception", "FastEthernet0", "sw1", "FastEthernet0/1"],
      ["guest", "FastEthernet0", "sw1", "FastEthernet0/2"],
      ["imgsrv", "FastEthernet0", "sw1", "FastEthernet0/24"],
    ],
    start: "sw1",
  },
  /* ============ 2. Fix: dental clinic ============ */
  {
    id: "mega-clinic-fix",
    title: "Mega fix: the dental clinic's bad Monday",
    difficulty: "Medium",
    minutes: 45,
    summary: "The clinic network from the build lab, after a weekend of 'small changes'. Six faults across VLANs, routing, DHCP, NAT, ACLs and SSH.",
    scenario:
      "This is Bright Smile Dental's finished network (the same plan as the build lab: VLAN 10 STAFF, 20 IMAGING, 30 GUEST, 99 MGMT, router-on-a-stick on R1 Gi0/1, DHCP and PAT on R1, ACL GUEST-IN for guests, SSH to SW1). The enable secret on every device is PassPath1. A contractor made changes over the weekend and kept no notes. Monday morning the front desk reports: reception has an address but can't open any website, nobody can pull up X-rays from the imaging server, patients on guest Wi-Fi get no address at all (and when they did last week, no internet), and IT can't SSH to the switch any more. Fix everything without removing any feature: guests must still be kept away from the clinic's own addresses.",
    flagWord: "bright_smile_fixed",
    tasks: [
      {
        title: "Gather the facts",
        detail: "Before changing anything, look: show interfaces trunk on SW1, show ip interface brief and show ip nat statistics on R1, show ip dhcp pool on R1 and ipconfig on RECEPTION.",
        check: c.all(c.ran("sw1", /^show interfaces trunk$/), c.ran("r1", /^show ip interface brief$/), c.ran("r1", /^show ip nat statistics$/), c.ran("r1", /^show ip dhcp pool/)),
      },
      {
        title: "Reception has no internet",
        detail: "RECEPTION gets an address but can't leave its VLAN, and even with the right gateway nothing would be translated. Fix both, then renew on RECEPTION.",
        check: c.all(c.pcGateway("reception", "192.168.10.1"), c.natRole("r1", "GigabitEthernet0/1.10", "inside"), c.reaches("reception", "8.8.8.8")),
      },
      {
        title: "Nobody reaches the imaging server",
        detail: "IMG-SRV is fine; its gateway on R1 isn't. Fix the VLAN 20 gateway.",
        check: c.all(c.dot1q("r1", "GigabitEthernet0/1.20", 20), c.reaches("reception", "192.168.20.10")),
      },
      {
        title: "Guests get no address",
        detail: "The guest laptop's DHCP requests never reach R1. Find where VLAN 30 is being dropped and fix it, then renew on GUEST-LAPTOP.",
        check: c.all(c.allowedIncludes("sw1", "GigabitEthernet0/1", [10, 20, 30, 99]), c.dhcpLeased("guest", "192.168.30.0", MASK24)),
      },
      {
        title: "Guests have no internet",
        detail: "With an address, guests still can't reach anything, not even the internet. GUEST-IN is right; how it's applied isn't. Guests must reach 8.8.8.8 and still be blocked from IMG-SRV.",
        check: c.all(c.aclApplied("r1", "GigabitEthernet0/1.30", "in", "GUEST-IN"), c.not(c.aclApplied("r1", "GigabitEthernet0/1.30", "out")), c.reaches("guest", "8.8.8.8"), c.blocked("guest", "192.168.20.10")),
      },
      {
        title: "SSH to the switch",
        detail: "IT's SSH sessions to SW1 (192.168.99.2) are refused. Make the VTY lines accept SSH only, with local logins.",
        check: c.vtySshOnly("sw1"),
      },
      {
        title: "Prove it and save",
        detail: "From RECEPTION ping 8.8.8.8 and IMG-SRV, from GUEST-LAPTOP ping 8.8.8.8, then save R1 and SW1.",
        check: c.all(c.reaches("reception", "8.8.8.8"), c.reaches("reception", "192.168.20.10"), c.reaches("guest", "8.8.8.8"), c.saved("r1"), c.saved("sw1")),
      },
    ],
    devices: [
      dhcpPc("reception", "RECEPTION"),
      dhcpPc("guest", "GUEST-LAPTOP"),
      pc("imgsrv", "IMG-SRV", "192.168.20.10", "192.168.20.1"),
      derived("r1", "R1", "2911"),
      derived("sw1", "SW1", "2960"),
      isp(),
    ],
    links: [
      ["r1", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
      ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
      ["reception", "FastEthernet0", "sw1", "FastEthernet0/1"],
      ["guest", "FastEthernet0", "sw1", "FastEthernet0/2"],
      ["imgsrv", "FastEthernet0", "sw1", "FastEthernet0/24"],
    ],
    start: "r1",
  },
];

DRAFTS.push(...HOTEL, ...SCHOOL, ...LOGISTICS, ...DMZ, ...DUALSTACK, ...CALLCENTRE, ...OSPF_AREAS, ...WAREHOUSE, ...SERVICES, ...CAFE, ...HOSPITAL, ...RETAIL, ...OSPF_LAN, ...EXPO, ...SCANNERS, ...SOHO, ...HARDENING, ...DUALWAN, ...DATAHALL, ...PBR, ...BGP, ...L3CORE, ...LIBRARY, ...FACTORY);

/** For the generator: the devices of each troubleshooting lab whose configuration it builds. */
export const DERIVED_DEVICES: Record<string, string[]> = Object.fromEntries(
  DRAFTS.map((draft) => [draft.id, draft.devices.filter((device) => "preset" in device && device.preset?.[0] === DERIVED).map((device) => device.id)])
);

export const MEGA_LABS: LabSpec[] = DRAFTS.map((draft) => ({
  ...draft,
  devices: draft.devices.map((device) =>
    "preset" in device && device.preset?.[0] === DERIVED ? { ...device, preset: MEGA_PRESETS[draft.id]?.[device.id] ?? [`hostname ${device.label}`] } : device
  ),
  level: draft.level ?? "CCNA",
  // In a troubleshooting lab the PCs were already on: they've asked for addresses (and may have failed).
  bootDhcp: draft.devices.some((device) => "preset" in device && device.preset?.[0] === DERIVED),
  topic: "Master",
  tasks: draft.tasks.map((task, index) => ({ ...task, hint: MEGA_HINTS[draft.id]?.[index] })),
}));



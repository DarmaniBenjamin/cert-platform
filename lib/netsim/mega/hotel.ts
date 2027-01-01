import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, dhcpPc, isp, pc, type Draft } from "./kit";

const PLAN =
  "Plan. VLAN 10 STAFF 10.10.10.0/24, VLAN 20 ROOMS 10.10.20.0/24, VLAN 30 POS 10.10.30.0/24. CORE (Catalyst 3650) routes between them with SVIs at .1 and hands out addresses. CORE Gi1/0/24 is a routed link 10.1.1.2/30 to EDGE Gi0/0/1 10.1.1.1/30; EDGE Gi0/0/0 is 203.0.113.2/30 to the ISP (203.0.113.1). The card-payment processor is 198.51.100.50 on the internet. ACCESS1 (2960) connects to CORE with two links, Gi0/1–2 to Gi1/0/1–2. ACCESS1 ports: Fa0/1 FRONT-DESK (VLAN 10, DHCP), Fa0/2 ROOM-101 (VLAN 20, DHCP), Fa0/3 the till POS-1 10.10.30.10 (VLAN 30), Fa0/4 the lobby KIOSK (VLAN 20, DHCP).";

const LINKS: LabSpec["links"] = [
  ["edge", "GigabitEthernet0/0/0", "isp", "GigabitEthernet0/0/0"],
  ["edge", "GigabitEthernet0/0/1", "core", "GigabitEthernet1/0/24"],
  ["core", "GigabitEthernet1/0/1", "access1", "GigabitEthernet0/1"],
  ["core", "GigabitEthernet1/0/2", "access1", "GigabitEthernet0/2"],
  ["frontdesk", "FastEthernet0", "access1", "FastEthernet0/1"],
  ["room101", "FastEthernet0", "access1", "FastEthernet0/2"],
  ["pos", "FastEthernet0", "access1", "FastEthernet0/3"],
  ["kiosk", "FastEthernet0", "access1", "FastEthernet0/4"],
];

const ISP = isp(undefined, undefined, undefined, ["interface loopback 2", "ip address 198.51.100.50 255.255.255.255"]);
const PCS = [dhcpPc("frontdesk", "FRONT-DESK"), dhcpPc("room101", "ROOM-101"), pc("pos", "POS-1", "10.10.30.10", "10.10.30.1"), dhcpPc("kiosk", "KIOSK")];

export const HOTEL: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-hotel-build",
    title: "Mega build: the harbour hotel",
    difficulty: "Hard",
    minutes: 75,
    summary: "A Layer 3 core switch, an LACP bundle, OSPF to the edge router, DHCP on the core, and ACLs that keep guest rooms and card terminals apart.",
    scenario: `The Harbour View Hotel is replacing its old flat network. The ISP is live; your three devices are new and at factory defaults, so everything else is yours. Guests in the rooms and on the lobby kiosk must only get the internet. The tills (POS) may only talk to the card-payment processor, nothing else, as the card company requires. ${PLAN}`,
    flagWord: "harbour_view_live",
    tasks: [
      {
        title: "Out of the box",
        detail: `Every device is at factory defaults. Name them (EDGE, CORE, ACCESS1), and on each one set the enable secret to ${SECRET} and turn off DNS lookups of mistyped commands.`,
        check: c.all(c.hostname("edge", "EDGE"), c.enableSecretSet("edge"), c.hostname("core", "CORE"), c.enableSecretSet("core"), c.hostname("access1", "ACCESS1"), c.enableSecretSet("access1")),
      },
      {
        title: "VLANs on both switches",
        detail: "Create VLAN 10 STAFF, 20 ROOMS and 30 POS on CORE and ACCESS1.",
        check: c.all(...(["core", "access1"] as const).flatMap((sw) => [c.vlanNamed(sw, 10, "STAFF"), c.vlanNamed(sw, 20, "ROOMS"), c.vlanNamed(sw, 30, "POS")])),
      },
      {
        title: "Bundle and trunk the uplink",
        detail: "Bundle ACCESS1 Gi0/1–2 and CORE Gi1/0/1–2 into port-channel 1 with LACP (both ends active), and make it an 802.1Q trunk carrying VLANs 10, 20 and 30.",
        check: c.all(
          c.bundled("core", 1, 2, "LACP"),
          c.bundled("access1", 1, 2, "LACP"),
          c.trunk("access1", "Port-channel1"),
          c.allowedIncludes("access1", "Port-channel1", [10, 20, 30]),
          c.allowedIncludes("core", "Port-channel1", [10, 20, 30])
        ),
      },
      {
        title: "Access ports and the root",
        detail: "Make ACCESS1 Fa0/1–4 access ports with PortFast and BPDU Guard (Fa0/1 FRONT-DESK VLAN 10, Fa0/2 ROOM-101 VLAN 20, Fa0/3 POS-1 VLAN 30, Fa0/4 KIOSK VLAN 20), and make CORE the root bridge for all three VLANs.",
        check: c.all(
          c.accessPort("access1", "FastEthernet0/1", 10),
          c.accessPort("access1", "FastEthernet0/2", 20),
          c.accessPort("access1", "FastEthernet0/3", 30),
          c.accessPort("access1", "FastEthernet0/4", 20),
          ...[1, 2, 3, 4].map((n) => c.edgeGuarded("access1", `FastEthernet0/${n}`)),
          c.stpRootIs("access1", 20, "core")
        ),
      },
      {
        title: "Gateways on the core",
        detail: "Turn on IP routing on CORE and create SVIs 10, 20 and 30 at .1 in each subnet.",
        check: c.all(c.ipRouting("core"), c.ifaceIp("core", "Vlan10", "10.10.10.1", MASK24), c.ifaceIp("core", "Vlan20", "10.10.20.1", MASK24), c.ifaceIp("core", "Vlan30", "10.10.30.1", MASK24), c.ifaceUp("core", "Vlan20")),
      },
      {
        title: "Core to edge",
        detail: "Make CORE Gi1/0/24 a routed port (10.1.1.2/30), and address EDGE Gi0/0/1 (10.1.1.1/30) and Gi0/0/0 (203.0.113.2/30).",
        check: c.all(
          c.routedPort("core", "GigabitEthernet1/0/24"),
          c.ifaceIp("edge", "GigabitEthernet0/0/1", "10.1.1.1", MASK30),
          c.ifaceIp("edge", "GigabitEthernet0/0/0", "203.0.113.2", MASK30),
          c.ifaceUp("edge", "GigabitEthernet0/0/0"),
          c.reaches("core", "10.1.1.1")
        ),
      },
      {
        title: "OSPF and the way out",
        detail: "Run OSPF 1, area 0, on CORE (router ID 2.2.2.2) and EDGE (1.1.1.1). Advertise the link and the three VLANs, keep the SVIs passive, give EDGE a default route to the ISP and have it advertise that default into OSPF.",
        check: c.all(c.ospfNbrFull("edge", "2.2.2.2"), c.ospfPassive("core", "Vlan20"), c.routeIs("edge", "10.10.30.0", 24, "O"), c.routeIs("core", "0.0.0.0", 0, "O*E2")),
      },
      {
        title: "DHCP on the core",
        detail: "Make CORE the DHCP server: pools STAFF and ROOMS for VLANs 10 and 20 (default router .1, DNS 8.8.8.8), excluding .1 to .9 in each. Renew on FRONT-DESK, ROOM-101 and KIOSK.",
        check: c.all(
          c.dhcpPool("core", "10.10.10.0", "10.10.10.1"),
          c.dhcpPool("core", "10.10.20.0", "10.10.20.1"),
          c.dhcpPoolDns("core", "10.10.20.0", "8.8.8.8"),
          c.dhcpLeased("frontdesk", "10.10.10.0", MASK24),
          c.dhcpLeased("room101", "10.10.20.0", MASK24),
          c.dhcpLeased("kiosk", "10.10.20.0", MASK24)
        ),
      },
      {
        title: "Internet for everyone",
        detail: "On EDGE, PAT 10.10.0.0/16 (access list 1) to the Gi0/0/0 address. Gi0/0/1 is inside.",
        check: c.all(c.natOverload("edge"), c.natRole("edge", "GigabitEthernet0/0/1", "inside"), c.natRole("edge", "GigabitEthernet0/0/0", "outside"), c.reaches("frontdesk", "8.8.8.8"), c.reaches("room101", "8.8.8.8")),
      },
      {
        title: "Rooms see only the internet",
        detail: "Extended ACL ROOMS-IN, inbound on CORE's VLAN 20 SVI: guests can't reach any 10.x.x.x address, but keep DHCP working and allow everything else.",
        check: c.all(c.aclApplied("core", "Vlan20", "in", "ROOMS-IN"), c.blocked("room101", "10.10.10.1"), c.blocked("room101", "10.10.30.10"), c.reaches("room101", "8.8.8.8")),
      },
      {
        title: "Tills talk only to the processor",
        detail: "Extended ACL POS-IN, inbound on CORE's VLAN 30 SVI: VLAN 30 may reach host 198.51.100.50 and nothing else.",
        check: c.all(c.aclApplied("core", "Vlan30", "in", "POS-IN"), c.reaches("pos", "198.51.100.50"), c.blocked("pos", "8.8.8.8"), c.blocked("pos", "10.10.10.1")),
      },
      {
        title: "Lock the lobby kiosk",
        detail: "On ACCESS1 Fa0/4: port security, one MAC address learned sticky, violation shutdown.",
        check: c.portSecurity("access1", "FastEthernet0/4", { max: 1, sticky: true, violation: "shutdown" }),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from FRONT-DESK and ROOM-101, ping 198.51.100.50 from POS-1, then save CORE, ACCESS1 and EDGE.",
        check: c.all(c.reaches("frontdesk", "8.8.8.8"), c.reaches("room101", "8.8.8.8"), c.reaches("pos", "198.51.100.50"), c.saved("core"), c.saved("access1"), c.saved("edge")),
      },
    ],
    devices: [...PCS, blank("edge", "EDGE", "4331"), blank("core", "CORE", "3650"), blank("access1", "ACCESS1", "2960"), ISP],
    links: LINKS,
    start: "access1",
  },

  /* ============ Fix ============ */
  {
    id: "mega-hotel-fix",
    title: "Mega fix: the hotel at check-in time",
    difficulty: "Hard",
    minutes: 60,
    summary: "The harbour hotel network, broken in six places: the uplink bundle, OSPF, the default route, DHCP options, the POS ACL and a kiosk that shut its own port.",
    scenario: `The Harbour View Hotel network from the build lab is fully configured, but an engineer 'tidied up' the configs last night. The enable secret on every device is PassPath1. It's check-in time and the manager's list is long: the front desk and every room are offline, the tills can't take card payments, guests who do get on can't open websites by name, and the lobby kiosk's port is dead. Find and fix every fault without removing any security feature. ${PLAN}`,
    flagWord: "harbour_view_fixed",
    tasks: [
      {
        title: "Look before you touch",
        detail: "Check the layers: show etherchannel summary and show port-security on ACCESS1; show ip ospf neighbor, show ip route and show access-lists on CORE.",
        check: c.all(
          c.ran("access1", /^show etherchannel summary$/),
          c.ran("access1", /^show port-security/),
          c.ran("core", /^show ip ospf neighbor$/),
          c.ran("core", /^show ip route/),
          c.ran("core", /^show (ip )?access-lists/)
        ),
      },
      {
        title: "The uplink is down",
        detail: "ACCESS1 and CORE won't form port-channel 1. Fix it so both links bundle with LACP, then renew on FRONT-DESK.",
        check: c.all(c.bundled("core", 1, 2, "LACP"), c.bundled("access1", 1, 2, "LACP"), c.dhcpLeased("frontdesk", "10.10.10.0", MASK24)),
      },
      {
        title: "No route to the edge",
        detail: "CORE and EDGE never become OSPF neighbours. Find what CORE is getting wrong and fix it.",
        check: c.ospfNbrFull("edge", "2.2.2.2"),
      },
      {
        title: "No way out",
        detail: "OSPF is up but CORE still has no default route. Fix it on EDGE.",
        check: c.routeIs("core", "0.0.0.0", 0, "O*E2"),
      },
      {
        title: "Websites by name don't work",
        detail: "Guests get an address but no DNS server. Fix the ROOMS pool (DNS 8.8.8.8) and renew on ROOM-101.",
        check: c.all(c.dhcpPoolDns("core", "10.10.20.0", "8.8.8.8"), c.dhcpLeased("room101", "10.10.20.0", MASK24), c.reaches("room101", "8.8.8.8")),
      },
      {
        title: "Card payments fail",
        detail: "The tills can't reach the processor at 198.51.100.50. Fix POS-IN so they can, and only that.",
        check: c.all(c.aclApplied("core", "Vlan30", "in", "POS-IN"), c.reaches("pos", "198.51.100.50"), c.blocked("pos", "8.8.8.8")),
      },
      {
        title: "The kiosk port is dead",
        detail: "Fa0/4 shut itself down: its port security settings don't fit the kiosk. Make it learn one sticky address with violation shutdown, bring the port back, and renew on KIOSK.",
        check: c.all(c.notErrDisabled("access1", "FastEthernet0/4"), c.portSecurity("access1", "FastEthernet0/4", { max: 1, sticky: true, violation: "shutdown" }), c.dhcpLeased("kiosk", "10.10.20.0", MASK24)),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from FRONT-DESK and ROOM-101 and 198.51.100.50 from POS-1, then save CORE, ACCESS1 and EDGE.",
        check: c.all(
          c.reaches("frontdesk", "8.8.8.8"),
          c.reaches("room101", "8.8.8.8"),
          c.reaches("pos", "198.51.100.50"),
          c.blocked("room101", "10.10.30.10"),
          c.saved("core"),
          c.saved("access1"),
          c.saved("edge")
        ),
      },
    ],
    devices: [...PCS, derived("edge", "EDGE", "4331"), derived("core", "CORE", "3650"), derived("access1", "ACCESS1", "2960"), ISP],
    links: LINKS,
    start: "core",
  },
];

import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, dhcpPc, isp, type Draft } from "./kit";

const PLAN =
  "Plan. R1 (2911) Gi0/0 to the ISP: 203.0.113.2/30 (ISP .1). R1 Gi0/1 to DSW Gi0/1 is a routed link: 10.0.0.1/30 and 10.0.0.2/30. DSW (3560) routes VLAN 10 DATA 192.168.10.0/24, VLAN 20 VOICE 192.168.20.0/24 and VLAN 99 MGMT 192.168.99.0/24 with SVIs at .1, and trunks (802.1Q) to AS Gi0/1 from its Gi0/2. R1 is the DHCP server for VLANs 10 and 20 (router .1, DNS 8.8.8.8, .1–.20 excluded). AS (2960) manages at 192.168.99.2. PC-1 on AS Fa0/1 and PC-2 on Fa0/2 each have an IP phone behind them (data 10, voice 20); the LOBBY-PHONE on Fa0/3 is a stand-alone phone in VLAN 20. All three hosts use DHCP.";

const LINKS: LabSpec["links"] = [
  ["r1", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["r1", "GigabitEthernet0/1", "dsw", "GigabitEthernet0/1"],
  ["dsw", "GigabitEthernet0/2", "as", "GigabitEthernet0/1"],
  ["pc1", "FastEthernet0", "as", "FastEthernet0/1"],
  ["pc2", "FastEthernet0", "as", "FastEthernet0/2"],
  ["lobby", "FastEthernet0", "as", "FastEthernet0/3"],
];

const HOSTS = [dhcpPc("pc1", "PC-1"), dhcpPc("pc2", "PC-2"), dhcpPc("lobby", "LOBBY-PHONE")];
const ALL = ["r1", "dsw", "as"];

export const L3CORE: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-l3core-build",
    title: "Mega build: phones on a Layer 3 core switch",
    difficulty: "Hard",
    minutes: 70,
    summary: "Inter-VLAN routing on a 3560 with SVIs and a routed uplink, an 802.1Q trunk the old-fashioned way, a central DHCP server reached through ip helper-address, voice VLANs, PAT, and LLDP with CDP off toward the provider.",
    scenario: `An accountancy is retiring its router-on-a-stick: the Catalyst 3560 will route between VLANs itself, and the router only does the internet and DHCP. Every desk gets an IP phone. All three devices are at factory defaults; the ISP is live. ${PLAN}`,
    flagWord: "svi_routed",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name R1, DSW and AS, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("r1", "R1"), c.hostname("dsw", "DSW"), c.hostname("as", "AS"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "VLANs and an 802.1Q trunk",
        detail: "VLANs 10 DATA, 20 VOICE and 99 MGMT on DSW and AS. The 3560 can trunk ISL or 802.1Q, so on DSW Gi0/2 set the encapsulation to dot1q before making it a trunk; AS Gi0/1 is a trunk too.",
        check: c.all(c.vlanNamed("dsw", 20, "VOICE"), c.vlanNamed("as", 99, "MGMT"), c.trunk("dsw", "GigabitEthernet0/2"), c.trunk("as", "GigabitEthernet0/1"), c.ran("dsw", /^switchport trunk encapsulation dot1q$/)),
      },
      {
        title: "Desks and phones",
        detail: "AS Fa0/1–2: access VLAN 10, voice VLAN 20, PortFast. Fa0/3: access VLAN 20, PortFast. AS manages at 192.168.99.2 on VLAN 99 with gateway 192.168.99.1.",
        check: c.all(c.voiceVlan("as", "FastEthernet0/1", 20), c.voiceVlan("as", "FastEthernet0/2", 20), c.accessPort("as", "FastEthernet0/3", 20), c.ifaceIp("as", "Vlan99", "192.168.99.2", MASK24), c.defaultGateway("as", "192.168.99.1")),
      },
      {
        title: "The switch becomes a router",
        detail: "On DSW turn on IP routing, create the three SVIs, and make Gi0/1 a routed port (10.0.0.2/30) with a default route to R1.",
        check: c.all(c.ipRouting("dsw"), c.routedPort("dsw", "GigabitEthernet0/1"), c.ifaceIp("dsw", "GigabitEthernet0/1", "10.0.0.2", MASK30), c.ifaceIp("dsw", "Vlan20", "192.168.20.1", MASK24), c.defaultRoute("dsw"), c.reaches("as", "192.168.10.1")),
      },
      {
        title: "R1: internet and the way back",
        detail: "R1 Gi0/0 and Gi0/1 addresses, a default route to the ISP and one summary route 192.168.0.0/16 back to DSW. PAT 192.168.0.0/16 (access list 1) to Gi0/0.",
        check: c.all(c.ifaceIp("r1", "GigabitEthernet0/1", "10.0.0.1", MASK30), c.staticRoute("r1", "192.168.0.0", "255.255.0.0", "10.0.0.2"), c.natOverload("r1"), c.reaches("as", "8.8.8.8")),
      },
      {
        title: "DHCP from across the network",
        detail: "R1 serves pools DATA and VOICE. DHCP broadcasts don't cross routers, so add ip helper-address 10.0.0.1 on DSW's VLAN 10 and 20 SVIs. Renew on all three hosts.",
        check: c.all(c.helperAddress("dsw", "Vlan10", "10.0.0.1"), c.helperAddress("dsw", "Vlan20", "10.0.0.1"), c.dhcpLeased("pc1", "192.168.10.0", MASK24), c.dhcpLeased("pc2", "192.168.10.0", MASK24), c.dhcpLeased("lobby", "192.168.20.0", MASK24)),
      },
      {
        title: "Neighbor discovery",
        detail: "Turn on LLDP on all three (lldp run) and turn CDP off on R1's ISP-facing Gi0/0. Check show lldp neighbors on DSW.",
        check: c.all(...ALL.map((id) => c.lldpRunning(id)), c.cdpDisabledOn("r1", "GigabitEthernet0/0"), c.ran("dsw", /^show lldp neighbors/)),
      },
      {
        title: "Prove it and save",
        detail: "From PC-1 ping 8.8.8.8 and the LOBBY-PHONE's gateway 192.168.20.1, from LOBBY-PHONE ping 8.8.8.8, then save all three.",
        check: c.all(c.reaches("pc1", "8.8.8.8"), c.reaches("pc1", "192.168.20.1"), c.reaches("lobby", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, blank("r1", "R1", "2911"), blank("dsw", "DSW", "3560"), blank("as", "AS", "2960"), isp()],
    links: LINKS,
    start: "dsw",
  },

  /* ============ Fix ============ */
  {
    id: "mega-l3core-fix",
    title: "Mega fix: the morning after the core switch went in",
    difficulty: "Hard",
    minutes: 45,
    summary: "The Layer 3 core with five faults: an ISL trunk facing an 802.1Q-only switch, routing never turned on, a helper address pointing nowhere, a too-narrow route back and LLDP off on the access switch.",
    scenario: `The contractor finished the 3560 install at 2 a.m. and left. Nobody has an address, the phones are dead and the helpdesk can't even see the access switch. The enable secret on every device is ${SECRET}. ${PLAN}`,
    flagWord: "core_live",
    tasks: [
      {
        title: "Look first",
        detail: "Run show interfaces trunk and show ip route on DSW, show ip interface brief on DSW, and show ip route on R1.",
        check: c.all(c.ran("dsw", /^show interfaces trunk$/), c.ran("dsw", /^show ip route/), c.ran("dsw", /^show ip interface brief$/), c.ran("r1", /^show ip route/)),
      },
      {
        title: "The trunk carries nothing",
        detail: "DSW and AS disagree on how to tag frames. A 2960 only speaks 802.1Q.",
        check: c.all(c.trunk("dsw", "GigabitEthernet0/2"), c.reaches("as", "192.168.99.1")),
      },
      {
        title: "VLANs can't talk",
        detail: "The SVIs are up, but DSW isn't routing between them or toward R1.",
        check: c.all(c.ipRouting("dsw"), c.reaches("as", "10.0.0.1")),
      },
      {
        title: "Nothing comes back from R1",
        detail: "R1's route back to the office covers too little. Fix it so all of 192.168.0.0/16 goes to DSW.",
        check: c.all(c.staticRoute("r1", "192.168.0.0", "255.255.0.0", "10.0.0.2"), c.reaches("as", "8.8.8.8")),
      },
      {
        title: "The phones get no address",
        detail: "VLAN 20's DHCP requests are relayed to the wrong place. Fix it, then renew on LOBBY-PHONE and both PCs.",
        check: c.all(c.helperAddress("dsw", "Vlan20", "10.0.0.1"), c.dhcpLeased("lobby", "192.168.20.0", MASK24), c.dhcpLeased("pc1", "192.168.10.0", MASK24), c.dhcpLeased("pc2", "192.168.10.0", MASK24)),
      },
      {
        title: "DSW can't see AS",
        detail: "show lldp neighbors on DSW doesn't list AS. Fix it.",
        check: c.lldpRunning("as"),
      },
      {
        title: "Prove it and save",
        detail: "From PC-1 ping 8.8.8.8 and 192.168.20.1, from LOBBY-PHONE ping 8.8.8.8, then save all three.",
        check: c.all(c.reaches("pc1", "8.8.8.8"), c.reaches("pc1", "192.168.20.1"), c.reaches("lobby", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, derived("r1", "R1", "2911"), derived("dsw", "DSW", "3560"), derived("as", "AS", "2960"), isp()],
    links: LINKS,
    start: "dsw",
  },
];

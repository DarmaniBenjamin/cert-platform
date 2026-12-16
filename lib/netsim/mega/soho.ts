import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, dhcpPc, pc, type Draft } from "./kit";

const PLAN =
  "Plan. The provider gives the office its public address by DHCP on CPE Gi0/0 (the ISP router is 203.0.113.1 and also serves NTP). CPE (2911) Gi0/1 connects to SW Gi0/1 with subinterfaces for VLAN 10 DATA 192.168.10.0/24, VLAN 20 VOICE 192.168.20.0/24 and VLAN 30 CAMERAS 192.168.30.0/24 (.1 in each). SW (2960): DESK-1 on Fa0/1 and DESK-2 on Fa0/2, each with an IP phone behind it (data VLAN 10, voice VLAN 20); the camera recorder NVR 192.168.30.10 on Fa0/3 (VLAN 30).";

const LINKS: LabSpec["links"] = [
  ["cpe", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["cpe", "GigabitEthernet0/1", "sw", "GigabitEthernet0/1"],
  ["desk1", "FastEthernet0", "sw", "FastEthernet0/1"],
  ["desk2", "FastEthernet0", "sw", "FastEthernet0/2"],
  ["nvr", "FastEthernet0", "sw", "FastEthernet0/3"],
];

const ISP: LabDeviceSpec = {
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: [
    "hostname ISP",
    "interface gigabitethernet0/0/0",
    "ip address 203.0.113.1 255.255.255.248",
    "no shutdown",
    "interface loopback 0",
    "ip address 8.8.8.8 255.255.255.255",
    "exit",
    "ip dhcp excluded-address 203.0.113.1 203.0.113.3",
    "ip dhcp pool CUSTOMERS",
    "network 203.0.113.0 255.255.255.248",
    "default-router 203.0.113.1",
    "dns-server 8.8.8.8",
    "exit",
    "ntp master 2",
  ],
};
const PCS = [dhcpPc("desk1", "DESK-1"), dhcpPc("desk2", "DESK-2"), pc("nvr", "NVR", "192.168.30.10", "192.168.30.1")];

export const SOHO: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-soho-build",
    title: "Mega build: the small office on a DHCP internet line",
    difficulty: "Medium",
    minutes: 60,
    summary: "A router that gets its own WAN address by DHCP, voice VLANs for desk phones, PAT, a camera network nobody outside the office VLAN may touch, NTP from the provider and SSH.",
    scenario: `A law office's new internet line hands out its address by DHCP, like most business broadband. Desks have a PC with an IP phone daisy-chained behind it, and the security cameras must only be reachable from the office PCs. The router and switch are at factory defaults. ${PLAN}`,
    flagWord: "soho_online",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name CPE and SW, set the enable secret ${SECRET} and turn off DNS lookups on both.`,
        check: c.all(c.hostname("cpe", "CPE"), c.hostname("sw", "SW"), c.enableSecretSet("cpe"), c.enableSecretSet("sw")),
      },
      {
        title: "Desks with phones",
        detail: "On SW: VLANs 10 DATA, 20 VOICE and 30 CAMERAS. Fa0/1–2: access VLAN 10, voice VLAN 20, PortFast. Fa0/3: access VLAN 30. Gi0/1: trunk.",
        check: c.all(c.vlanNamed("sw", 20, "VOICE"), c.accessPort("sw", "FastEthernet0/1", 10), c.voiceVlan("sw", "FastEthernet0/1", 20), c.voiceVlan("sw", "FastEthernet0/2", 20), c.accessPort("sw", "FastEthernet0/3", 30), c.trunk("sw", "GigabitEthernet0/1")),
      },
      {
        title: "The WAN by DHCP",
        detail: "Make CPE Gi0/0 a DHCP client and bring it up. It must get an address from the provider (and a default route with it).",
        check: c.all(c.dhcpClientBound("cpe", "GigabitEthernet0/0"), c.hasDefaultRoute("cpe"), c.reaches("cpe", "8.8.8.8")),
      },
      {
        title: "Gateways and DHCP",
        detail: "CPE: subinterfaces .10, .20 and .30, and DHCP pools DATA and VOICE (router .1, DNS 8.8.8.8, .1–.20 excluded). Renew on both desks.",
        check: c.all(c.dot1q("cpe", "GigabitEthernet0/1.30", 30), c.dhcpPool("cpe", "192.168.10.0", "192.168.10.1"), c.dhcpPool("cpe", "192.168.20.0", "192.168.20.1"), c.dhcpLeased("desk1", "192.168.10.0", MASK24), c.dhcpLeased("desk2", "192.168.10.0", MASK24)),
      },
      {
        title: "Internet for data and voice",
        detail: "PAT VLANs 10 and 20 (access list 1: 192.168.10.0/24 and 192.168.20.0/24) to Gi0/0's address. Cameras don't get internet.",
        check: c.all(c.natOverload("cpe"), c.aclPermitsNet("cpe", "1", "192.168.10.0", "0.0.0.255"), c.aclPermitsNet("cpe", "1", "192.168.20.0", "0.0.0.255"), c.reaches("desk1", "8.8.8.8"), c.blocked("nvr", "8.8.8.8")),
      },
      {
        title: "Only office PCs see the cameras",
        detail: "Standard ACL CAMERA-ACCESS permits 192.168.10.0/24 only. Apply it outbound on Gi0/1.30, as close to the cameras as possible.",
        check: c.all(c.aclKindIs("cpe", "CAMERA-ACCESS", "standard"), c.aclApplied("cpe", "GigabitEthernet0/1.30", "out", "CAMERA-ACCESS"), c.reaches("desk1", "192.168.30.10")),
      },
      {
        title: "Time and remote access",
        detail: "CPE syncs NTP from the provider (203.0.113.1). SSH on CPE: domain name lawoffice.lab, local user itadmin with a secret, RSA 2048, SSH version 2, VTY lines SSH only with local login.",
        check: c.all(c.ntpSynced("cpe"), c.domainAndKeys("cpe"), c.sshV2("cpe"), c.vtySshOnly("cpe"), c.localUser("cpe", "itadmin")),
      },
      {
        title: "Prove it and save",
        detail: "From DESK-1 ping 8.8.8.8 and the NVR, from DESK-2 ping 8.8.8.8, then save CPE and SW.",
        check: c.all(c.reaches("desk1", "8.8.8.8"), c.reaches("desk1", "192.168.30.10"), c.reaches("desk2", "8.8.8.8"), c.saved("cpe"), c.saved("sw")),
      },
    ],
    devices: [...PCS, blank("cpe", "CPE", "2911"), blank("sw", "SW", "2960"), ISP],
    links: LINKS,
    start: "cpe",
  },

  /* ============ Fix ============ */
  {
    id: "mega-soho-fix",
    title: "Mega fix: the office after the new modem",
    difficulty: "Medium",
    minutes: 40,
    summary: "The DHCP-WAN small office with five faults: a WAN that was hard-coded, a NAT list that misses the phones, a desk with no voice VLAN, a camera ACL facing the wrong way and a pool with the wrong gateway.",
    scenario: `The provider swapped the office's modem and a technician 'helped' with the router. The enable secret on both devices is ${SECRET}. Now nothing reaches the internet, DESK-2's phone doesn't work, phones can't call out even when the internet is back, nobody can see the cameras, and DESK-1 can't reach anything off its own subnet. ${PLAN}`,
    flagWord: "soho_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip interface brief, show ip route, show ip nat statistics and show access-lists on CPE, and show interfaces switchport on SW.",
        check: c.all(c.ran("cpe", /^show ip interface brief$/), c.ran("cpe", /^show ip route/), c.ran("cpe", /^show ip nat statistics$/), c.ran("sw", /^show interfaces .*switchport$/i)),
      },
      {
        title: "No internet at all",
        detail: "Someone typed a fixed address on Gi0/0 that isn't the provider's. Make it a DHCP client again.",
        check: c.all(c.dhcpClientBound("cpe", "GigabitEthernet0/0"), c.reaches("cpe", "8.8.8.8")),
      },
      {
        title: "DESK-1 can't leave its subnet",
        detail: "The desks get addresses but the wrong gateway. Fix the DATA pool and renew on both desks.",
        check: c.all(c.dhcpPool("cpe", "192.168.10.0", "192.168.10.1"), c.pcGateway("desk1", "192.168.10.1"), c.pcGateway("desk2", "192.168.10.1"), c.reaches("desk1", "8.8.8.8")),
      },
      {
        title: "Phones can't call out",
        detail: "Access list 1 only translates the data VLAN. Add the voice VLAN.",
        check: c.all(c.aclPermitsNet("cpe", "1", "192.168.20.0", "0.0.0.255"), c.aclPermitsNet("cpe", "1", "192.168.10.0", "0.0.0.255")),
      },
      {
        title: "DESK-2's phone is dead",
        detail: "The phone behind DESK-2 doesn't know which VLAN to use. Fix Fa0/2.",
        check: c.voiceVlan("sw", "FastEthernet0/2", 20),
      },
      {
        title: "Nobody sees the cameras",
        detail: "CAMERA-ACCESS is applied in the wrong direction, so it checks the cameras' own address. Fix it.",
        check: c.all(c.aclApplied("cpe", "GigabitEthernet0/1.30", "out", "CAMERA-ACCESS"), c.not(c.aclApplied("cpe", "GigabitEthernet0/1.30", "in")), c.reaches("desk1", "192.168.30.10")),
      },
      {
        title: "Prove it and save",
        detail: "From DESK-1 ping 8.8.8.8 and the NVR, from DESK-2 ping 8.8.8.8, then save CPE and SW.",
        check: c.all(c.reaches("desk1", "8.8.8.8"), c.reaches("desk1", "192.168.30.10"), c.reaches("desk2", "8.8.8.8"), c.saved("cpe"), c.saved("sw")),
      },
    ],
    devices: [...PCS, derived("cpe", "CPE", "2911"), derived("sw", "SW", "2960"), ISP],
    links: LINKS,
    start: "cpe",
  },
];

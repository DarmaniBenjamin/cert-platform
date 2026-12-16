import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, dhcpPc, pc, type Draft } from "./kit";

const PLAN =
  "Plan. VLAN 10 USERS 10.50.10.0/24 and VLAN 20 SERVERS 10.50.20.0/24. EDGE routes both on Gi0/1 subinterfaces (.1 in each) and connects to the ISP on Gi0/0 (203.0.113.2/30, ISP 203.0.113.1, which is also the NTP source). SW1 (2960) is managed at 10.50.20.2 in VLAN 20; its Gi0/1 goes to EDGE. In the server VLAN: the DHCP server SRV-R (a router used as a server, Gi0/0 10.50.20.5 on SW1 Fa0/20) and the monitoring server NMS 10.50.20.10 on SW1 Fa0/21. USER-1 and USER-2 are on SW1 Fa0/1 and Fa0/2 in VLAN 10 and get addresses from SRV-R through EDGE.";

const LINKS: LabSpec["links"] = [
  ["edge", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["edge", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["srv", "GigabitEthernet0/0", "sw1", "FastEthernet0/20"],
  ["nms", "FastEthernet0", "sw1", "FastEthernet0/21"],
  ["user1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["user2", "FastEthernet0", "sw1", "FastEthernet0/2"],
];

const ISP: LabDeviceSpec = {
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: ["hostname ISP", "interface gigabitethernet0/0/0", "ip address 203.0.113.1 255.255.255.252", "no shutdown", "interface loopback 0", "ip address 8.8.8.8 255.255.255.255", "exit", "ntp master 2"],
};
const PCS = [dhcpPc("user1", "USER-1"), dhcpPc("user2", "USER-2"), pc("nms", "NMS", "10.50.20.10", "10.50.20.1")];
const ALL = ["edge", "sw1", "srv"];

export const SERVICES: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-services-build",
    title: "Mega build: the managed-services contract",
    difficulty: "Medium",
    minutes: 75,
    summary: "Everything an MSP turns on before handing over a site: DHCP relay to a central server, NTP from the provider, syslog, SNMP, CDP and LLDP set deliberately, and SSH on every box.",
    scenario: `Your company has won the contract to run a small office's network and the service checklist is strict: one central DHCP server, every clock synced, every log on the NMS, SNMP for the monitoring tool, discovery protocols off toward the provider, and SSH only. EDGE, SW1 and SRV-R are at factory defaults; the ISP is live. ${PLAN}`,
    flagWord: "managed_services_on",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name the devices EDGE, SW1 and SRV-R, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("edge", "EDGE"), c.hostname("sw1", "SW1"), c.hostname("srv", "SRV-R"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "Switching",
        detail: "On SW1: VLAN 10 USERS and VLAN 20 SERVERS, Gi0/1 a trunk for both, Fa0/1–2 in VLAN 10 and Fa0/20–21 in VLAN 20 as access ports with PortFast, and management address 10.50.20.2/24 with default gateway 10.50.20.1.",
        check: c.all(c.vlanNamed("sw1", 10, "USERS"), c.vlanNamed("sw1", 20, "SERVERS"), c.trunk("sw1", "GigabitEthernet0/1"), c.accessPort("sw1", "FastEthernet0/2", 10), c.accessPort("sw1", "FastEthernet0/20", 20), c.ifaceIp("sw1", "Vlan20", "10.50.20.2", MASK24), c.defaultGateway("sw1", "10.50.20.1")),
      },
      {
        title: "Routing on EDGE",
        detail: "EDGE: Gi0/0 to the ISP, subinterfaces Gi0/1.10 and Gi0/1.20, a default route to the ISP, and PAT for 10.50.0.0/16 (access list 1).",
        check: c.all(c.dot1q("edge", "GigabitEthernet0/1.10", 10), c.ifaceIp("edge", "GigabitEthernet0/1.20", "10.50.20.1", MASK24), c.natOverload("edge"), c.reaches("nms", "8.8.8.8"), c.reaches("edge", "10.50.20.2")),
      },
      {
        title: "A central DHCP server",
        detail: "Address SRV-R Gi0/0 (10.50.20.5/24) with a default route to EDGE, and give it pool USERS for 10.50.10.0/24 (router .1, DNS 8.8.8.8, .1–.20 excluded). Have EDGE relay VLAN 10 to it and renew on both users.",
        check: c.all(c.ifaceIp("srv", "GigabitEthernet0/0", "10.50.20.5", MASK24), c.dhcpPool("srv", "10.50.10.0", "10.50.10.1"), c.helperAddress("edge", "GigabitEthernet0/1.10", "10.50.20.5"), c.dhcpLeased("user1", "10.50.10.0", MASK24), c.dhcpLeased("user2", "10.50.10.0", MASK24), c.reaches("user1", "8.8.8.8")),
      },
      {
        title: "One time for everyone",
        detail: "EDGE syncs from the ISP (203.0.113.1); SW1 and SRV-R sync from EDGE's server-VLAN address (10.50.20.1).",
        check: c.all(c.ntpSynced("edge"), c.ntpSynced("sw1"), c.ntpSynced("srv")),
      },
      {
        title: "Every log on the NMS",
        detail: "EDGE, SW1 and SRV-R log to the NMS (10.50.20.10) at level notifications (5), with log timestamps.",
        check: c.all(...ALL.flatMap((id) => [c.loggingHost(id, "10.50.20.10"), c.loggingTrap(id, 5), c.logTimestamps(id)])),
      },
      {
        title: "SNMP",
        detail: "On EDGE and SW1: read-only community PP-MONITOR, read-write community PP-ADMIN, and a location (the office address, any text).",
        check: c.all(c.snmpCommunity("edge", "PP-MONITOR", "ro"), c.snmpCommunity("edge", "PP-ADMIN", "rw"), c.snmpCommunity("sw1", "PP-MONITOR", "ro"), c.snmpLocation("edge"), c.snmpLocation("sw1")),
      },
      {
        title: "Discovery, deliberately",
        detail: "Turn LLDP on for EDGE and SW1, and stop CDP on EDGE's interface toward the ISP only.",
        check: c.all(c.lldpRunning("edge"), c.lldpRunning("sw1"), c.cdpDisabledOn("edge", "GigabitEthernet0/0"), c.not(c.cdpRunOff("edge"))),
      },
      {
        title: "SSH everywhere",
        detail: "On all three: domain name msp.lab, local user netops with a secret, RSA keys (2048), SSH version 2, VTY lines SSH only with local login.",
        check: c.all(...ALL.flatMap((id) => [c.domainAndKeys(id), c.sshV2(id), c.vtySshOnly(id), c.localUser(id, "netops")])),
      },
      {
        title: "Prove it and save",
        detail: "From USER-1 and USER-2 ping 8.8.8.8, then save EDGE, SW1 and SRV-R.",
        check: c.all(c.reaches("user1", "8.8.8.8"), c.reaches("user2", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("edge", "EDGE", "2911"), blank("sw1", "SW1", "2960"), blank("srv", "SRV-R", "2911"), ISP],
    links: LINKS,
    start: "edge",
  },

  /* ============ Fix ============ */
  {
    id: "mega-services-fix",
    title: "Mega fix: the monitoring dashboard is red",
    difficulty: "Medium",
    minutes: 45,
    summary: "The managed-services site with five service faults: a DHCP server with no way back, a wrong relay, an unsynced clock, a missing log destination and an SNMP community the tool doesn't know.",
    scenario: `The managed-services site from the build lab is reporting red on every dashboard. The enable secret on every device is ${SECRET}. Users have no addresses, SW1's clock is wrong, EDGE's logs never reach the NMS, the monitoring tool can't poll SW1, and SSH to EDGE is refused. ${PLAN}`,
    flagWord: "managed_services_green",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip dhcp binding and show ip route on SRV-R, show ntp associations on SW1, show logging on EDGE and show snmp community on SW1.",
        check: c.all(c.ran("srv", /^show ip dhcp binding$/), c.ran("srv", /^show ip route/), c.ran("sw1", /^show ntp (associations|status)$/), c.ran("edge", /^show logging$/)),
      },
      {
        title: "Users get no address",
        detail: "Two faults: EDGE relays to the wrong place, and even the right server couldn't answer a remote subnet. Fix both and renew on both users.",
        check: c.all(c.helperAddress("edge", "GigabitEthernet0/1.10", "10.50.20.5"), c.dhcpLeased("user1", "10.50.10.0", MASK24), c.dhcpLeased("user2", "10.50.10.0", MASK24)),
      },
      {
        title: "SW1's clock",
        detail: "SW1 isn't synced. Point it at EDGE (10.50.20.1).",
        check: c.ntpSynced("sw1"),
      },
      {
        title: "EDGE's logs",
        detail: "EDGE logs to an address that doesn't exist. Send them to the NMS.",
        check: c.all(c.loggingHost("edge", "10.50.20.10")),
      },
      {
        title: "SNMP polling fails",
        detail: "The monitoring tool polls SW1 with the read-only community PP-MONITOR. Fix SW1 to match.",
        check: c.snmpCommunity("sw1", "PP-MONITOR", "ro"),
      },
      {
        title: "SSH to EDGE is refused",
        detail: "Make EDGE's VTY lines accept SSH only, with local logins.",
        check: c.vtySshOnly("edge"),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from both users and save EDGE, SW1 and SRV-R.",
        check: c.all(c.reaches("user1", "8.8.8.8"), c.reaches("user2", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, derived("edge", "EDGE", "2911"), derived("sw1", "SW1", "2960"), derived("srv", "SRV-R", "2911"), ISP],
    links: LINKS,
    start: "edge",
  },
];

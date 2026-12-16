import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, dhcpPc, type Draft } from "./kit";

const PLAN =
  "Plan. VLAN 10 USERS 192.168.10.0/24, VLAN 99 MGMT 192.168.99.0/24, VLAN 998 NATIVE (unused, the trunks' native VLAN) and VLAN 999 PARKED (unused ports). R1 (2911) routes VLANs 10 and 99 on Gi0/1 subinterfaces (.1) and serves DHCP for VLAN 10. SW1 (2960) Gi0/1 goes to R1 and Gi0/2 to SW2 Gi0/1. Management addresses: R1 192.168.99.1, SW1 192.168.99.2, SW2 192.168.99.3. Users: USER-1 on SW1 Fa0/1, USER-2 on SW2 Fa0/1 (VLAN 10, DHCP). Local accounts on every device: netadmin (privilege 15, scrypt secret) and helpdesk (privilege 1).";

const LINKS: LabSpec["links"] = [
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["sw1", "GigabitEthernet0/2", "sw2", "GigabitEthernet0/1"],
  ["user1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["user2", "FastEthernet0", "sw2", "FastEthernet0/1"],
];

const PCS = [dhcpPc("user1", "USER-1"), dhcpPc("user2", "USER-2")];
const ALL = ["r1", "sw1", "sw2"];
const SWITCHES = ["sw1", "sw2"];

export const HARDENING: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-hardening-build",
    title: "Mega build: harden the branch before the audit",
    difficulty: "Medium",
    minutes: 70,
    summary: "Device hardening end to end: secrets and encrypted passwords, console and VTY lines, privilege levels, SSH only, banners, static trunks on an unused native VLAN, parked ports, CDP off at the edge and port security.",
    scenario: `An auditor visits the branch next week with a checklist. You're building the branch's router and two switches from factory defaults, and every item on the checklist must be in place before the network carries any traffic. ${PLAN}`,
    flagWord: "audit_ready",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name R1, SW1 and SW2, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("r1", "R1"), c.hostname("sw1", "SW1"), c.hostname("sw2", "SW2"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "VLANs and safe trunks",
        detail: "On both switches create VLANs 10 USERS, 99 MGMT, 998 NATIVE and 999 PARKED. SW1 Gi0/1–2 and SW2 Gi0/1 are static trunks with DTP off (nonegotiate), carrying VLANs 10 and 99 only; the SW1–SW2 trunk uses native VLAN 998 at both ends.",
        check: c.all(...SWITCHES.flatMap((id) => [c.vlanNamed(id, 998, "NATIVE"), c.vlanNamed(id, 999, "PARKED")]), c.staticTrunk("sw1", "GigabitEthernet0/2"), c.staticTrunk("sw2", "GigabitEthernet0/1"), c.staticTrunk("sw1", "GigabitEthernet0/1"), c.allowedExactly("sw2", "GigabitEthernet0/1", [10, 99]), c.nativeVlan("sw1", "GigabitEthernet0/2", 998), c.nativeVlan("sw2", "GigabitEthernet0/1", 998)),
      },
      {
        title: "Routing, DHCP and management addresses",
        detail: "R1: Gi0/1.10 and Gi0/1.99, and pool USERS for VLAN 10 (router .1, .1–.20 excluded). Both switches get their management address in VLAN 99 and default gateway 192.168.99.1. Renew on both users.",
        check: c.all(c.dot1q("r1", "GigabitEthernet0/1.99", 99), c.ifaceIp("sw2", "Vlan99", "192.168.99.3", MASK24), c.defaultGateway("sw2", "192.168.99.1"), c.dhcpLeased("user1", "192.168.10.0", MASK24), c.dhcpLeased("user2", "192.168.10.0", MASK24), c.reaches("user2", "192.168.99.3")),
      },
      {
        title: "Edge ports",
        detail: "USER ports (Fa0/1 on both switches): access VLAN 10, PortFast, BPDU Guard, CDP off, and port security (max 1, sticky, violation restrict). Every other FastEthernet port: access VLAN 999 and shut down.",
        check: c.all(
          ...SWITCHES.flatMap((id) => [c.edgeGuarded(id, "FastEthernet0/1"), c.cdpDisabledOn(id, "FastEthernet0/1"), c.portSecurity(id, "FastEthernet0/1", { max: 1, sticky: true, violation: "restrict" }), c.accessPort(id, "FastEthernet0/24", 999), c.not(c.ifaceEnabled(id, "FastEthernet0/2"))])
        ),
      },
      {
        title: "Accounts and privilege levels",
        detail: "On all three: user netadmin with privilege 15 and an scrypt secret (algorithm-type scrypt), user helpdesk with privilege 1, and service password-encryption.",
        check: c.all(...ALL.flatMap((id) => [c.userPrivilegeIs(id, "netadmin", 15), c.userPrivilegeIs(id, "helpdesk", 1)])),
      },
      {
        title: "The console",
        detail: "On all three: a console password with login, exec-timeout 5 minutes and logging synchronous.",
        check: c.all(...ALL.flatMap((id) => [c.secured(id), c.execTimeoutIs(id, "con", 5), c.loggingSync(id, "con")])),
      },
      {
        title: "SSH only, with a warning",
        detail: "On all three: domain name branch.lab, RSA 2048, SSH version 2, VTY lines 0–15 with local login, SSH only and exec-timeout 10 minutes, and a login banner (banner motd) warning against unauthorised access.",
        check: c.all(...ALL.flatMap((id) => [c.domainAndKeys(id), c.sshV2(id), c.vtySshOnly(id), c.execTimeoutIs(id, "vty", 10), c.bannerSet(id)])),
      },
      {
        title: "Prove it and save",
        detail: "From USER-1 ping 192.168.99.3 and from USER-2 ping 192.168.10.1, then save all three devices.",
        check: c.all(c.reaches("user1", "192.168.99.3"), c.reaches("user2", "192.168.10.1"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("r1", "R1", "2911"), blank("sw1", "SW1", "2960"), blank("sw2", "SW2", "2960")],
    links: LINKS,
    start: "sw1",
  },

  /* ============ Fix ============ */
  {
    id: "mega-hardening-fix",
    title: "Mega fix: the audit found these",
    difficulty: "Medium",
    minutes: 40,
    summary: "The hardened branch failed its audit in six places: Telnet allowed, readable passwords, a console that never times out, an over-privileged help desk account, a trunk that negotiates and a native VLAN mismatch.",
    scenario: `The auditor's report on the hardened branch from the build lab lists six findings. The enable secret on every device is ${SECRET}. Fix every finding without breaking the network. ${PLAN}`,
    flagWord: "audit_passed",
    tasks: [
      {
        title: "Look first",
        detail: "Run show running-config on R1, show interfaces trunk on both switches and show users on SW2.",
        check: c.all(c.ran("r1", /^show running-config$/), c.ran("sw1", /^show interfaces trunk$/), c.ran("sw2", /^show interfaces trunk$/)),
      },
      {
        title: "Finding 1: Telnet is allowed on R1",
        detail: "R1's VTY lines accept Telnet too. SSH only.",
        check: c.vtySshOnly("r1"),
      },
      {
        title: "Finding 2: readable passwords on SW1",
        detail: "SW1's console password is stored in clear text. Encrypt it.",
        check: c.secured("sw1"),
      },
      {
        title: "Finding 3: SW2's console never times out",
        detail: "Set SW2's console exec-timeout back to 5 minutes.",
        check: c.execTimeoutIs("sw2", "con", 5),
      },
      {
        title: "Finding 4: the help desk can do anything",
        detail: "helpdesk has privilege 15 on R1. Give it privilege 1 again (keep its secret).",
        check: c.all(c.userPrivilegeIs("r1", "helpdesk", 1), c.userPrivilegeIs("r1", "netadmin", 15)),
      },
      {
        title: "Finding 5: a trunk that negotiates",
        detail: "SW2's uplink still sends DTP. Make it a static trunk with DTP off again.",
        check: c.staticTrunk("sw2", "GigabitEthernet0/1"),
      },
      {
        title: "Finding 6: native VLAN mismatch",
        detail: "The SW1–SW2 trunk's two ends use different native VLANs. Both must use 998.",
        check: c.all(c.nativeVlan("sw1", "GigabitEthernet0/2", 998), c.nativeVlan("sw2", "GigabitEthernet0/1", 998)),
      },
      {
        title: "Prove it and save",
        detail: "From USER-2 ping 192.168.10.1 and 192.168.99.1, then save all three devices.",
        check: c.all(c.reaches("user2", "192.168.10.1"), c.reaches("user2", "192.168.99.1"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, derived("r1", "R1", "2911"), derived("sw1", "SW1", "2960"), derived("sw2", "SW2", "2960")],
    links: LINKS,
    start: "r1",
  },
];

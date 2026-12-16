import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, dhcpPc, isp, pc, type Draft } from "./kit";

const PLAN =
  "Plan. HQ's office LAN is VLAN 10 OFFICE 10.1.10.0/24 on HQ-CORE (Catalyst 3650), gateway 10.1.10.1, with HQ-PC on Gi1/0/1 (DHCP) and the log server LOGSRV 10.1.10.10 on Gi1/0/2. HQ-CORE Gi1/0/24 (10.0.1.2/30) links to the HQ router Gi0/1 (10.0.1.1/30). HQ Gi0/0 is 203.0.113.2/30 to the ISP (203.0.113.1). The primary WAN link is HQ Gi0/2 10.0.0.1/30 to BRANCH Gi0/0 10.0.0.2/30. A backup fibre runs from HQ-CORE Gi1/0/23 (10.0.9.1/30) to BRANCH Gi0/2 (10.0.9.2/30). The branch LAN is 10.2.10.0/24 on BRANCH Gi0/1 (.1) through BR-SW (2960, Gi0/1 to BRANCH, BR-PC1 on Fa0/1 and BR-PC2 on Fa0/2, both DHCP). No routing protocol: static routes only.";

const LINKS: LabSpec["links"] = [
  ["hq", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["hq", "GigabitEthernet0/1", "core", "GigabitEthernet1/0/24"],
  ["hq", "GigabitEthernet0/2", "branch", "GigabitEthernet0/0"],
  ["core", "GigabitEthernet1/0/23", "branch", "GigabitEthernet0/2"],
  ["branch", "GigabitEthernet0/1", "brsw", "GigabitEthernet0/1"],
  ["hqpc", "FastEthernet0", "core", "GigabitEthernet1/0/1"],
  ["logsrv", "FastEthernet0", "core", "GigabitEthernet1/0/2"],
  ["brpc1", "FastEthernet0", "brsw", "FastEthernet0/1"],
  ["brpc2", "FastEthernet0", "brsw", "FastEthernet0/2"],
];

const PCS = [dhcpPc("hqpc", "HQ-PC"), pc("logsrv", "LOGSRV", "10.1.10.10", "10.1.10.1"), dhcpPc("brpc1", "BR-PC1"), dhcpPc("brpc2", "BR-PC2")];
const ALL = ["hq", "core", "branch", "brsw"];

export const LOGISTICS: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-logistics-build",
    title: "Mega build: HQ and branch on static routes",
    difficulty: "Hard",
    minutes: 80,
    summary: "Two sites joined by a primary link and a backup fibre. Static and floating static routes, DHCP at both sites, PAT, NTP and syslog, and a failover test.",
    scenario: `Island Freight has a head office and a warehouse branch. The owner doesn't want a routing protocol, so everything is static: the branch normally uses the primary WAN link, and if it fails traffic must move to the backup fibre automatically. Every device is at factory defaults (the ISP is live). ${PLAN}`,
    flagWord: "island_freight_static",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name the devices HQ, HQ-CORE, BRANCH and BR-SW, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("hq", "HQ"), c.hostname("core", "HQ-CORE"), c.hostname("branch", "BRANCH"), c.hostname("brsw", "BR-SW"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "HQ office LAN",
        detail: "On HQ-CORE: VLAN 10 OFFICE, Gi1/0/1–2 as access ports in VLAN 10 with PortFast, IP routing, and SVI 10 at 10.1.10.1/24.",
        check: c.all(c.vlanNamed("core", 10, "OFFICE"), c.accessPort("core", "GigabitEthernet1/0/1", 10), c.accessPort("core", "GigabitEthernet1/0/2", 10), c.ipRouting("core"), c.ifaceIp("core", "Vlan10", "10.1.10.1", MASK24), c.ifaceUp("core", "Vlan10")),
      },
      {
        title: "Every link addressed",
        detail: "Address all the routed links from the plan: HQ Gi0/0, Gi0/1, Gi0/2; HQ-CORE Gi1/0/23 and Gi1/0/24 (routed ports); BRANCH Gi0/0, Gi0/1, Gi0/2. Everything must be up.",
        check: c.all(
          c.ifaceIp("hq", "GigabitEthernet0/2", "10.0.0.1", MASK30),
          c.ifaceIp("branch", "GigabitEthernet0/0", "10.0.0.2", MASK30),
          c.ifaceIp("branch", "GigabitEthernet0/2", "10.0.9.2", MASK30),
          c.ifaceIp("branch", "GigabitEthernet0/1", "10.2.10.1", MASK24),
          c.routedPort("core", "GigabitEthernet1/0/23"),
          c.ifaceIp("core", "GigabitEthernet1/0/24", "10.0.1.2", MASK30),
          c.reaches("hq", "10.0.0.2"),
          c.reaches("core", "10.0.9.2"),
          c.reaches("core", "10.0.1.1")
        ),
      },
      {
        title: "Primary routes",
        detail: "HQ: a default route to the ISP and routes to 10.1.10.0/24 (via HQ-CORE) and 10.2.10.0/24 (via BRANCH's primary link). HQ-CORE: a default route via HQ and a route to 10.2.10.0/24 via HQ. BRANCH: a default route via HQ's primary link.",
        check: c.all(
          c.staticRoute("hq", "0.0.0.0", "0.0.0.0", "203.0.113.1"),
          c.staticRoute("hq", "10.1.10.0", MASK24, "10.0.1.2"),
          c.staticRoute("hq", "10.2.10.0", MASK24, "10.0.0.2"),
          c.staticRoute("core", "0.0.0.0", "0.0.0.0", "10.0.1.1"),
          c.staticRoute("core", "10.2.10.0", MASK24, "10.0.1.1"),
          c.staticRoute("branch", "0.0.0.0", "0.0.0.0", "10.0.0.1"),
          c.reaches("branch", "10.1.10.1")
        ),
      },
      {
        title: "Floating backups",
        detail: "Add backup routes with administrative distance 10 over the fibre: BRANCH's default route via 10.0.9.1, HQ-CORE's route to 10.2.10.0/24 via 10.0.9.2, and HQ's route to 10.2.10.0/24 via HQ-CORE (10.0.1.2).",
        check: c.all(c.staticRoute("branch", "0.0.0.0", "0.0.0.0", "10.0.9.1", 10), c.staticRoute("core", "10.2.10.0", MASK24, "10.0.9.2", 10), c.staticRoute("hq", "10.2.10.0", MASK24, "10.0.1.2", 10)),
      },
      {
        title: "DHCP at both sites",
        detail: "HQ-CORE serves pool HQ (10.1.10.0/24, router .1, DNS 8.8.8.8, .1–.20 excluded); BRANCH serves pool BRANCH (10.2.10.0/24, router .1, DNS 8.8.8.8, .1–.20 excluded). Renew on HQ-PC, BR-PC1 and BR-PC2.",
        check: c.all(c.dhcpPool("core", "10.1.10.0", "10.1.10.1"), c.dhcpPool("branch", "10.2.10.0", "10.2.10.1"), c.dhcpLeased("hqpc", "10.1.10.0", MASK24), c.dhcpLeased("brpc1", "10.2.10.0", MASK24), c.dhcpLeased("brpc2", "10.2.10.0", MASK24)),
      },
      {
        title: "Internet through HQ",
        detail: "On HQ, PAT 10.0.0.0/8 (access list 1) to the Gi0/0 address, with Gi0/1 and Gi0/2 inside.",
        check: c.all(c.natOverload("hq"), c.natRole("hq", "GigabitEthernet0/1", "inside"), c.natRole("hq", "GigabitEthernet0/2", "inside"), c.reaches("hqpc", "8.8.8.8"), c.reaches("brpc1", "8.8.8.8")),
      },
      {
        title: "Test the failover",
        detail: "Shut BRANCH Gi0/0 and look at BRANCH's routing table: the default route must now point at 10.0.9.1, and BR-PC1 must still reach 8.8.8.8 and HQ-PC. Then bring Gi0/0 back up.",
        check: c.all(c.ran("branch", /^show ip route/), c.ifaceUp("branch", "GigabitEthernet0/0"), c.reaches("brpc1", "8.8.8.8")),
      },
      {
        title: "One clock, one log",
        detail: "Make HQ an NTP master (stratum 3); HQ-CORE and BRANCH sync to it (10.0.1.1 and 10.0.0.1). Send logs from HQ, HQ-CORE and BRANCH to LOGSRV at level warnings (4), with timestamps.",
        check: c.all(c.ntpMaster("hq", 3), c.ntpSynced("core"), c.ntpSynced("branch"), ...["hq", "core", "branch"].flatMap((id) => [c.loggingHost(id, "10.1.10.10"), c.loggingTrap(id, 4)])),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 and HQ-PC's address from BR-PC1, ping 8.8.8.8 from HQ-PC, then save HQ, HQ-CORE, BRANCH and BR-SW.",
        check: c.all(c.reaches("brpc1", "8.8.8.8"), c.reaches("hqpc", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("hq", "HQ", "2911"), blank("core", "HQ-CORE", "3650"), blank("branch", "BRANCH", "2911"), blank("brsw", "BR-SW", "2960"), isp()],
    links: LINKS,
    start: "hq",
  },

  /* ============ Fix ============ */
  {
    id: "mega-logistics-fix",
    title: "Mega fix: the branch that fell off",
    difficulty: "Hard",
    minutes: 60,
    summary: "The static-routed HQ and branch, broken in six places: NAT, a wrong next hop, a backup route that would never work, NTP, syslog and an access port in the wrong VLAN.",
    scenario: `Island Freight's two-site network from the build lab is configured, but after a router swap things are wrong. The enable secret on every device is ${SECRET}. The warehouse says: they can open HQ's systems but not the internet, BR-PC2 gets no address, and HQ staff can't reach anything at the branch. The auditors add that the branch router's clock is wrong, HQ-CORE's logs never arrive, and last month's failover test 'didn't look right'. ${PLAN}`,
    flagWord: "island_freight_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip route on HQ-CORE and BRANCH, show ip nat statistics on HQ, show ntp associations on BRANCH and show logging on HQ-CORE.",
        check: c.all(c.ran("core", /^show ip route/), c.ran("branch", /^show ip route/), c.ran("hq", /^show ip nat statistics$/), c.ran("branch", /^show ntp (associations|status)$/), c.ran("core", /^show logging$/)),
      },
      {
        title: "The branch has no internet",
        detail: "Branch PCs reach HQ but not 8.8.8.8. Fix the translation on HQ.",
        check: c.all(c.natRole("hq", "GigabitEthernet0/2", "inside"), c.reaches("brpc1", "8.8.8.8")),
      },
      {
        title: "BR-PC2 gets no address",
        detail: "BR-PC1 is fine, BR-PC2 isn't. Fix the switch port, then renew on BR-PC2.",
        check: c.all(c.not(c.accessPort("brsw", "FastEthernet0/2", 20)), c.dhcpLeased("brpc2", "10.2.10.0", MASK24)),
      },
      {
        title: "HQ can't reach the branch",
        detail: "HQ-PC can't ping the branch PCs. Fix HQ-CORE's primary route to 10.2.10.0/24.",
        check: c.all(c.staticRoute("core", "10.2.10.0", MASK24, "10.0.1.1"), c.reaches("hqpc", "10.2.10.1")),
      },
      {
        title: "A backup that would never work",
        detail: "BRANCH's floating default route points somewhere that doesn't exist. Fix it (AD 10 via the fibre), then test: shut Gi0/0, check BR-PC1 still reaches 8.8.8.8, and bring Gi0/0 back.",
        check: c.all(c.staticRoute("branch", "0.0.0.0", "0.0.0.0", "10.0.9.1", 10), c.ifaceUp("branch", "GigabitEthernet0/0")),
      },
      {
        title: "Clock and logs",
        detail: "BRANCH must sync to HQ (10.0.0.1) and HQ-CORE must log to LOGSRV (10.1.10.10).",
        check: c.all(c.ntpSynced("branch"), c.loggingHost("core", "10.1.10.10")),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from BR-PC1 and BR-PC2 and from HQ-PC, then save all four devices.",
        check: c.all(c.reaches("brpc1", "8.8.8.8"), c.reaches("brpc2", "8.8.8.8"), c.reaches("hqpc", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, derived("hq", "HQ", "2911"), derived("core", "HQ-CORE", "3650"), derived("branch", "BRANCH", "2911"), derived("brsw", "BR-SW", "2960"), isp()],
    links: LINKS,
    start: "branch",
  },
];

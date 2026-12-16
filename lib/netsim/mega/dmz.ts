import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, dhcpPc, isp, pc, type Draft } from "./kit";

const PLAN =
  "Plan. EDGE (2911) Gi0/0 is 203.0.113.2/30 to the ISP (203.0.113.1), which routes the public block 198.51.100.0/29 to EDGE. Staff LAN 192.168.1.0/24 on EDGE Gi0/1 (.1) through LAN-SW, with STAFF-PC on Fa0/1 (DHCP). DMZ 172.20.0.0/24 on EDGE Gi0/2 (.1) through DMZ-SW, with WEB 172.20.0.10 on Fa0/1 and MAIL 172.20.0.20 on Fa0/2. Public addresses: WEB is 198.51.100.2, MAIL is 198.51.100.3, and staff share 198.51.100.4 to 198.51.100.6. Both switches connect to EDGE on Gi0/1.";

const LINKS: LabSpec["links"] = [
  ["edge", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["edge", "GigabitEthernet0/1", "lansw", "GigabitEthernet0/1"],
  ["edge", "GigabitEthernet0/2", "dmzsw", "GigabitEthernet0/1"],
  ["staff", "FastEthernet0", "lansw", "FastEthernet0/1"],
  ["web", "FastEthernet0", "dmzsw", "FastEthernet0/1"],
  ["mail", "FastEthernet0", "dmzsw", "FastEthernet0/2"],
];

const ISP = isp(undefined, undefined, undefined, ["ip route 198.51.100.0 255.255.255.248 203.0.113.2"]);
const PCS = [dhcpPc("staff", "STAFF-PC"), pc("web", "WEB", "172.20.0.10", "172.20.0.1"), pc("mail", "MAIL", "172.20.0.20", "172.20.0.1")];
const ALL = ["edge", "lansw", "dmzsw"];

export const DMZ: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-dmz-build",
    title: "Mega build: a DMZ for the web and mail servers",
    difficulty: "Hard",
    minutes: 70,
    summary: "Static NAT for public servers, a NAT pool with overload for staff, and two ACLs that read addresses the right way round: public addresses outside, private ones inside.",
    scenario: `Caribbean Web Co. hosts its own website and mail server. The servers sit in a DMZ: the internet may reach the website (web and ping) and mail (SMTP only), staff may reach everything, and nothing in the DMZ may start a connection into the staff LAN. Every device is at factory defaults; the ISP is live. ${PLAN}`,
    flagWord: "caribbean_web_dmz",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name the devices EDGE, LAN-SW and DMZ-SW, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("edge", "EDGE"), c.hostname("lansw", "LAN-SW"), c.hostname("dmzsw", "DMZ-SW"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "Three networks",
        detail: "Address EDGE Gi0/0, Gi0/1 and Gi0/2 from the plan, bring them up, and give EDGE a default route to the ISP.",
        check: c.all(c.ifaceIp("edge", "GigabitEthernet0/0", "203.0.113.2", "255.255.255.252"), c.ifaceIp("edge", "GigabitEthernet0/1", "192.168.1.1", MASK24), c.ifaceIp("edge", "GigabitEthernet0/2", "172.20.0.1", MASK24), c.staticRoute("edge", "0.0.0.0", "0.0.0.0", "203.0.113.1"), c.reaches("web", "172.20.0.1")),
      },
      {
        title: "Staff addresses",
        detail: "EDGE serves pool STAFF for 192.168.1.0/24 (router .1, DNS 8.8.8.8, .1–.20 excluded). Renew on STAFF-PC.",
        check: c.all(c.dhcpPool("edge", "192.168.1.0", "192.168.1.1"), c.dhcpLeased("staff", "192.168.1.0", MASK24)),
      },
      {
        title: "Publish the servers",
        detail: "Static NAT: WEB 172.20.0.10 is 198.51.100.2 and MAIL 172.20.0.20 is 198.51.100.3. Mark Gi0/0 outside and Gi0/1, Gi0/2 inside.",
        check: c.all(c.natStatic("edge", "172.20.0.10", "198.51.100.2"), c.natStatic("edge", "172.20.0.20", "198.51.100.3"), c.natRole("edge", "GigabitEthernet0/0", "outside"), c.natRole("edge", "GigabitEthernet0/2", "inside"), c.reaches("isp", "198.51.100.2")),
      },
      {
        title: "Staff share a pool",
        detail: "NAT pool STAFF-POOL 198.51.100.4–198.51.100.6 (netmask 255.255.255.248) with overload, for access list 1 matching 192.168.1.0/24.",
        check: c.all(c.natPoolIs("edge", "STAFF-POOL", "198.51.100.4", "198.51.100.6"), c.natPoolRule("edge", "STAFF-POOL", true), c.reaches("staff", "8.8.8.8")),
      },
      {
        title: "Guard the front door",
        detail: "Extended ACL OUTSIDE-IN, inbound on Gi0/0. Remember the router checks it before NAT, so it sees public addresses. Allow www and 443 and ping (echo) to the web server, smtp to the mail server, and echo-replies to the whole public block (so staff pings get their answers). Deny everything else.",
        check: c.all(c.aclApplied("edge", "GigabitEthernet0/0", "in", "OUTSIDE-IN"), c.reaches("isp", "198.51.100.2"), c.blocked("isp", "198.51.100.3"), c.reaches("staff", "8.8.8.8")),
      },
      {
        title: "Keep the DMZ out of the LAN",
        detail: "Extended ACL DMZ-IN, inbound on Gi0/2: DMZ hosts may answer staff (echo-reply) but not start anything toward 192.168.1.0/24. Everything else is allowed.",
        check: c.all(c.aclApplied("edge", "GigabitEthernet0/2", "in", "DMZ-IN"), c.blocked("web", "192.168.1.1"), c.reaches("staff", "172.20.0.10"), c.reaches("web", "8.8.8.8")),
      },
      {
        title: "Switch hygiene",
        detail: "On both switches, make the PC and server ports access ports with PortFast and BPDU Guard, and shut every unused FastEthernet port (Fa0/2–24 on LAN-SW, Fa0/3–24 on DMZ-SW).",
        check: c.all(c.edgeGuarded("lansw", "FastEthernet0/1"), c.edgeGuarded("dmzsw", "FastEthernet0/1"), c.edgeGuarded("dmzsw", "FastEthernet0/2"), c.not(c.ifaceEnabled("lansw", "FastEthernet0/24")), c.not(c.ifaceEnabled("dmzsw", "FastEthernet0/3"))),
      },
      {
        title: "Prove it and save",
        detail: "From STAFF-PC ping 8.8.8.8 and WEB. From the ISP, ping 198.51.100.2. Then save EDGE and both switches.",
        check: c.all(c.reaches("staff", "8.8.8.8"), c.reaches("staff", "172.20.0.10"), c.reaches("isp", "198.51.100.2"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("edge", "EDGE", "2911"), blank("lansw", "LAN-SW", "2960"), blank("dmzsw", "DMZ-SW", "2960"), ISP],
    links: LINKS,
    start: "edge",
  },

  /* ============ Fix ============ */
  {
    id: "mega-dmz-fix",
    title: "Mega fix: the website is down",
    difficulty: "Hard",
    minutes: 50,
    summary: "The DMZ network with five faults in NAT and ACLs: the classic mistakes of inside versus outside, public versus private, and the order of ACL lines.",
    scenario: `Caribbean Web Co.'s DMZ from the build lab has stopped working after a 'security review'. The enable secret on every device is ${SECRET}. Customers say the website doesn't answer, the monitoring company says the mail server answers pings (it never should), staff have no internet, and staff can't reach the web server internally either. ${PLAN}`,
    flagWord: "caribbean_web_back",
    tasks: [
      {
        title: "Look first",
        detail: "On EDGE: show ip nat translations, show ip nat statistics, show access-lists and show ip interface gi0/0.",
        check: c.all(c.ran("edge", /^show ip nat translations$/), c.ran("edge", /^show ip nat statistics$/), c.ran("edge", /^show (ip )?access-lists/), c.ran("edge", /^show ip interface (gi|g|gigabitethernet)/i)),
      },
      {
        title: "The website doesn't answer",
        detail: "From the internet, 198.51.100.2 must reach WEB and 198.51.100.3 must be MAIL. Fix the static translations.",
        check: c.all(c.natStatic("edge", "172.20.0.10", "198.51.100.2"), c.natStatic("edge", "172.20.0.20", "198.51.100.3")),
      },
      {
        title: "The firewall faces the wrong way",
        detail: "OUTSIDE-IN is correct, but it isn't filtering what comes in from the internet. Fix how it's applied, so the ISP reaches WEB but not MAIL.",
        check: c.all(c.aclApplied("edge", "GigabitEthernet0/0", "in", "OUTSIDE-IN"), c.not(c.aclApplied("edge", "GigabitEthernet0/0", "out")), c.reaches("isp", "198.51.100.2"), c.blocked("isp", "198.51.100.3")),
      },
      {
        title: "Staff have no internet",
        detail: "Two things stop staff: what NAT is told to translate, and what OUTSIDE-IN lets back in. Fix both.",
        check: c.all(c.aclPermitsNet("edge", "1", "192.168.1.0", "0.0.0.255"), c.reaches("staff", "8.8.8.8")),
      },
      {
        title: "Staff can't reach the web server",
        detail: "DMZ-IN blocks WEB's answers to staff. Fix the order of its lines so answers pass and new connections into the LAN still don't.",
        check: c.all(c.reaches("staff", "172.20.0.10"), c.blocked("web", "192.168.1.1"), c.aclApplied("edge", "GigabitEthernet0/2", "in", "DMZ-IN")),
      },
      {
        title: "Prove it and save",
        detail: "From STAFF-PC ping 8.8.8.8 and WEB; from the ISP ping 198.51.100.2; save EDGE.",
        check: c.all(c.reaches("staff", "8.8.8.8"), c.reaches("staff", "172.20.0.10"), c.reaches("isp", "198.51.100.2"), c.saved("edge")),
      },
    ],
    devices: [...PCS, derived("edge", "EDGE", "2911"), derived("lansw", "LAN-SW", "2960"), derived("dmzsw", "DMZ-SW", "2960"), ISP],
    links: LINKS,
    start: "edge",
  },
];

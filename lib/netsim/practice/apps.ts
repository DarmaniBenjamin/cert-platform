import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, dev, ifc, on, server, type Practice } from "./kit";

/*
 * Applications through ACLs: DNS by name, HTTP and passive FTP. R1 is the DNS server and
 * routes three departments to the server LAN.
 *
 *   MEDIA   10.5.10.0/24 ── R1 Gi0/1
 *   FINANCE 10.5.20.0/24 ┐
 *   SALES   10.5.30.0/24 ┴ SW2 trunk ── R1 Gi0/2 (.20, .30)
 *   SERVERS 10.5.50.0/24 ── R1 Gi0/0: WWW .10 (HTTP), FILES .21 (FTP)
 */

const R1 = [
  ...ifc("gigabitethernet0/0", "10.5.50.1", MASK24),
  ...ifc("gigabitethernet0/1", "10.5.10.1", MASK24),
  "interface gigabitethernet0/2",
  "no shutdown",
  "interface gigabitethernet0/2.20",
  "encapsulation dot1q 20",
  "ip address 10.5.20.1 255.255.255.0",
  "interface gigabitethernet0/2.30",
  "encapsulation dot1q 30",
  "ip address 10.5.30.1 255.255.255.0",
  "exit",
];
const SW2 = ["vlan 20", "name FINANCE", "vlan 30", "name SALES", "exit", "interface gigabitethernet0/1", "switchport mode trunk", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 20", "interface fastethernet0/2", "switchport mode access", "switchport access vlan 30", "exit"];

const DNS = ["ip domain-name northwind.lab", "ip host www 10.5.50.10", "ip host files 10.5.50.21", "ip dns server"];
const MEDIA_IN = [
  "ip access-list extended MEDIA-IN",
  "10 permit udp 10.5.10.0 0.0.0.255 any eq domain",
  "20 permit tcp 10.5.10.0 0.0.0.255 host 10.5.50.10 eq www",
  "30 permit tcp 10.5.10.0 0.0.0.255 host 10.5.50.21 eq ftp",
  "40 permit tcp 10.5.10.0 0.0.0.255 host 10.5.50.21 gt 1023",
  "50 permit icmp 10.5.10.0 0.0.0.255 any",
  "exit",
];
const deptAcl = (name: string, net: string) => [
  `ip access-list extended ${name}`,
  `10 permit udp ${net} 0.0.0.255 any eq domain`,
  `20 permit tcp ${net} 0.0.0.255 host 10.5.50.10 eq www`,
  `30 permit icmp ${net} 0.0.0.255 any`,
  "exit",
];
const APPLY = ["interface gigabitethernet0/1", "ip access-group MEDIA-IN in", "interface gigabitethernet0/2.20", "ip access-group FINANCE-IN in", "interface gigabitethernet0/2.30", "ip access-group SALES-IN in", "exit"];

const PLAN =
  "Network. R1 Gi0/1 is MEDIA 10.5.10.0/24 (MEDIA-1 .10). R1 Gi0/2 is a router-on-a-stick trunk to SW2: Gi0/2.20 FINANCE 10.5.20.0/24 (FIN-1 .10) and Gi0/2.30 SALES 10.5.30.0/24 (SALES-1 .10). R1 Gi0/0 is SERVERS 10.5.50.0/24: WWW .10 is a web server (HTTP, TCP 80) and FILES .21 is an FTP server. Every PC uses its gateway (R1) as its DNS server. Test with ping www, nslookup www.northwind.lab, curl http://www and ftp files (passive FTP: the control connection on TCP 21, then a data connection to a high port the server picks).";

const devices = (r1: string[] = []): LabDeviceSpec[] => [
  { id: "media1", label: "MEDIA-1", model: "pc", ip: "10.5.10.10", mask: MASK24, gateway: "10.5.10.1", dns: "10.5.10.1" },
  { id: "fin1", label: "FIN-1", model: "pc", ip: "10.5.20.10", mask: MASK24, gateway: "10.5.20.1", dns: "10.5.20.1" },
  { id: "sales1", label: "SALES-1", model: "pc", ip: "10.5.30.10", mask: MASK24, gateway: "10.5.30.1", dns: "10.5.30.1" },
  server("www", "WWW", "10.5.50.10", "10.5.50.1", [80]),
  server("files", "FILES", "10.5.50.21", "10.5.50.1", [21]),
  dev("r1", "R1", "2911", [...R1, ...r1]),
  dev("sw1", "SW1", "2960"),
  dev("sw2", "SW2", "2960", SW2),
];
const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/0", "sw1", "GigabitEthernet0/1"],
  ["r1", "GigabitEthernet0/1", "media1", "FastEthernet0"],
  ["r1", "GigabitEthernet0/2", "sw2", "GigabitEthernet0/1"],
  ["fin1", "FastEthernet0", "sw2", "FastEthernet0/1"],
  ["sales1", "FastEthernet0", "sw2", "FastEthernet0/2"],
  ["www", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["files", "FastEthernet0", "sw1", "FastEthernet0/2"],
];

const base = { student: ["r1"], links, start: "r1" };

export const APPS_PRACTICE: Practice[] = [
  {
    ...base,
    id: "p-apps-dns-ftp",
    topic: "Security",
    devices: devices(),
    build: {
      title: "ACL practice: DNS, the web and passive FTP",
      difficulty: "Hard",
      minutes: 35,
      summary: "Make R1 a DNS server, then write per-department ACLs that allow name lookups, the web server and, for one team only, passive FTP.",
      scenario: `Every department must reach the web server by name (www or www.northwind.lab) and ping, and nothing else on the server LAN, except the MEDIA team, which also uploads to the FTP server FILES. R1 answers DNS for the company. ${PLAN}`,
      flagWord: "dns_web_ftp",
      tasks: [
        {
          title: "R1 answers DNS",
          detail: "ip domain-name northwind.lab, ip host www 10.5.50.10, ip host files 10.5.50.21, and ip dns server. Then nslookup www.northwind.lab from MEDIA-1.",
          check: c.all(c.hostEntry("r1", "www", "10.5.50.10"), c.hostEntry("r1", "files", "10.5.50.21"), c.resolves("media1", "www.northwind.lab", "10.5.50.10")),
          do: [...on("r1", ...DNS), ...on("media1", "nslookup www.northwind.lab")],
        },
        {
          title: "MEDIA's ACL",
          detail: "Extended ACL MEDIA-IN: permit udp 10.5.10.0 0.0.0.255 any eq domain (DNS to R1); permit tcp to host 10.5.50.10 eq www; permit tcp to host 10.5.50.21 eq ftp (the control connection) and gt 1023 (passive data connections); permit icmp from 10.5.10.0/24 to any. Apply it inbound on Gi0/1.",
          check: c.all(c.aclEntryCount("r1", "MEDIA-IN", 5), c.aclApplied("r1", "GigabitEthernet0/1", "in", "MEDIA-IN"), c.ftpWorks("media1", "10.5.50.21")),
          do: [...on("r1", ...MEDIA_IN, "interface g0/1", "ip access-group MEDIA-IN in"), ...on("media1", "ftp files")],
        },
        {
          title: "FINANCE and SALES",
          detail: "FINANCE-IN and SALES-IN: DNS, the web server and ICMP from their own subnet, nothing else. Apply them inbound on Gi0/2.20 and Gi0/2.30.",
          check: c.all(c.aclApplied("r1", "GigabitEthernet0/2.20", "in", "FINANCE-IN"), c.aclApplied("r1", "GigabitEthernet0/2.30", "in", "SALES-IN"), c.ftpBlocked("fin1", "10.5.50.21"), c.portReaches("fin1", "10.5.50.10", 80)),
          do: [...on("r1", ...deptAcl("FINANCE-IN", "10.5.20.0"), ...deptAcl("SALES-IN", "10.5.30.0"), ...APPLY.slice(2)), ...on("fin1", "curl http://www", "ftp files")],
        },
        {
          title: "Verify",
          detail: "From each PC: ping www and curl http://www.northwind.lab (work). ftp files works from MEDIA-1 only.",
          check: c.all(
            c.resolves("fin1", "www", "10.5.50.10"),
            c.resolves("sales1", "www", "10.5.50.10"),
            c.portReaches("sales1", "10.5.50.10", 80),
            c.ftpWorks("media1", "10.5.50.21"),
            c.ftpBlocked("sales1", "10.5.50.21")
          ),
          do: [...on("fin1", "ping www"), ...on("sales1", "ping www", "curl http://www.northwind.lab", "ftp files"), ...on("media1", "ftp files")],
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: names, web and FTP all broken",
      difficulty: "Hard",
      minutes: 35,
      summary: "Repair DNS, HTTP and passive FTP access by editing existing ACL entries in place: no new entries, no renumbering.",
      scenario: `Each department should reach the web server by IP, host name (www) and FQDN (www.northwind.lab), and only MEDIA may use passive FTP on FILES. FINANCE can't resolve names, SALES can't reach anything by name or by address, the web server seems to have moved, and MEDIA's FTP logins work but listings hang. Rules: fix only what's broken, don't add entries to the ACLs (you may replace an entry with the same sequence number) and don't rename or renumber them. ${PLAN}`,
      flagWord: "dns_web_ftp_fixed",
      faults: [
        { device: "r1", find: "10 permit udp 10.5.20.0 0.0.0.255 any eq domain", with: ["10 permit tcp 10.5.20.0 0.0.0.255 any eq domain"] },
        { device: "r1", find: "ip access-group SALES-IN in", with: ["ip access-group SALES-IN out"] },
        { device: "r1", find: "40 permit tcp 10.5.10.0 0.0.0.255 host 10.5.50.21 gt 1023", with: ["40 permit tcp 10.5.10.0 0.0.0.255 host 10.5.50.21 eq 20"] },
        { device: "r1", find: "ip host www 10.5.50.10", with: ["ip host www 10.5.50.100"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show access-lists and show running-config | include ip host|access-group on R1. From FIN-1 try nslookup www, from MEDIA-1 try ftp files.",
          check: c.all(c.ran("r1", /^show (ip )?access-lists/), c.ran("fin1", /^nslookup/), c.ran("media1", /^ftp/)),
          do: [...on("r1", "show access-lists", "show running-config | include ip host|access-group"), ...on("fin1", "nslookup www"), ...on("media1", "ftp files")],
        },
        {
          title: "The web server moved",
          detail: "Names resolve to an address nobody owns. Fix R1's host table.",
          check: c.all(c.hostEntry("r1", "www", "10.5.50.10"), c.resolves("media1", "www", "10.5.50.10")),
          do: [...on("r1", "no ip host www 10.5.50.100", "ip host www 10.5.50.10"), ...on("media1", "nslookup www")],
        },
        {
          title: "FINANCE can't resolve names",
          detail: "Entry 10 of FINANCE-IN allows DNS over the wrong protocol. Replace it, keeping sequence number 10.",
          check: c.all(c.aclSeqIs("r1", "FINANCE-IN", 10, "permit udp 10.5.20.0 0.0.0.255 any eq domain"), c.aclEntryCount("r1", "FINANCE-IN", 3), c.resolves("fin1", "www.northwind.lab", "10.5.50.10")),
          do: [...on("r1", "ip access-list extended FINANCE-IN", "no 10", "10 permit udp 10.5.20.0 0.0.0.255 any eq domain"), ...on("fin1", "nslookup www.northwind.lab")],
        },
        {
          title: "SALES can't reach anything",
          detail: "SALES-IN checks the wrong direction on Gi0/2.30.",
          check: c.all(c.aclApplied("r1", "GigabitEthernet0/2.30", "in", "SALES-IN"), c.not(c.aclApplied("r1", "GigabitEthernet0/2.30", "out")), c.portReaches("sales1", "10.5.50.10", 80)),
          do: [...on("r1", "interface g0/2.30", "no ip access-group SALES-IN out", "ip access-group SALES-IN in"), ...on("sales1", "curl http://www")],
        },
        {
          title: "FTP listings hang",
          detail: "Entry 40 of MEDIA-IN allows active-mode data (TCP 20 from the server), but passive mode opens the data connection from the client to a high port on the server. Replace it, keeping sequence number 40.",
          check: c.all(c.aclSeqIs("r1", "MEDIA-IN", 40, "permit tcp 10.5.10.0 0.0.0.255 host 10.5.50.21 gt 1023"), c.aclEntryCount("r1", "MEDIA-IN", 5), c.ftpWorks("media1", "10.5.50.21")),
          do: [...on("r1", "ip access-list extended MEDIA-IN", "no 40", "40 permit tcp 10.5.10.0 0.0.0.255 host 10.5.50.21 gt 1023"), ...on("media1", "ftp files")],
        },
        {
          title: "Verify",
          detail: "Every PC can ping www by name and FQDN and browse it; only MEDIA-1 can use ftp files.",
          check: c.all(c.resolves("fin1", "www", "10.5.50.10"), c.resolves("sales1", "www.northwind.lab", "10.5.50.10"), c.portReaches("fin1", "10.5.50.10", 80), c.ftpWorks("media1", "10.5.50.21"), c.ftpBlocked("fin1", "10.5.50.21")),
          do: [...on("fin1", "ping www", "curl http://www.northwind.lab", "ftp files"), ...on("sales1", "ping www.northwind.lab"), ...on("media1", "ftp files")],
        },
      ],
    },
  },
];

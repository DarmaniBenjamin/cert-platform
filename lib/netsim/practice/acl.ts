import * as c from "../checks";
import { MASK24, MASK30, dev, ifc, on, pc, server, type Practice } from "./kit";

/*
 * ACL practice. Every lab uses the same small company network:
 *
 *   SALES 192.168.10.0/24 (SW1) ─ R1 ─ 10.0.12.0/30 ─ R2 ─ SERVERS 192.168.50.0/24 (SW3)
 *   HR    192.168.20.0/24 (SW2) ─┘
 *
 * Routing and SSH already work; each lab is only about the access lists.
 */

const SSH = ["ip domain-name lab.local", "username admin privilege 15 secret Admin-Pass-1", "crypto key generate rsa modulus 2048", "ip ssh version 2", "line vty 0 15", "login local", "transport input ssh", "exit"];

const R1 = [
  ...ifc("gigabitethernet0/0", "10.0.12.1", MASK30),
  ...ifc("gigabitethernet0/1", "192.168.10.1", MASK24),
  ...ifc("gigabitethernet0/2", "192.168.20.1", MASK24),
  "exit",
  "ip route 192.168.50.0 255.255.255.0 10.0.12.2",
  ...SSH,
];
const R2 = [
  ...ifc("gigabitethernet0/0", "10.0.12.2", MASK30),
  ...ifc("gigabitethernet0/1", "192.168.50.1", MASK24),
  "exit",
  "ip route 192.168.10.0 255.255.255.0 10.0.12.1",
  "ip route 192.168.20.0 255.255.255.0 10.0.12.1",
  ...SSH,
];

const PLAN =
  "Network. R1 Gi0/1 is SALES 192.168.10.0/24 (SALES-1 .10, SALES-2 .200), R1 Gi0/2 is HR 192.168.20.0/24 (HR-1 .10, the IT administrator's PC). R1 Gi0/0 and R2 Gi0/0 share 10.0.12.0/30 (.1 and .2). R2 Gi0/1 is SERVERS 192.168.50.0/24: WEB .10 (HTTP 80 and HTTPS 443), DNS .53 (UDP 53) and FILES .20 (SMB, TCP 445). Routing already works. Test web access with curl http://192.168.50.10, any TCP port with telnet 192.168.50.20 445 and DNS with nslookup www.lab.local 192.168.50.53.";

const devices = (r1: string[] = [], r2: string[] = []) => [
  pc("sales1", "SALES-1", "192.168.10.10", "192.168.10.1"),
  pc("sales2", "SALES-2", "192.168.10.200", "192.168.10.1"),
  server("hr1", "HR-1", "192.168.20.10", "192.168.20.1", [3389]),
  server("web", "WEB", "192.168.50.10", "192.168.50.1", [80, 443]),
  server("dns", "DNS", "192.168.50.53", "192.168.50.1", [53]),
  server("files", "FILES", "192.168.50.20", "192.168.50.1", [445]),
  dev("r1", "R1", "2911", [...R1, ...r1]),
  dev("r2", "R2", "2911", [...R2, ...r2]),
  dev("sw1", "SW1", "2960"),
  dev("sw2", "SW2", "2960"),
  dev("sw3", "SW3", "2960"),
];

const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/0", "r2", "GigabitEthernet0/0"],
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["r1", "GigabitEthernet0/2", "sw2", "GigabitEthernet0/1"],
  ["r2", "GigabitEthernet0/1", "sw3", "GigabitEthernet0/1"],
  ["sales1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["sales2", "FastEthernet0", "sw1", "FastEthernet0/2"],
  ["hr1", "FastEthernet0", "sw2", "FastEthernet0/1"],
  ["web", "FastEthernet0", "sw3", "FastEthernet0/1"],
  ["dns", "FastEthernet0", "sw3", "FastEthernet0/2"],
  ["files", "FastEthernet0", "sw3", "FastEthernet0/3"],
];

const base = { student: ["r1", "r2"], links, start: "r2" };

export const ACL_PRACTICE: Practice[] = [
  /* ---------- 1. Standard ACL: one host ---------- */
  {
    ...base,
    id: "p-acl-std-host",
    topic: "Security",
    devices: devices(),
    build: {
      title: "ACL practice: keep one PC off the servers",
      difficulty: "Easy",
      minutes: 15,
      summary: "Your first standard ACL: deny one host, permit everyone else, and place it as close to the destination as possible.",
      scenario: `SALES-2 is a shared kiosk PC and must never reach the server LAN. Everyone else keeps full access. ${PLAN}`,
      flagWord: "std_acl_host",
      tasks: [
        {
          title: "See it working first",
          detail: "From SALES-2, ping WEB (192.168.50.10) so you know the path works before you filter it.",
          check: c.ran("sales2", /^ping 192\.168\.50\.10/),
          do: on("sales2", "ping 192.168.50.10"),
        },
        {
          title: "Write the ACL",
          detail: "On R2, create standard ACL 10: deny host 192.168.10.200, then permit any (without it, the implicit deny at the end would block everyone).",
          check: c.all(c.aclHasLine("r2", "10", "deny 192.168.10.200"), c.aclHasLine("r2", "10", "permit any"), c.aclKindIs("r2", "10", "standard")),
          do: on("r2", "access-list 10 deny host 192.168.10.200", "access-list 10 permit any"),
        },
        {
          title: "Apply it near the destination",
          detail: "A standard ACL only checks the source, so put it as close to the destination as you can: outbound on R2 Gi0/1, toward the servers.",
          check: c.all(c.aclApplied("r2", "GigabitEthernet0/1", "out", "10"), c.blocked("sales2", "192.168.50.10")),
          do: on("r2", "interface g0/1", "ip access-group 10 out"),
        },
        {
          title: "Verify",
          detail: "From SALES-1 and HR-1 ping WEB (both work), from SALES-2 ping it (fails), then look at the match counters with show access-lists on R2.",
          check: c.all(c.reaches("sales1", "192.168.50.10"), c.reaches("hr1", "192.168.50.10"), c.blocked("sales2", "192.168.50.10"), c.ran("r2", /^show (ip )?access-lists/)),
          do: [...on("sales1", "ping 192.168.50.10"), ...on("hr1", "ping 192.168.50.10"), ...on("sales2", "ping 192.168.50.10"), ...on("r2", "show access-lists")],
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: the kiosk still gets in",
      difficulty: "Easy",
      minutes: 15,
      summary: "A standard ACL with three mistakes: the wrong host, a missing permit any and the wrong direction.",
      scenario: `ACL 10 on R2 was meant to keep the kiosk SALES-2 (192.168.10.200) off the server LAN. Instead the kiosk still gets in and HR-1 lost the servers. ${PLAN}`,
      flagWord: "std_acl_fixed",
      faults: [
        { device: "r2", find: "access-list 10 deny host 192.168.10.200", with: ["access-list 10 deny host 192.168.10.20"] },
        { device: "r2", find: "access-list 10 permit any", with: [] },
        { device: "r2", find: "ip access-group 10 out", with: ["ip access-group 10 in"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "On R2 run show access-lists and show ip interface g0/1 to see the ACL and where it is applied.",
          check: c.all(c.ran("r2", /^show (ip )?access-lists/), c.ran("r2", /^show ip interface (gigabitethernet0\/1|g0\/1)/i)),
          do: on("r2", "show access-lists", "show ip interface g0/1"),
        },
        {
          title: "Wrong direction",
          detail: "Inbound on Gi0/1 the ACL checks packets coming from the servers, whose source is never a SALES PC. Apply it outbound instead.",
          check: c.all(c.aclApplied("r2", "GigabitEthernet0/1", "out", "10"), c.not(c.aclApplied("r2", "GigabitEthernet0/1", "in"))),
          do: on("r2", "interface g0/1", "no ip access-group 10 in", "ip access-group 10 out"),
        },
        {
          title: "Wrong host",
          detail: "The deny names the wrong address. Edit ACL 10 so it denies 192.168.10.200 (tip: ip access-list standard 10 lets you delete one line by sequence number).",
          check: c.all(c.aclHasLine("r2", "10", "deny 192.168.10.200"), c.not(c.aclHasLine("r2", "10", "deny 192.168.10.20"))),
          do: on("r2", "ip access-list standard 10", "no 10", "10 deny host 192.168.10.200"),
        },
        {
          title: "Everyone else is blocked",
          detail: "Every ACL ends with an invisible deny any. Add the line that lets everyone else through.",
          check: c.aclHasLine("r2", "10", "permit any"),
          do: on("r2", "ip access-list standard 10", "permit any"),
        },
        {
          title: "Verify",
          detail: "From SALES-1 and HR-1 ping WEB (works) and from SALES-2 (fails).",
          check: c.all(c.reaches("sales1", "192.168.50.10"), c.reaches("hr1", "192.168.50.10"), c.blocked("sales2", "192.168.50.10")),
          do: [...on("sales1", "ping 192.168.50.10"), ...on("hr1", "ping 192.168.50.10"), ...on("sales2", "ping 192.168.50.10")],
        },
      ],
    },
  },

  /* ---------- 2. Named standard ACL with wildcards ---------- */
  {
    ...base,
    id: "p-acl-wildcard",
    topic: "Security",
    devices: devices(),
    build: {
      title: "ACL practice: half a subnet",
      difficulty: "Medium",
      minutes: 20,
      summary: "A named standard ACL whose wildcard matches only the lower half of a /24, plus a whole second subnet.",
      scenario: `Only the sales managers (192.168.10.0 to .127, the lower half of SALES) and all of HR may use the servers. The rest of SALES (192.168.10.128 to .255) may not. SALES-1 (.10) is a manager; SALES-2 (.200) is not. ${PLAN}`,
      flagWord: "wildcard_half",
      tasks: [
        {
          title: "Work out the wildcard",
          detail: "192.168.10.0 to .127 is a /25, mask 255.255.255.128. The wildcard is its inverse: 0.0.0.127. On R2 create named standard ACL SERVER-USERS with permit 192.168.10.0 0.0.0.127.",
          check: c.all(c.aclKindIs("r2", "SERVER-USERS", "standard"), c.aclHasLine("r2", "SERVER-USERS", "permit 192.168.10.0 0.0.0.127")),
          do: on("r2", "ip access-list standard SERVER-USERS", "permit 192.168.10.0 0.0.0.127"),
        },
        {
          title: "Add HR",
          detail: "Add a line permitting all of 192.168.20.0/24. Leave the rest to the implicit deny.",
          check: c.aclHasLine("r2", "SERVER-USERS", "permit 192.168.20.0 0.0.0.255"),
          do: on("r2", "ip access-list standard SERVER-USERS", "permit 192.168.20.0 0.0.0.255"),
        },
        {
          title: "Apply it",
          detail: "Outbound on R2 Gi0/1, next to the servers.",
          check: c.aclApplied("r2", "GigabitEthernet0/1", "out", "SERVER-USERS"),
          do: on("r2", "interface g0/1", "ip access-group SERVER-USERS out"),
        },
        {
          title: "Verify",
          detail: "From SALES-1 and HR-1 ping FILES (192.168.50.20): both work. From SALES-2 it fails, but SALES-2 can still ping HR-1, because the ACL only guards the server LAN.",
          check: c.all(c.reaches("sales1", "192.168.50.20"), c.reaches("hr1", "192.168.50.20"), c.blocked("sales2", "192.168.50.20"), c.reaches("sales2", "192.168.20.10")),
          do: [...on("sales1", "ping 192.168.50.20"), ...on("hr1", "ping 192.168.50.20"), ...on("sales2", "ping 192.168.50.20", "ping 192.168.20.10")],
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: the wildcard that wasn't",
      difficulty: "Medium",
      minutes: 20,
      summary: "A named standard ACL on the wrong router with a wrong wildcard and a typo, so the wrong people are blocked.",
      scenario: `SERVER-USERS should let the sales managers (192.168.10.0 to .127) and HR reach the servers and nobody else. Today SALES-2 (.200) can't reach HR-1 or anything else, yet complaints also say HR lost the servers. ${PLAN}`,
      flagWord: "wildcard_fixed",
      faults: [
        { device: "r2", find: "ip access-group SERVER-USERS out", with: [] },
        { device: "r1", add: ["ip access-list standard SERVER-USERS", "permit 192.168.10.0 0.0.0.127", "permit 192.168.20.0 0.0.0.255", "interface gigabitethernet0/1", "ip access-group SERVER-USERS in"] },
        { device: "r2", find: "permit 192.168.10.0 0.0.0.127", with: ["permit 192.168.10.0 0.0.0.255"] },
        { device: "r2", find: "permit 192.168.20.0 0.0.0.255", with: ["permit 192.168.21.0 0.0.0.255"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show access-lists and show ip interface on both routers to find where SERVER-USERS is applied.",
          check: c.all(c.ran("r1", /^show (ip )?access-lists/), c.ran("r2", /^show (ip )?access-lists/)),
          do: [...on("r1", "show access-lists", "show ip interface g0/1"), ...on("r2", "show access-lists", "show ip interface g0/1")],
        },
        {
          title: "Wrong place",
          detail: "Inbound on R1 Gi0/1, a standard ACL blocks SALES-2 from everything, not just the servers. Remove it from R1 (interface and ACL) and apply R2's copy outbound on R2 Gi0/1.",
          check: c.all(c.not(c.aclApplied("r1", "GigabitEthernet0/1", "in")), c.aclApplied("r2", "GigabitEthernet0/1", "out", "SERVER-USERS"), c.reaches("sales2", "192.168.20.10")),
          do: on("r1", "interface g0/1", "no ip access-group SERVER-USERS in", "exit", "no ip access-list standard SERVER-USERS", "exit").concat(on("r2", "interface g0/1", "ip access-group SERVER-USERS out")),
        },
        {
          title: "Too wide",
          detail: "R2's first line matches all of SALES. Make it match only .0 to .127.",
          check: c.all(c.aclHasLine("r2", "SERVER-USERS", "permit 192.168.10.0 0.0.0.127"), c.blocked("sales2", "192.168.50.20")),
          do: on("r2", "ip access-list standard SERVER-USERS", "no permit 192.168.10.0 0.0.0.255", "permit 192.168.10.0 0.0.0.127"),
        },
        {
          title: "HR left out",
          detail: "The HR line has a typo. Fix it.",
          check: c.all(c.aclHasLine("r2", "SERVER-USERS", "permit 192.168.20.0 0.0.0.255"), c.not(c.aclHasLine("r2", "SERVER-USERS", "permit 192.168.21.0 0.0.0.255"))),
          do: on("r2", "ip access-list standard SERVER-USERS", "no permit 192.168.21.0 0.0.0.255", "permit 192.168.20.0 0.0.0.255"),
        },
        {
          title: "Verify",
          detail: "From SALES-1 and HR-1 ping FILES (works), from SALES-2 ping FILES (fails) and HR-1 (works).",
          check: c.all(c.reaches("sales1", "192.168.50.20"), c.reaches("hr1", "192.168.50.20"), c.blocked("sales2", "192.168.50.20"), c.reaches("sales2", "192.168.20.10")),
          do: [...on("sales1", "ping 192.168.50.20"), ...on("hr1", "ping 192.168.50.20"), ...on("sales2", "ping 192.168.50.20", "ping 192.168.20.10")],
        },
      ],
    },
  },

  /* ---------- 3. Extended ACL: web and DNS only ---------- */
  {
    ...base,
    id: "p-acl-ext-web",
    topic: "Security",
    devices: devices(),
    start: "r1",
    build: {
      title: "ACL practice: web and DNS only",
      difficulty: "Medium",
      minutes: 25,
      summary: "An extended ACL near the source that allows HTTP, HTTPS and DNS to the servers, blocks everything else to them, and leaves the rest of the network alone.",
      scenario: `Sales staff may use the web server (HTTP and HTTPS) and the DNS server, but nothing else on the server LAN: no file shares, not even ping. Everything outside the server LAN (HR, for example) stays open to them. ${PLAN}`,
      flagWord: "ext_acl_web",
      tasks: [
        {
          title: "Allow the web server",
          detail: "On R1 create extended ACL SALES-IN: permit tcp from 192.168.10.0/24 to host 192.168.50.10 eq www, and the same for eq 443.",
          check: c.all(
            c.aclHasLine("r1", "SALES-IN", "permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq www"),
            c.aclHasLine("r1", "SALES-IN", "permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq https")
          ),
          do: on("r1", "ip access-list extended SALES-IN", "permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq www", "permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 443"),
        },
        {
          title: "Allow DNS",
          detail: "DNS queries are UDP to port 53 (domain): permit udp from 192.168.10.0/24 to host 192.168.50.53 eq domain.",
          check: c.aclHasLine("r1", "SALES-IN", "permit udp 192.168.10.0 0.0.0.255 host 192.168.50.53 eq domain"),
          do: on("r1", "ip access-list extended SALES-IN", "permit udp 192.168.10.0 0.0.0.255 host 192.168.50.53 eq domain"),
        },
        {
          title: "Block the rest of the server LAN, allow everything else",
          detail: "Deny ip from 192.168.10.0/24 to 192.168.50.0/24, then permit ip from 192.168.10.0/24 to any.",
          check: c.all(
            c.aclHasLine("r1", "SALES-IN", "deny ip 192.168.10.0 0.0.0.255 192.168.50.0 0.0.0.255"),
            c.aclHasLine("r1", "SALES-IN", "permit ip 192.168.10.0 0.0.0.255 any")
          ),
          do: on("r1", "ip access-list extended SALES-IN", "deny ip 192.168.10.0 0.0.0.255 192.168.50.0 0.0.0.255", "permit ip 192.168.10.0 0.0.0.255 any"),
        },
        {
          title: "Apply it near the source",
          detail: "An extended ACL can be specific, so filter as early as possible: inbound on R1 Gi0/1, where SALES traffic enters.",
          check: c.all(c.aclApplied("r1", "GigabitEthernet0/1", "in", "SALES-IN"), c.portBlocked("sales1", "192.168.50.20", 445)),
          do: on("r1", "interface g0/1", "ip access-group SALES-IN in"),
        },
        {
          title: "Verify",
          detail: "From SALES-1: curl http://192.168.50.10 and https://192.168.50.10 (work), nslookup www.lab.local 192.168.50.53 (works), telnet 192.168.50.20 445 (fails), ping 192.168.50.10 (fails) and ping HR-1 (works).",
          check: c.all(
            c.portReaches("sales1", "192.168.50.10", 80),
            c.portReaches("sales1", "192.168.50.10", 443),
            c.portReaches("sales1", "192.168.50.53", 53, "udp"),
            c.portBlocked("sales1", "192.168.50.20", 445),
            c.blocked("sales1", "192.168.50.10"),
            c.reaches("sales1", "192.168.20.10")
          ),
          do: on("sales1", "curl http://192.168.50.10", "curl https://192.168.50.10", "nslookup www.lab.local 192.168.50.53", "telnet 192.168.50.20 445", "ping 192.168.50.10", "ping 192.168.20.10"),
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: the web filter that broke the web",
      difficulty: "Medium",
      minutes: 25,
      summary: "An extended ACL with a wrong port, the wrong protocol for DNS and a missing final permit.",
      scenario: `SALES-IN on R1 should let sales use the web server (HTTP and HTTPS) and DNS, block the rest of the server LAN and leave everything else open. Now sales can't browse to WEB over HTTP, names don't resolve and they can't reach HR at all. ${PLAN}`,
      flagWord: "ext_acl_fixed",
      faults: [
        { device: "r1", find: "permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq www", with: ["permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 8080"] },
        { device: "r1", find: "permit udp 192.168.10.0 0.0.0.255 host 192.168.50.53 eq domain", with: ["permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.53 eq domain"] },
        { device: "r1", find: "permit ip 192.168.10.0 0.0.0.255 any", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "From SALES-1 try curl http://192.168.50.10, then read show access-lists on R1. The match counters show which lines traffic hits.",
          check: c.all(c.ran("sales1", /^curl/), c.ran("r1", /^show (ip )?access-lists/)),
          do: [...on("sales1", "curl http://192.168.50.10"), ...on("r1", "show access-lists")],
        },
        {
          title: "HTTP is blocked",
          detail: "The first line allows the wrong port. HTTP is TCP 80 (www).",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq www"), c.portReaches("sales1", "192.168.50.10", 80)),
          do: on("r1", "ip access-list extended SALES-IN", "no permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 8080", "5 permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq www").concat(on("sales1", "curl http://192.168.50.10")),
        },
        {
          title: "Names don't resolve",
          detail: "DNS queries are UDP, not TCP. Fix the DNS line (keep it before the deny).",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "permit udp 192.168.10.0 0.0.0.255 host 192.168.50.53 eq domain"), c.portReaches("sales1", "192.168.50.53", 53, "udp")),
          do: on("r1", "ip access-list extended SALES-IN", "no permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.53 eq domain", "25 permit udp 192.168.10.0 0.0.0.255 host 192.168.50.53 eq domain").concat(on("sales1", "nslookup www.lab.local 192.168.50.53")),
        },
        {
          title: "HR is unreachable",
          detail: "Nothing after the deny lets SALES go anywhere else, so the implicit deny drops it. Add the missing last line.",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "permit ip 192.168.10.0 0.0.0.255 any"), c.reaches("sales1", "192.168.20.10")),
          do: on("r1", "ip access-list extended SALES-IN", "permit ip 192.168.10.0 0.0.0.255 any").concat(on("sales1", "ping 192.168.20.10")),
        },
        {
          title: "Verify",
          detail: "From SALES-1: curl http://192.168.50.10 (works), nslookup www.lab.local 192.168.50.53 (works), telnet 192.168.50.20 445 (fails), ping HR-1 (works).",
          check: c.all(c.portReaches("sales1", "192.168.50.10", 80), c.portReaches("sales1", "192.168.50.53", 53, "udp"), c.portBlocked("sales1", "192.168.50.20", 445), c.reaches("sales1", "192.168.20.10")),
          do: on("sales1", "curl http://192.168.50.10", "nslookup www.lab.local 192.168.50.53", "telnet 192.168.50.20 445", "ping 192.168.20.10"),
        },
      ],
    },
  },

  /* ---------- 4. Extended ACL: established ---------- */
  {
    ...base,
    id: "p-acl-established",
    topic: "Security",
    devices: devices(),
    start: "r1",
    build: {
      title: "ACL practice: out, but not in",
      difficulty: "Hard",
      minutes: 25,
      summary: "Protect a LAN so its users can start connections out but nobody can start one in: the established keyword, DNS replies by source port and ping replies only.",
      scenario: `HR holds payroll data. HR PCs must be able to browse the web server, resolve names and ping out, but no other network may start a connection to HR, not even a ping. HR-1 runs Remote Desktop (TCP 3389), which nobody outside HR should be able to reach. ${PLAN}`,
      flagWord: "established_only",
      tasks: [
        {
          title: "Replies to HR's own TCP connections",
          detail: "On R1 create extended ACL HR-PROTECT with permit tcp any 192.168.20.0 0.0.0.255 established. established matches only packets that belong to a connection HR started (ACK or RST set).",
          check: c.aclHasLine("r1", "HR-PROTECT", "permit tcp any 192.168.20.0 0.0.0.255 established"),
          do: on("r1", "ip access-list extended HR-PROTECT", "permit tcp any 192.168.20.0 0.0.0.255 established"),
        },
        {
          title: "DNS answers",
          detail: "UDP has no connections, so match DNS replies by their source port: permit udp host 192.168.50.53 eq domain 192.168.20.0 0.0.0.255.",
          check: c.aclHasLine("r1", "HR-PROTECT", "permit udp host 192.168.50.53 eq domain 192.168.20.0 0.0.0.255"),
          do: on("r1", "ip access-list extended HR-PROTECT", "permit udp host 192.168.50.53 eq domain 192.168.20.0 0.0.0.255"),
        },
        {
          title: "Ping replies only",
          detail: "Permit icmp any 192.168.20.0 0.0.0.255 echo-reply. Echo requests coming in fall to the implicit deny.",
          check: c.aclHasLine("r1", "HR-PROTECT", "permit icmp any 192.168.20.0 0.0.0.255 echo-reply"),
          do: on("r1", "ip access-list extended HR-PROTECT", "permit icmp any 192.168.20.0 0.0.0.255 echo-reply"),
        },
        {
          title: "Apply it toward HR",
          detail: "This ACL filters what goes into HR, from every other network, so apply it outbound on R1 Gi0/2.",
          check: c.all(c.aclApplied("r1", "GigabitEthernet0/2", "out", "HR-PROTECT"), c.portBlocked("sales1", "192.168.20.10", 3389)),
          do: on("r1", "interface g0/2", "ip access-group HR-PROTECT out"),
        },
        {
          title: "Verify",
          detail: "From HR-1: curl http://192.168.50.10, nslookup www.lab.local 192.168.50.53 and ping 192.168.50.10 all work. From SALES-1: telnet 192.168.20.10 3389 and ping 192.168.20.10 both fail.",
          check: c.all(
            c.portReaches("hr1", "192.168.50.10", 80),
            c.portReaches("hr1", "192.168.50.53", 53, "udp"),
            c.reaches("hr1", "192.168.50.10"),
            c.portBlocked("sales1", "192.168.20.10", 3389),
            c.blocked("sales1", "192.168.20.10")
          ),
          do: [...on("hr1", "curl http://192.168.50.10", "nslookup www.lab.local 192.168.50.53", "ping 192.168.50.10"), ...on("sales1", "telnet 192.168.20.10 3389", "ping 192.168.20.10")],
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: HR is wide open (and also offline)",
      difficulty: "Hard",
      minutes: 25,
      summary: "A return-traffic ACL that lost its established keyword, matches DNS on the wrong port and was applied the wrong way.",
      scenario: `HR-PROTECT on R1 should let HR start connections out while nobody can start one in. Right now HR can't reach anything, and the auditor says that once that's fixed, sales will be able to open Remote Desktop to HR-1. ${PLAN}`,
      flagWord: "established_fixed",
      faults: [
        { device: "r1", find: "permit tcp any 192.168.20.0 0.0.0.255 established", with: ["permit tcp any 192.168.20.0 0.0.0.255"] },
        { device: "r1", find: "permit udp host 192.168.50.53 eq domain 192.168.20.0 0.0.0.255", with: ["permit udp host 192.168.50.53 192.168.20.0 0.0.0.255 eq domain"] },
        { device: "r1", find: "ip access-group HR-PROTECT out", with: ["ip access-group HR-PROTECT in"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show access-lists and show ip interface g0/2 on R1.",
          check: c.all(c.ran("r1", /^show (ip )?access-lists/), c.ran("r1", /^show ip interface (gigabitethernet0\/2|g0\/2)/i)),
          do: on("r1", "show access-lists", "show ip interface g0/2"),
        },
        {
          title: "HR can't reach anything",
          detail: "Inbound on Gi0/2 the ACL sees HR's own outgoing traffic, whose destination is never HR. It belongs on the traffic going to HR.",
          check: c.all(c.aclApplied("r1", "GigabitEthernet0/2", "out", "HR-PROTECT"), c.not(c.aclApplied("r1", "GigabitEthernet0/2", "in"))),
          do: on("r1", "interface g0/2", "no ip access-group HR-PROTECT in", "ip access-group HR-PROTECT out"),
        },
        {
          title: "Anyone can open a connection to HR",
          detail: "The TCP line permits every TCP packet to HR, new connections included. Make it match only established ones.",
          check: c.all(c.aclHasLine("r1", "HR-PROTECT", "permit tcp any 192.168.20.0 0.0.0.255 established"), c.portBlocked("sales1", "192.168.20.10", 3389)),
          do: on("r1", "ip access-list extended HR-PROTECT", "no permit tcp any 192.168.20.0 0.0.0.255", "5 permit tcp any 192.168.20.0 0.0.0.255 established"),
        },
        {
          title: "Names don't resolve",
          detail: "A DNS reply comes from port 53 on the server and goes to a random port on the PC. Match the source port, not the destination.",
          check: c.all(c.aclHasLine("r1", "HR-PROTECT", "permit udp host 192.168.50.53 eq domain 192.168.20.0 0.0.0.255"), c.portReaches("hr1", "192.168.50.53", 53, "udp")),
          do: on("r1", "ip access-list extended HR-PROTECT", "no permit udp host 192.168.50.53 192.168.20.0 0.0.0.255 eq domain", "15 permit udp host 192.168.50.53 eq domain 192.168.20.0 0.0.0.255").concat(on("hr1", "nslookup www.lab.local 192.168.50.53")),
        },
        {
          title: "Verify",
          detail: "From HR-1: curl http://192.168.50.10 and nslookup www.lab.local 192.168.50.53 work. From SALES-1: telnet 192.168.20.10 3389 and ping 192.168.20.10 fail.",
          check: c.all(c.portReaches("hr1", "192.168.50.10", 80), c.portReaches("hr1", "192.168.50.53", 53, "udp"), c.portBlocked("sales1", "192.168.20.10", 3389), c.blocked("sales1", "192.168.20.10")),
          do: [...on("hr1", "curl http://192.168.50.10", "nslookup www.lab.local 192.168.50.53"), ...on("sales1", "telnet 192.168.20.10 3389", "ping 192.168.20.10")],
        },
      ],
    },
  },

  /* ---------- 5. VTY access-class ---------- */
  {
    ...base,
    id: "p-acl-vty",
    topic: "Security",
    devices: devices(),
    build: {
      title: "ACL practice: only IT may SSH in",
      difficulty: "Easy",
      minutes: 15,
      summary: "Limit who can open SSH sessions to the routers with a standard ACL and access-class on the VTY lines.",
      scenario: `Both routers accept SSH (user admin, password Admin-Pass-1) from anywhere. Only the IT administrator's PC, HR-1 (192.168.20.10), and the backup server FILES (192.168.50.20) should be able to log in. ${PLAN}`,
      flagWord: "vty_locked",
      tasks: [
        {
          title: "Who may log in",
          detail: "On both routers create standard ACL MGMT-HOSTS: permit host 192.168.20.10 and permit host 192.168.50.20.",
          check: c.all(...["r1", "r2"].flatMap((id) => [c.aclHasLine(id, "MGMT-HOSTS", "permit 192.168.20.10"), c.aclHasLine(id, "MGMT-HOSTS", "permit 192.168.50.20")])),
          do: [
            ...on("r1", "ip access-list standard MGMT-HOSTS", "permit host 192.168.20.10", "permit host 192.168.50.20"),
            ...on("r2", "ip access-list standard MGMT-HOSTS", "permit host 192.168.20.10", "permit host 192.168.50.20"),
          ],
        },
        {
          title: "Guard the VTY lines",
          detail: "Under line vty 0 15 on both routers: access-class MGMT-HOSTS in. Unlike ip access-group, it filters sessions to the router itself, whichever interface they arrive on.",
          check: c.all(c.accessClassIs("r1", "MGMT-HOSTS"), c.accessClassIs("r2", "MGMT-HOSTS")),
          do: [...on("r1", "line vty 0 15", "access-class MGMT-HOSTS in"), ...on("r2", "line vty 0 15", "access-class MGMT-HOSTS in")],
        },
        {
          title: "Verify",
          detail: "From HR-1 run ssh -l admin 10.0.12.2 (it asks for the password: it works; type exit to leave). From SALES-1 the same command is refused, and so is ssh -l admin 192.168.10.1.",
          check: c.all(c.portReaches("hr1", "10.0.12.2", 22), c.portBlocked("sales1", "10.0.12.2", 22), c.portBlocked("sales1", "192.168.10.1", 22)),
          do: [...on("hr1", "ssh -l admin 10.0.12.2", "Admin-Pass-1", "exit"), ...on("sales1", "ssh -l admin 10.0.12.2", "ssh -l admin 192.168.10.1")],
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: anyone can log in",
      difficulty: "Easy",
      minutes: 15,
      summary: "access-class mistakes: an ACL name that doesn't exist, the wrong host and a router left unguarded.",
      scenario: `Only HR-1 (192.168.20.10) and FILES (192.168.50.20) should be able to SSH to the routers (user admin, password Admin-Pass-1). A scan shows SALES-1 can log in to both, and the IT administrator says HR-1 is locked out of R1. ${PLAN}`,
      flagWord: "vty_fixed",
      faults: [
        { device: "r2", find: "access-class MGMT-HOSTS in", with: ["access-class MGMT-HOST in"] },
        { device: "r1", find: "permit host 192.168.20.10", with: ["permit host 192.168.10.10"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show access-lists and show running-config | section line vty on both routers.",
          check: c.all(c.ran("r1", /^show (ip )?access-lists/), c.ran("r2", /^show (ip )?access-lists/), c.ran("r2", /^show running-config/)),
          do: [...on("r1", "show access-lists", "show running-config | section line vty"), ...on("r2", "show access-lists", "show running-config | section line vty")],
        },
        {
          title: "R2 lets everyone in",
          detail: "R2's access-class names an ACL that doesn't exist, and a missing ACL permits everything. Point it at MGMT-HOSTS.",
          check: c.all(c.accessClassIs("r2", "MGMT-HOSTS"), c.portBlocked("sales1", "10.0.12.2", 22)),
          do: on("r2", "line vty 0 15", "access-class MGMT-HOSTS in"),
        },
        {
          title: "R1 trusts the wrong PC",
          detail: "R1's MGMT-HOSTS permits a SALES PC instead of HR-1. Fix it.",
          check: c.all(c.aclHasLine("r1", "MGMT-HOSTS", "permit 192.168.20.10"), c.not(c.aclHasLine("r1", "MGMT-HOSTS", "permit 192.168.10.10"))),
          do: on("r1", "ip access-list standard MGMT-HOSTS", "no permit host 192.168.10.10", "permit host 192.168.20.10"),
        },
        {
          title: "Verify",
          detail: "From HR-1 ssh -l admin 192.168.20.1 and ssh -l admin 10.0.12.2 both work (type exit to leave each). From SALES-1 both are refused.",
          check: c.all(c.portReaches("hr1", "192.168.20.1", 22), c.portReaches("hr1", "10.0.12.2", 22), c.portBlocked("sales1", "192.168.10.1", 22), c.portBlocked("sales1", "10.0.12.2", 22)),
          do: [...on("hr1", "ssh -l admin 192.168.20.1", "Admin-Pass-1", "exit", "ssh -l admin 10.0.12.2", "Admin-Pass-1", "exit"), ...on("sales1", "ssh -l admin 192.168.10.1", "ssh -l admin 10.0.12.2")],
        },
      ],
    },
  },

  /* ---------- 6. Editing with sequence numbers ---------- */
  {
    ...base,
    id: "p-acl-sequence",
    topic: "Security",
    devices: devices([
      "ip access-list extended SALES-IN",
      "10 permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq www",
      "20 deny ip 192.168.10.0 0.0.0.255 192.168.50.0 0.0.0.255",
      "30 permit ip any any",
      "exit",
      "interface gigabitethernet0/1",
      "ip access-group SALES-IN in",
      "exit",
    ]),
    start: "r1",
    build: {
      title: "ACL practice: edit it without starting over",
      difficulty: "Medium",
      minutes: 20,
      summary: "Change a live named ACL line by line: insert entries between others with sequence numbers, delete one entry and add a remark.",
      scenario: `R1 already filters SALES with ACL SALES-IN (inbound on Gi0/1): HTTP to WEB, nothing else to the servers, everything else allowed. Three change requests came in. Make them without removing the ACL, which would leave SALES unfiltered for a moment. ${PLAN}`,
      flagWord: "acl_sequence",
      tasks: [
        {
          title: "Read the numbers",
          detail: "Run show access-lists SALES-IN on R1 and note the sequence numbers (10, 20, 30).",
          check: c.ran("r1", /^show (ip )?access-lists/),
          do: on("r1", "show access-lists SALES-IN"),
        },
        {
          title: "Request 1: HTTPS too",
          detail: "Insert permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 443 as entry 15, so it sits before the deny at 20.",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq https"), c.portReaches("sales1", "192.168.50.10", 443)),
          do: on("r1", "ip access-list extended SALES-IN", "15 permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 443").concat(on("sales1", "curl https://192.168.50.10")),
        },
        {
          title: "Request 2: quarantine SALES-2",
          detail: "SALES-2 (192.168.10.200) has malware. Insert deny ip host 192.168.10.200 any as entry 5, ahead of everything, with a remark above it saying why (remark lines don't match anything).",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "deny ip host 192.168.10.200 any"), c.blocked("sales2", "192.168.20.10"), c.ran("r1", /^(\d+ )?remark /)),
          do: on("r1", "ip access-list extended SALES-IN", "4 remark Quarantined: malware on SALES-2", "5 deny ip host 192.168.10.200 any"),
        },
        {
          title: "Request 3: only SALES addresses",
          detail: "Entry 30 permits any source, so a spoofed address would get through. Delete it (no 30) and add permit ip 192.168.10.0 0.0.0.255 any as entry 30.",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "permit ip 192.168.10.0 0.0.0.255 any"), c.not(c.aclHasLine("r1", "SALES-IN", "permit ip any any"))),
          do: on("r1", "ip access-list extended SALES-IN", "no 30", "30 permit ip 192.168.10.0 0.0.0.255 any"),
        },
        {
          title: "Verify",
          detail: "From SALES-1: curl https://192.168.50.10 (works) and ping HR-1 (works). From SALES-2: ping HR-1 (fails). Then show access-lists SALES-IN on R1.",
          check: c.all(c.portReaches("sales1", "192.168.50.10", 443), c.reaches("sales1", "192.168.20.10"), c.blocked("sales2", "192.168.20.10")),
          do: [...on("sales1", "curl https://192.168.50.10", "ping 192.168.20.10"), ...on("sales2", "ping 192.168.20.10"), ...on("r1", "show access-lists SALES-IN")],
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: right lines, wrong order",
      difficulty: "Medium",
      minutes: 20,
      summary: "Two entries that never match because they were added after the line that catches their traffic first.",
      scenario: `SALES-IN on R1 should let sales use HTTP and HTTPS on WEB, quarantine SALES-2 (192.168.10.200) completely and permit sales everywhere else. HTTPS doesn't work and SALES-2 still reaches HR. Every line is there; ACLs stop at the first match. ${PLAN}`,
      flagWord: "acl_order_fixed",
      faults: [
        { device: "r1", find: "15 permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 443", with: ["25 permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 443"] },
        { device: "r1", find: "5 deny ip host 192.168.10.200 any", with: [] },
        { device: "r1", find: "30 permit ip 192.168.10.0 0.0.0.255 any", with: ["30 permit ip 192.168.10.0 0.0.0.255 any", "40 deny ip host 192.168.10.200 any"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show access-lists SALES-IN on R1, then try curl https://192.168.50.10 from SALES-1 and look again: which line counted the match?",
          check: c.all(c.ran("r1", /^show (ip )?access-lists/), c.ran("sales1", /^curl/)),
          do: [...on("r1", "show access-lists SALES-IN"), ...on("sales1", "curl https://192.168.50.10"), ...on("r1", "show access-lists SALES-IN")],
        },
        {
          title: "HTTPS is caught by the deny",
          detail: "The HTTPS entry sits after the deny at 20. Move it in front: delete it and add it again with a lower number.",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq https"), c.portReaches("sales1", "192.168.50.10", 443)),
          do: on("r1", "ip access-list extended SALES-IN", "no 25", "15 permit tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 443"),
        },
        {
          title: "The quarantine never happens",
          detail: "SALES-2 matches the permit at 30 before it reaches the deny at 40. Put the deny first.",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "deny ip host 192.168.10.200 any"), c.blocked("sales2", "192.168.20.10")),
          do: on("r1", "ip access-list extended SALES-IN", "no 40", "5 deny ip host 192.168.10.200 any"),
        },
        {
          title: "Verify",
          detail: "From SALES-1: curl https://192.168.50.10 and ping HR-1 work. From SALES-2: ping HR-1 fails.",
          check: c.all(c.portReaches("sales1", "192.168.50.10", 443), c.reaches("sales1", "192.168.20.10"), c.blocked("sales2", "192.168.20.10")),
          do: [...on("sales1", "curl https://192.168.50.10", "ping 192.168.20.10"), ...on("sales2", "ping 192.168.20.10")],
        },
      ],
    },
  },

  /* ---------- 7. ICMP one way ---------- */
  {
    ...base,
    id: "p-acl-icmp",
    topic: "Security",
    devices: devices(),
    build: {
      title: "ACL practice: ping one way",
      difficulty: "Medium",
      minutes: 15,
      summary: "Let users ping the servers while the servers can't ping anyone, by matching ICMP echo and echo-reply separately.",
      scenario: `If a server is ever compromised, it shouldn't be able to scan the office with ping. Users must still be able to ping the servers to check they're up, and all other traffic stays as it is. ${PLAN}`,
      flagWord: "ping_one_way",
      tasks: [
        {
          title: "Let replies out",
          detail: "On R2 create extended ACL SERVERS-IN with permit icmp 192.168.50.0 0.0.0.255 any echo-reply: the servers' answers to users' pings.",
          check: c.aclHasLine("r2", "SERVERS-IN", "permit icmp 192.168.50.0 0.0.0.255 any echo-reply"),
          do: on("r2", "ip access-list extended SERVERS-IN", "permit icmp 192.168.50.0 0.0.0.255 any echo-reply"),
        },
        {
          title: "Stop the servers' own pings",
          detail: "Next, deny icmp 192.168.50.0 0.0.0.255 any (every other ICMP from the servers, echo requests included), then permit ip any any for everything else.",
          check: c.all(c.aclHasLine("r2", "SERVERS-IN", "deny icmp 192.168.50.0 0.0.0.255 any"), c.aclHasLine("r2", "SERVERS-IN", "permit ip any any")),
          do: on("r2", "ip access-list extended SERVERS-IN", "deny icmp 192.168.50.0 0.0.0.255 any", "permit ip any any"),
        },
        {
          title: "Apply it where server traffic enters",
          detail: "Inbound on R2 Gi0/1.",
          check: c.all(c.aclApplied("r2", "GigabitEthernet0/1", "in", "SERVERS-IN"), c.blocked("web", "192.168.10.10")),
          do: on("r2", "interface g0/1", "ip access-group SERVERS-IN in"),
        },
        {
          title: "Verify",
          detail: "From SALES-1 ping 192.168.50.10 (works) and curl http://192.168.50.10 (works). From WEB, ping 192.168.10.10 (fails).",
          check: c.all(c.reaches("sales1", "192.168.50.10"), c.portReaches("sales1", "192.168.50.10", 80), c.blocked("web", "192.168.10.10")),
          do: [...on("sales1", "ping 192.168.50.10", "curl http://192.168.50.10"), ...on("web", "ping 192.168.10.10")],
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: the servers can ping, the users can't",
      difficulty: "Medium",
      minutes: 15,
      summary: "An ICMP filter in the wrong order on the wrong side of the interface, so it does the opposite of its job.",
      scenario: `SERVERS-IN on R2 should let users ping the servers while the servers can't ping anyone. Users report pings to WEB fail, and a scan shows WEB can ping the office. ${PLAN}`,
      flagWord: "ping_fixed",
      faults: [
        { device: "r2", find: "permit icmp 192.168.50.0 0.0.0.255 any echo-reply", with: [] },
        { device: "r2", find: "deny icmp 192.168.50.0 0.0.0.255 any", with: ["deny icmp 192.168.50.0 0.0.0.255 any", "permit icmp 192.168.50.0 0.0.0.255 any echo-reply"] },
        { device: "r2", find: "ip access-group SERVERS-IN in", with: ["ip access-group SERVERS-IN out"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show access-lists and show ip interface g0/1 on R2.",
          check: c.all(c.ran("r2", /^show (ip )?access-lists/), c.ran("r2", /^show ip interface (gigabitethernet0\/1|g0\/1)/i)),
          do: on("r2", "show access-lists", "show ip interface g0/1"),
        },
        {
          title: "The servers' traffic isn't checked",
          detail: "Outbound on Gi0/1 the ACL sees traffic going to the servers, not coming from them. Apply it inbound.",
          check: c.all(c.aclApplied("r2", "GigabitEthernet0/1", "in", "SERVERS-IN"), c.not(c.aclApplied("r2", "GigabitEthernet0/1", "out"))),
          do: on("r2", "interface g0/1", "no ip access-group SERVERS-IN out", "ip access-group SERVERS-IN in"),
        },
        {
          title: "Replies hit the deny first",
          detail: "The echo-reply permit comes after the deny icmp, so it never matches. Move it in front.",
          check: c.all(c.reaches("sales1", "192.168.50.10"), c.blocked("web", "192.168.10.10")),
          do: on("r2", "ip access-list extended SERVERS-IN", "no 20", "5 permit icmp 192.168.50.0 0.0.0.255 any echo-reply"),
        },
        {
          title: "Verify",
          detail: "From SALES-1 ping 192.168.50.10 and curl http://192.168.50.10 (both work). From WEB ping 192.168.10.10 (fails).",
          check: c.all(c.reaches("sales1", "192.168.50.10"), c.portReaches("sales1", "192.168.50.10", 80), c.blocked("web", "192.168.10.10")),
          do: [...on("sales1", "ping 192.168.50.10", "curl http://192.168.50.10"), ...on("web", "ping 192.168.10.10")],
        },
      ],
    },
  },

  /* ---------- 8. Several ACLs, each in its right place ---------- */
  {
    ...base,
    id: "p-acl-placement",
    topic: "Security",
    devices: devices(),
    start: "r1",
    build: {
      title: "ACL practice: three rules, three places",
      difficulty: "Hard",
      minutes: 35,
      summary: "Turn a security policy into three ACLs and put each where it belongs: extended near the source, a server guard next to the servers and a VTY filter.",
      scenario: `The new security policy: (1) SALES may not reach HR at all, but everything else stays open to them. (2) Only HR-1 may use the file shares on FILES (TCP 445); everyone may still use WEB and DNS. (3) Only HR-1 may SSH to R2 (user admin, password Admin-Pass-1). ${PLAN}`,
      flagWord: "three_acls",
      tasks: [
        {
          title: "Rule 1: SALES stays out of HR",
          detail: "On R1, extended ACL SALES-IN: deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255, then permit ip any any. Apply it inbound on R1 Gi0/1, where the traffic starts.",
          check: c.all(
            c.aclHasLine("r1", "SALES-IN", "deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255"),
            c.aclApplied("r1", "GigabitEthernet0/1", "in", "SALES-IN"),
            c.blocked("sales1", "192.168.20.10"),
            c.reaches("sales1", "192.168.50.10")
          ),
          do: on("r1", "ip access-list extended SALES-IN", "deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255", "permit ip any any", "exit", "interface g0/1", "ip access-group SALES-IN in"),
        },
        {
          title: "Rule 2: file shares for HR-1 only",
          detail: "Traffic to FILES comes from two LANs, so filter it next to the servers. On R2, extended ACL FILES-GUARD: permit tcp host 192.168.20.10 host 192.168.50.20 eq 445, deny tcp any host 192.168.50.20 eq 445, permit ip any any. Apply it outbound on R2 Gi0/1.",
          check: c.all(c.aclApplied("r2", "GigabitEthernet0/1", "out", "FILES-GUARD"), c.portBlocked("sales1", "192.168.50.20", 445), c.portReaches("hr1", "192.168.50.20", 445)),
          do: on(
            "r2",
            "ip access-list extended FILES-GUARD",
            "permit tcp host 192.168.20.10 host 192.168.50.20 eq 445",
            "deny tcp any host 192.168.50.20 eq 445",
            "permit ip any any",
            "exit",
            "interface g0/1",
            "ip access-group FILES-GUARD out"
          ).concat(on("hr1", "telnet 192.168.50.20 445")),
        },
        {
          title: "Rule 3: SSH from HR-1 only",
          detail: "On R2, standard ACL ADMIN-ONLY permits host 192.168.20.10; apply it with access-class ADMIN-ONLY in on line vty 0 15.",
          check: c.all(c.accessClassIs("r2", "ADMIN-ONLY"), c.aclHasLine("r2", "ADMIN-ONLY", "permit 192.168.20.10"), c.portBlocked("files", "10.0.12.2", 22)),
          do: on("r2", "ip access-list standard ADMIN-ONLY", "permit host 192.168.20.10", "exit", "line vty 0 15", "access-class ADMIN-ONLY in"),
        },
        {
          title: "Verify every rule",
          detail: "SALES-1: ping HR-1 (fails), curl http://192.168.50.10 (works), telnet 192.168.50.20 445 (fails). HR-1: telnet 192.168.50.20 445 (works), ssh -l admin 10.0.12.2 (works, then exit).",
          check: c.all(
            c.blocked("sales1", "192.168.20.10"),
            c.portReaches("sales1", "192.168.50.10", 80),
            c.portBlocked("sales1", "192.168.50.20", 445),
            c.portReaches("hr1", "192.168.50.20", 445),
            c.portReaches("hr1", "10.0.12.2", 22)
          ),
          do: [...on("sales1", "ping 192.168.20.10", "curl http://192.168.50.10", "telnet 192.168.50.20 445"), ...on("hr1", "telnet 192.168.50.20 445", "ssh -l admin 10.0.12.2", "Admin-Pass-1", "exit")],
        },
      ],
    },
    fix: {
      title: "ACL troubleshooting: the policy nobody follows",
      difficulty: "Hard",
      minutes: 35,
      summary: "Three ACLs, three faults: a deny with source and destination swapped, a guard line in the wrong order and an access-class on the wrong router.",
      scenario: `The policy: SALES may not reach HR; only HR-1 may use the file shares on FILES (TCP 445); only HR-1 may SSH to R2 (admin / Admin-Pass-1). Today SALES can ping HR, HR-1 can't open the file shares and anyone can SSH to R2. ${PLAN}`,
      flagWord: "policy_enforced",
      faults: [
        { device: "r1", find: "deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255", with: ["deny ip 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255"] },
        { device: "r2", find: "permit tcp host 192.168.20.10 host 192.168.50.20 eq 445", with: [] },
        { device: "r2", find: "deny tcp any host 192.168.50.20 eq 445", with: ["deny tcp any host 192.168.50.20 eq 445", "permit tcp host 192.168.20.10 host 192.168.50.20 eq 445"] },
        { device: "r2", find: "access-class ADMIN-ONLY in", with: [] },
        { device: "r1", add: ["ip access-list standard ADMIN-ONLY", "permit host 192.168.20.10", "line vty 0 15", "access-class ADMIN-ONLY in"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show access-lists on both routers and show running-config | section line vty on R2.",
          check: c.all(c.ran("r1", /^show (ip )?access-lists/), c.ran("r2", /^show (ip )?access-lists/)),
          do: [...on("r1", "show access-lists"), ...on("r2", "show access-lists", "show running-config | section line vty")],
        },
        {
          title: "SALES reaches HR",
          detail: "SALES-IN's deny has its source and destination the wrong way round, so it never matches SALES traffic.",
          check: c.all(c.aclHasLine("r1", "SALES-IN", "deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255"), c.blocked("sales1", "192.168.20.10")),
          do: on("r1", "ip access-list extended SALES-IN", "no deny ip 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255", "5 deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255"),
        },
        {
          title: "HR-1 can't open the file shares",
          detail: "In FILES-GUARD, HR-1's permit comes after the deny that already matched it.",
          check: c.portReaches("hr1", "192.168.50.20", 445),
          do: on("r2", "ip access-list extended FILES-GUARD", "no permit tcp host 192.168.20.10 host 192.168.50.20 eq 445", "5 permit tcp host 192.168.20.10 host 192.168.50.20 eq 445").concat(on("hr1", "telnet 192.168.50.20 445")),
        },
        {
          title: "Anyone can SSH to R2",
          detail: "The VTY filter went on R1 instead of R2. Put it on R2 (R1 has no SSH rule in the policy, so remove it there).",
          check: c.all(c.accessClassIs("r2", "ADMIN-ONLY"), c.not(c.accessClassIs("r1", "ADMIN-ONLY")), c.portBlocked("sales1", "10.0.12.2", 22)),
          do: [...on("r2", "line vty 0 15", "access-class ADMIN-ONLY in"), ...on("r1", "line vty 0 15", "no access-class ADMIN-ONLY in")],
        },
        {
          title: "Verify every rule",
          detail: "SALES-1: ping HR-1 (fails), telnet 192.168.50.20 445 (fails), ssh -l admin 10.0.12.2 (refused). HR-1: telnet 192.168.50.20 445 and ssh -l admin 10.0.12.2 work.",
          check: c.all(c.blocked("sales1", "192.168.20.10"), c.portBlocked("sales1", "192.168.50.20", 445), c.portBlocked("sales1", "10.0.12.2", 22), c.portReaches("hr1", "192.168.50.20", 445), c.portReaches("hr1", "10.0.12.2", 22)),
          do: [...on("sales1", "ping 192.168.20.10", "telnet 192.168.50.20 445", "ssh -l admin 10.0.12.2"), ...on("hr1", "telnet 192.168.50.20 445", "ssh -l admin 10.0.12.2", "Admin-Pass-1", "exit")],
        },
      ],
    },
  },
];

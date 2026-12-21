import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, dev, ifc, on, pc, server, type Practice } from "./kit";

/*
 * NAT practice. One edge router with a LAN and a DMZ, an ISP and a host on the internet:
 *
 *   LAN 192.168.1.0/24 (SW1) ─ R1 ─ 203.0.113.0/29 ─ ISP ─ 192.0.2.0/24 (REMOTE)
 *   DMZ 172.16.1.0/24  (SW2) ─┘
 *
 * The ISP only routes public addresses, so private ones must be translated to get anywhere.
 */

const MASK29 = "255.255.255.248";

const ISP: LabDeviceSpec = {
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: [
    "hostname ISP",
    ...ifc("gigabitethernet0/0/0", "203.0.113.1", MASK29),
    ...ifc("gigabitethernet0/0/1", "192.0.2.1", MASK24),
    "exit",
    // A second public block the customer can use for a NAT pool.
    "ip route 198.51.100.0 255.255.255.240 203.0.113.2",
  ],
};

const R1 = [
  ...ifc("gigabitethernet0/0", "203.0.113.2", MASK29),
  ...ifc("gigabitethernet0/1", "192.168.1.1", MASK24),
  ...ifc("gigabitethernet0/2", "172.16.1.1", MASK24),
  "exit",
  "ip route 0.0.0.0 0.0.0.0 203.0.113.1",
];

const PLAN =
  "Network. R1 Gi0/0 connects to the ISP on 203.0.113.0/29 (ISP .1, R1 .2; .3 to .6 are also yours). The ISP also routes 198.51.100.0/28 to you. R1 Gi0/1 is the LAN 192.168.1.0/24 (PC1 .10, PC2 .11, PC3 .12) and Gi0/2 is the DMZ 172.16.1.0/24 (WEB .10 with HTTP/HTTPS, CAM .20, a camera recorder with a web page on port 80). REMOTE (192.0.2.50) is a host on the internet with a web page. R1 already has a default route to the ISP. The ISP only routes public addresses back, so anything private must be translated.";

const devices = (r1: string[] = []): LabDeviceSpec[] => [
  pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
  pc("pc2", "PC2", "192.168.1.11", "192.168.1.1"),
  pc("pc3", "PC3", "192.168.1.12", "192.168.1.1"),
  server("web", "WEB", "172.16.1.10", "172.16.1.1", [80, 443]),
  server("cam", "CAM", "172.16.1.20", "172.16.1.1", [80]),
  server("remote", "REMOTE", "192.0.2.50", "192.0.2.1", [80]),
  dev("r1", "R1", "2911", [...R1, ...r1]),
  dev("sw1", "SW1", "2960"),
  dev("sw2", "SW2", "2960"),
  ISP,
];

const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["r1", "GigabitEthernet0/2", "sw2", "GigabitEthernet0/1"],
  ["remote", "FastEthernet0", "isp", "GigabitEthernet0/0/1"],
  ["pc1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["pc2", "FastEthernet0", "sw1", "FastEthernet0/2"],
  ["pc3", "FastEthernet0", "sw1", "FastEthernet0/3"],
  ["web", "FastEthernet0", "sw2", "FastEthernet0/1"],
  ["cam", "FastEthernet0", "sw2", "FastEthernet0/2"],
];

const base = { student: ["r1"], links, start: "r1" };
const G0 = "GigabitEthernet0/0";
const G1 = "GigabitEthernet0/1";
const G2 = "GigabitEthernet0/2";

export const NAT_PRACTICE: Practice[] = [
  /* ---------- 1. Static NAT ---------- */
  {
    ...base,
    id: "p-nat-static",
    topic: "Services",
    devices: devices(),
    build: {
      title: "NAT practice: publish a server with static NAT",
      difficulty: "Easy",
      minutes: 15,
      summary: "Mark inside and outside interfaces and map the DMZ web server to a public address, one-to-one, so the internet can reach it.",
      scenario: `The web server WEB (172.16.1.10) must be reachable from the internet at 203.0.113.5, and it must be able to reach the internet itself. ${PLAN}`,
      flagWord: "static_nat",
      tasks: [
        {
          title: "Inside and outside",
          detail: "On R1, Gi0/0 faces the ISP: ip nat outside. Gi0/2 faces the DMZ: ip nat inside.",
          check: c.all(c.natRole("r1", G0, "outside"), c.natRole("r1", G2, "inside")),
          do: on("r1", "interface g0/0", "ip nat outside", "interface g0/2", "ip nat inside"),
        },
        {
          title: "The mapping",
          detail: "ip nat inside source static 172.16.1.10 203.0.113.5. The inside local address comes first, the inside global second.",
          check: c.natStatic("r1", "172.16.1.10", "203.0.113.5"),
          do: on("r1", "ip nat inside source static 172.16.1.10 203.0.113.5"),
        },
        {
          title: "Verify",
          detail: "From REMOTE, curl http://203.0.113.5 (works). From WEB, ping 192.0.2.50 (works). On R1, show ip nat translations lists the static entry.",
          check: c.all(c.portReaches("remote", "203.0.113.5", 80), c.reaches("web", "192.0.2.50"), c.ran("r1", /^show ip nat translations/)),
          do: [...on("remote", "curl http://203.0.113.5"), ...on("web", "ping 192.0.2.50"), ...on("r1", "show ip nat translations")],
        },
      ],
    },
    fix: {
      title: "NAT troubleshooting: the server nobody can reach",
      difficulty: "Easy",
      minutes: 15,
      summary: "Static NAT with the inside and outside interfaces swapped and the wrong server in the mapping.",
      scenario: `WEB (172.16.1.10) should be published at 203.0.113.5 and should be able to reach the internet. Neither works. ${PLAN}`,
      flagWord: "static_nat_fixed",
      faults: [
        { device: "r1", find: "ip nat outside", with: ["ip nat inside"] },
        { device: "r1", after: "interface g0/2", find: "ip nat inside", with: ["ip nat outside"] },
        { device: "r1", find: "ip nat inside source static 172.16.1.10 203.0.113.5", with: ["ip nat inside source static 172.16.1.11 203.0.113.5"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "Run show ip nat statistics (it lists the inside and outside interfaces) and show ip nat translations on R1.",
          check: c.all(c.ran("r1", /^show ip nat statistics/), c.ran("r1", /^show ip nat translations/)),
          do: on("r1", "show ip nat statistics", "show ip nat translations"),
        },
        {
          title: "Inside and outside are swapped",
          detail: "The interface toward the ISP is the outside; the DMZ is inside.",
          check: c.all(c.natRole("r1", G0, "outside"), c.natRole("r1", G2, "inside")),
          do: on("r1", "interface g0/0", "ip nat outside", "interface g0/2", "ip nat inside"),
        },
        {
          title: "The wrong server is published",
          detail: "Replace the mapping so 203.0.113.5 leads to WEB.",
          check: c.all(c.natStatic("r1", "172.16.1.10", "203.0.113.5"), c.not(c.natStatic("r1", "172.16.1.11", "203.0.113.5"))),
          do: on("r1", "no ip nat inside source static 172.16.1.11 203.0.113.5", "ip nat inside source static 172.16.1.10 203.0.113.5"),
        },
        {
          title: "Verify",
          detail: "From REMOTE curl http://203.0.113.5, and from WEB ping 192.0.2.50.",
          check: c.all(c.portReaches("remote", "203.0.113.5", 80), c.reaches("web", "192.0.2.50")),
          do: [...on("remote", "curl http://203.0.113.5"), ...on("web", "ping 192.0.2.50")],
        },
      ],
    },
  },

  /* ---------- 2. PAT on the interface ---------- */
  {
    ...base,
    id: "p-nat-pat",
    topic: "Services",
    devices: devices(),
    build: {
      title: "NAT practice: a whole LAN behind one address (PAT)",
      difficulty: "Easy",
      minutes: 15,
      summary: "NAT overload: an ACL picks the inside hosts and they all share R1's outside interface address, told apart by port numbers.",
      scenario: `The LAN PCs need the internet, but the company has no spare public addresses for them. They should all share R1's own address on Gi0/0. ${PLAN}`,
      flagWord: "pat_overload",
      tasks: [
        {
          title: "Inside and outside",
          detail: "Gi0/0 is ip nat outside; Gi0/1 (the LAN) is ip nat inside.",
          check: c.all(c.natRole("r1", G0, "outside"), c.natRole("r1", G1, "inside")),
          do: on("r1", "interface g0/0", "ip nat outside", "interface g0/1", "ip nat inside"),
        },
        {
          title: "Who gets translated",
          detail: "Standard ACL 1 permits 192.168.1.0 0.0.0.255. In NAT, permit means translate.",
          check: c.aclHasLine("r1", "1", "permit 192.168.1.0 0.0.0.255"),
          do: on("r1", "access-list 1 permit 192.168.1.0 0.0.0.255"),
        },
        {
          title: "Overload the interface",
          detail: "ip nat inside source list 1 interface g0/0 overload. Without overload, only one PC at a time could use the address.",
          check: c.all(c.natInterfaceRule("r1", "1", G0, true), c.reaches("pc1", "192.0.2.50")),
          do: on("r1", "ip nat inside source list 1 interface g0/0 overload"),
        },
        {
          title: "Verify",
          detail: "From PC1, PC2 and PC3 ping 192.0.2.50, and from PC1 curl http://192.0.2.50. Then show ip nat translations on R1: every inside local maps to 203.0.113.2.",
          check: c.all(c.reaches("pc1", "192.0.2.50"), c.reaches("pc2", "192.0.2.50"), c.reaches("pc3", "192.0.2.50"), c.portReaches("pc1", "192.0.2.50", 80), c.ran("r1", /^show ip nat translations/)),
          do: [...on("pc1", "ping 192.0.2.50", "curl http://192.0.2.50"), ...on("pc2", "ping 192.0.2.50"), ...on("pc3", "ping 192.0.2.50"), ...on("r1", "show ip nat translations")],
        },
      ],
    },
    fix: {
      title: "NAT troubleshooting: the LAN lost the internet",
      difficulty: "Easy",
      minutes: 15,
      summary: "PAT that translates nothing: an ACL for the wrong network and a LAN interface that isn't marked inside.",
      scenario: `The LAN PCs should reach the internet through R1's Gi0/0 address with PAT. Since a change last night, none of them can. ${PLAN}`,
      flagWord: "pat_fixed",
      faults: [
        { device: "r1", find: "access-list 1 permit 192.168.1.0 0.0.0.255", with: ["access-list 1 permit 192.168.10.0 0.0.0.255"] },
        { device: "r1", after: "interface g0/1", find: "ip nat inside", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "From PC1 ping 192.0.2.50, then on R1 run show ip nat statistics and show access-lists.",
          check: c.all(c.ran("r1", /^show ip nat statistics/), c.ran("r1", /^show (ip )?access-lists/)),
          do: [...on("pc1", "ping 192.0.2.50"), ...on("r1", "show ip nat statistics", "show access-lists")],
        },
        {
          title: "The LAN isn't inside",
          detail: "NAT only translates packets that arrive on an inside interface. Mark the LAN interface.",
          check: c.natRole("r1", G1, "inside"),
          do: on("r1", "interface g0/1", "ip nat inside"),
        },
        {
          title: "The ACL matches the wrong network",
          detail: "Make ACL 1 match the real LAN. Removing a numbered standard ACL line removes the whole list, so recreate it.",
          check: c.all(c.aclHasLine("r1", "1", "permit 192.168.1.0 0.0.0.255"), c.not(c.aclHasLine("r1", "1", "permit 192.168.10.0 0.0.0.255"))),
          do: on("r1", "no access-list 1", "access-list 1 permit 192.168.1.0 0.0.0.255"),
        },
        {
          title: "Verify",
          detail: "From PC1, PC2 and PC3 ping 192.0.2.50.",
          check: c.all(c.reaches("pc1", "192.0.2.50"), c.reaches("pc2", "192.0.2.50"), c.reaches("pc3", "192.0.2.50")),
          do: [...on("pc1", "ping 192.0.2.50"), ...on("pc2", "ping 192.0.2.50"), ...on("pc3", "ping 192.0.2.50")],
        },
      ],
    },
  },

  /* ---------- 3. Dynamic NAT pool, then overload ---------- */
  {
    ...base,
    id: "p-nat-pool",
    topic: "Services",
    devices: devices(),
    build: {
      title: "NAT practice: a pool that runs out",
      difficulty: "Medium",
      minutes: 20,
      summary: "Dynamic NAT from a pool of two public addresses: watch the third PC fail when the pool is used up, then fix it with overload.",
      scenario: `The ISP gave the company 198.51.100.0/28, and the plan is to translate the LAN to 198.51.100.1 and .2. With three PCs and two addresses, see what happens, then make it work for everyone. ${PLAN}`,
      flagWord: "nat_pool",
      tasks: [
        {
          title: "Interfaces and ACL",
          detail: "Gi0/0 outside, Gi0/1 inside. Standard ACL 1 permits 192.168.1.0 0.0.0.255.",
          check: c.all(c.natRole("r1", G0, "outside"), c.natRole("r1", G1, "inside"), c.aclHasLine("r1", "1", "permit 192.168.1.0 0.0.0.255")),
          do: on("r1", "interface g0/0", "ip nat outside", "interface g0/1", "ip nat inside", "exit", "access-list 1 permit 192.168.1.0 0.0.0.255"),
        },
        {
          title: "The pool",
          detail: "ip nat pool PUBLIC 198.51.100.1 198.51.100.2 netmask 255.255.255.240, then ip nat inside source list 1 pool PUBLIC (no overload yet).",
          check: c.all(c.natPoolIs("r1", "PUBLIC", "198.51.100.1", "198.51.100.2"), c.ran("r1", /^ip nat inside source list 1 pool public$/i)),
          do: on("r1", "ip nat pool PUBLIC 198.51.100.1 198.51.100.2 netmask 255.255.255.240", "ip nat inside source list 1 pool PUBLIC"),
        },
        {
          title: "Run out of addresses",
          detail: "Ping 192.0.2.50 from PC1, then PC2 (both work, each gets its own address), then PC3: it fails, because each inside host holds a pool address one-to-one and none is left. Look at show ip nat translations.",
          check: c.all(c.ran("pc3", /^ping 192\.0\.2\.50/), c.ran("r1", /^show ip nat translations/)),
          do: [...on("pc1", "ping 192.0.2.50"), ...on("pc2", "ping 192.0.2.50"), ...on("pc3", "ping 192.0.2.50"), ...on("r1", "show ip nat translations")],
        },
        {
          title: "Overload the pool",
          detail: "Replace the rule with ip nat inside source list 1 pool PUBLIC overload (clear ip nat translation * first; IOS won't change a rule that's in use).",
          check: c.all(c.natPoolRule("r1", "PUBLIC", true), c.reaches("pc3", "192.0.2.50")),
          do: on("r1", "clear ip nat translation *", "no ip nat inside source list 1 pool PUBLIC", "ip nat inside source list 1 pool PUBLIC overload"),
        },
        {
          title: "Verify",
          detail: "From PC1, PC2 and PC3 ping 192.0.2.50. They now share 198.51.100.1.",
          check: c.all(c.reaches("pc1", "192.0.2.50"), c.reaches("pc2", "192.0.2.50"), c.reaches("pc3", "192.0.2.50")),
          do: [...on("pc1", "ping 192.0.2.50"), ...on("pc2", "ping 192.0.2.50"), ...on("pc3", "ping 192.0.2.50")],
        },
      ],
    },
    fix: {
      title: "NAT troubleshooting: the pool nobody comes back to",
      difficulty: "Medium",
      minutes: 20,
      summary: "A NAT pool outside the block the ISP routes back, and a rule that lost its overload.",
      scenario: `The LAN should be translated to the pool PUBLIC (198.51.100.1 and .2, overloaded). Translations appear in the table, but replies never arrive, and the helpdesk says that before that broke, only two PCs at a time could get out. ${PLAN}`,
      flagWord: "nat_pool_fixed",
      faults: [
        { device: "r1", find: "ip nat pool PUBLIC 198.51.100.1 198.51.100.2 netmask 255.255.255.240", with: ["ip nat pool PUBLIC 198.51.100.17 198.51.100.18 netmask 255.255.255.240"] },
        { device: "r1", find: "ip nat inside source list 1 pool PUBLIC overload", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "From PC1 ping 192.0.2.50, then on R1 show ip nat translations and show running-config | include nat.",
          check: c.all(c.ran("r1", /^show ip nat translations/), c.ran("r1", /^show running-config/)),
          do: [...on("pc1", "ping 192.0.2.50"), ...on("r1", "show ip nat translations", "show running-config | include nat")],
        },
        {
          title: "Replies have nowhere to go",
          detail: "The ISP only routes 198.51.100.0 to .15 back to you. Put the pool back on .1 and .2.",
          check: c.natPoolIs("r1", "PUBLIC", "198.51.100.1", "198.51.100.2"),
          do: on("r1", "clear ip nat translation *", "no ip nat inside source list 1 pool PUBLIC", "no ip nat pool PUBLIC", "ip nat pool PUBLIC 198.51.100.1 198.51.100.2 netmask 255.255.255.240"),
        },
        {
          title: "Only two at a time",
          detail: "Without overload each PC holds a whole pool address. Overload the pool.",
          check: c.natPoolRule("r1", "PUBLIC", true),
          do: on("r1", "ip nat inside source list 1 pool PUBLIC overload"),
        },
        {
          title: "Verify",
          detail: "From PC1, PC2 and PC3 ping 192.0.2.50.",
          check: c.all(c.reaches("pc1", "192.0.2.50"), c.reaches("pc2", "192.0.2.50"), c.reaches("pc3", "192.0.2.50")),
          do: [...on("pc1", "ping 192.0.2.50"), ...on("pc2", "ping 192.0.2.50"), ...on("pc3", "ping 192.0.2.50")],
        },
      ],
    },
  },

  /* ---------- 4. Port forwarding ---------- */
  {
    ...base,
    id: "p-nat-portfwd",
    topic: "Services",
    devices: devices(),
    build: {
      title: "NAT practice: two servers behind one address (port forwarding)",
      difficulty: "Medium",
      minutes: 20,
      summary: "Static PAT: forward port 80 on R1's own outside address to the web server and port 8080 to the camera recorder.",
      scenario: `The company has only R1's address, 203.0.113.2. From the internet, http://203.0.113.2 must reach WEB (172.16.1.10, port 80), and http://203.0.113.2:8080 must reach the camera recorder CAM (172.16.1.20, port 80). ${PLAN}`,
      flagWord: "port_forward",
      tasks: [
        {
          title: "Inside and outside",
          detail: "Gi0/0 outside, Gi0/2 (DMZ) inside.",
          check: c.all(c.natRole("r1", G0, "outside"), c.natRole("r1", G2, "inside")),
          do: on("r1", "interface g0/0", "ip nat outside", "interface g0/2", "ip nat inside"),
        },
        {
          title: "Forward port 80 to WEB",
          detail: "ip nat inside source static tcp 172.16.1.10 80 interface g0/0 80. Only TCP port 80 is forwarded; the router keeps the address for everything else.",
          check: c.natPortForward("r1", "tcp", "172.16.1.10", 80, 80, { iface: G0 }),
          do: on("r1", "ip nat inside source static tcp 172.16.1.10 80 interface g0/0 80"),
        },
        {
          title: "Forward port 8080 to CAM",
          detail: "ip nat inside source static tcp 172.16.1.20 80 interface g0/0 8080: outside port 8080 becomes port 80 on the camera recorder.",
          check: c.natPortForward("r1", "tcp", "172.16.1.20", 80, 8080, { iface: G0 }),
          do: on("r1", "ip nat inside source static tcp 172.16.1.20 80 interface g0/0 8080"),
        },
        {
          title: "Verify",
          detail: "From REMOTE: curl http://203.0.113.2 (WEB answers) and curl http://203.0.113.2:8080 (CAM answers). R1 still answers its own ping: ping 203.0.113.2 from REMOTE.",
          check: c.all(c.portReaches("remote", "203.0.113.2", 80), c.portReaches("remote", "203.0.113.2", 8080), c.reaches("remote", "203.0.113.2")),
          do: on("remote", "curl http://203.0.113.2", "curl http://203.0.113.2:8080", "ping 203.0.113.2"),
        },
      ],
    },
    fix: {
      title: "NAT troubleshooting: nothing answers on the public address",
      difficulty: "Medium",
      minutes: 20,
      summary: "Port forwarding with a missing outside interface and a forward to a port the server doesn't listen on.",
      scenario: `From the internet, http://203.0.113.2 should open WEB (172.16.1.10) and http://203.0.113.2:8080 the camera recorder CAM (172.16.1.20), whose web page is on port 80. Nothing answers at all right now, and before yesterday port 8080 was refused even when the website worked. ${PLAN}`,
      flagWord: "port_forward_fixed",
      faults: [
        { device: "r1", find: "ip nat outside", with: [] },
        { device: "r1", find: "ip nat inside source static tcp 172.16.1.20 80 interface g0/0 8080", with: ["ip nat inside source static tcp 172.16.1.20 8080 interface g0/0 8080"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "On R1 run show ip nat translations and show ip nat statistics.",
          check: c.all(c.ran("r1", /^show ip nat translations/), c.ran("r1", /^show ip nat statistics/)),
          do: on("r1", "show ip nat translations", "show ip nat statistics"),
        },
        {
          title: "Nothing is translated",
          detail: "Traffic from the internet must arrive on an outside interface to be translated. Which interface isn't marked?",
          check: c.all(c.natRole("r1", G0, "outside"), c.portReaches("remote", "203.0.113.2", 80)),
          do: on("r1", "interface g0/0", "ip nat outside"),
        },
        {
          title: "Port 8080 is refused",
          detail: "The forward sends outside port 8080 to port 8080 on CAM, but CAM's web page is on port 80. Fix the inside port.",
          check: c.all(c.natPortForward("r1", "tcp", "172.16.1.20", 80, 8080, { iface: G0 }), c.not(c.natPortForward("r1", "tcp", "172.16.1.20", 8080, 8080))),
          do: on("r1", "no ip nat inside source static tcp 172.16.1.20 8080 interface g0/0 8080", "ip nat inside source static tcp 172.16.1.20 80 interface g0/0 8080"),
        },
        {
          title: "Verify",
          detail: "From REMOTE curl http://203.0.113.2 and http://203.0.113.2:8080 (the page title shows which server answered).",
          check: c.all(c.portReaches("remote", "203.0.113.2", 80), c.portReaches("remote", "203.0.113.2", 8080)),
          do: on("remote", "curl http://203.0.113.2", "curl http://203.0.113.2:8080"),
        },
      ],
    },
  },

  /* ---------- 5. Static NAT for the DMZ and PAT for the LAN ---------- */
  {
    ...base,
    id: "p-nat-dmz-lan",
    topic: "Services",
    devices: devices(),
    build: {
      title: "NAT practice: static for the DMZ, PAT for the LAN",
      difficulty: "Medium",
      minutes: 20,
      summary: "Two kinds of NAT on one router: a one-to-one mapping for a DMZ server and overload for the LAN, using ACL 10. No routes to add.",
      scenario: `WEB in the DMZ needs its own public address, 203.0.113.4, both ways. Every LAN PC should share R1's Gi0/0 address. Use access list number 10 for the NAT ACL, and don't add any routes: R1's default route is enough. ${PLAN}`,
      flagWord: "dmz_and_lan",
      tasks: [
        {
          title: "Inside and outside",
          detail: "Gi0/0 outside; Gi0/1 (LAN) and Gi0/2 (DMZ) both inside.",
          check: c.all(c.natRole("r1", G0, "outside"), c.natRole("r1", G1, "inside"), c.natRole("r1", G2, "inside")),
          do: on("r1", "interface g0/0", "ip nat outside", "interface g0/1", "ip nat inside", "interface g0/2", "ip nat inside"),
        },
        {
          title: "Static NAT for WEB",
          detail: "Map 172.16.1.10 to 203.0.113.4.",
          check: c.natStatic("r1", "172.16.1.10", "203.0.113.4"),
          do: on("r1", "ip nat inside source static 172.16.1.10 203.0.113.4"),
        },
        {
          title: "PAT for the LAN",
          detail: "access-list 10 permit 192.168.1.0 0.0.0.255, then ip nat inside source list 10 interface g0/0 overload.",
          check: c.all(c.aclHasLine("r1", "10", "permit 192.168.1.0 0.0.0.255"), c.natInterfaceRule("r1", "10", G0, true)),
          do: on("r1", "access-list 10 permit 192.168.1.0 0.0.0.255", "ip nat inside source list 10 interface g0/0 overload"),
        },
        {
          title: "Verify from the hosts",
          detail: "Ping 192.0.2.50 from WEB and from PC1. (Ping from the hosts, not from R1: R1's own pings use its own address and aren't translated by these rules.) From REMOTE, curl http://203.0.113.4.",
          check: c.all(c.reaches("web", "192.0.2.50"), c.reaches("pc1", "192.0.2.50"), c.portReaches("remote", "203.0.113.4", 80)),
          do: [...on("web", "ping 192.0.2.50"), ...on("pc1", "ping 192.0.2.50"), ...on("remote", "curl http://203.0.113.4")],
        },
      ],
    },
    fix: {
      title: "NAT troubleshooting: the DMZ is stuck inside",
      difficulty: "Medium",
      minutes: 20,
      summary: "Static NAT plus PAT with three faults: the DMZ interface isn't inside, ACL 10 matches the DMZ instead of the LAN and the static mapping has a typo.",
      scenario: `WEB should be published as 203.0.113.4 and LAN PCs should share R1's Gi0/0 address through ACL 10. WEB can't reach the internet, the internet can't reach WEB and the LAN is offline too. Don't add routes. ${PLAN}`,
      flagWord: "dmz_and_lan_fixed",
      faults: [
        { device: "r1", after: "interface g0/2", find: "ip nat inside", with: [] },
        { device: "r1", find: "access-list 10 permit 192.168.1.0 0.0.0.255", with: ["access-list 10 permit 172.16.1.0 0.0.0.255"] },
        { device: "r1", find: "ip nat inside source static 172.16.1.10 203.0.113.4", with: ["ip nat inside source static 172.16.1.10 203.0.113.40"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "On R1: show ip nat statistics, show ip nat translations and show access-lists.",
          check: c.all(c.ran("r1", /^show ip nat statistics/), c.ran("r1", /^show (ip )?access-lists/)),
          do: on("r1", "show ip nat statistics", "show ip nat translations", "show access-lists"),
        },
        {
          title: "WEB is never translated",
          detail: "Its interface isn't marked for NAT. Fix it.",
          check: c.natRole("r1", G2, "inside"),
          do: on("r1", "interface g0/2", "ip nat inside"),
        },
        {
          title: "Wrong public address",
          detail: "The static mapping uses an address outside your /29. It should be 203.0.113.4.",
          check: c.all(c.natStatic("r1", "172.16.1.10", "203.0.113.4"), c.portReaches("remote", "203.0.113.4", 80)),
          do: on("r1", "no ip nat inside source static 172.16.1.10 203.0.113.40", "ip nat inside source static 172.16.1.10 203.0.113.4"),
        },
        {
          title: "The LAN isn't in ACL 10",
          detail: "ACL 10 matches the DMZ (already covered by the static mapping) instead of the LAN.",
          check: c.all(c.aclHasLine("r1", "10", "permit 192.168.1.0 0.0.0.255"), c.reaches("pc1", "192.0.2.50")),
          do: on("r1", "no access-list 10", "access-list 10 permit 192.168.1.0 0.0.0.255"),
        },
        {
          title: "Verify from the hosts",
          detail: "Ping 192.0.2.50 from WEB and PC2, and curl http://203.0.113.4 from REMOTE.",
          check: c.all(c.reaches("web", "192.0.2.50"), c.reaches("pc2", "192.0.2.50"), c.portReaches("remote", "203.0.113.4", 80)),
          do: [...on("web", "ping 192.0.2.50"), ...on("pc2", "ping 192.0.2.50"), ...on("remote", "curl http://203.0.113.4")],
        },
      ],
    },
  },

  /* ---------- 6. NAT and an outside ACL ---------- */
  {
    ...base,
    id: "p-nat-acl",
    topic: "Services",
    devices: devices([
      "interface gigabitethernet0/0",
      "ip nat outside",
      "interface gigabitethernet0/1",
      "ip nat inside",
      "interface gigabitethernet0/2",
      "ip nat inside",
      "exit",
      "ip nat inside source static 172.16.1.10 203.0.113.5",
      "access-list 1 permit 192.168.1.0 0.0.0.255",
      "ip nat inside source list 1 interface gigabitethernet0/0 overload",
    ]),
    build: {
      title: "NAT practice: a firewall ACL in front of NAT",
      difficulty: "Hard",
      minutes: 25,
      summary: "Filter what the internet may send in, on the outside interface, where packets still carry their public (inside global) addresses.",
      scenario: `NAT already works: WEB is published as 203.0.113.5 and the LAN overloads R1's address. Now lock the front door: from the internet only HTTP and HTTPS to WEB may start a connection, while replies to anything the company started (web, pings) still come back. ${PLAN}`,
      flagWord: "nat_firewall",
      tasks: [
        {
          title: "Allow the web server",
          detail: "On R1, extended ACL OUTSIDE-IN: permit tcp any host 203.0.113.5 eq www and eq 443. An inbound ACL on the outside interface is checked before NAT, so it must name the public address, not 172.16.1.10.",
          check: c.all(c.aclHasLine("r1", "OUTSIDE-IN", "permit tcp any host 203.0.113.5 eq www"), c.aclHasLine("r1", "OUTSIDE-IN", "permit tcp any host 203.0.113.5 eq https")),
          do: on("r1", "ip access-list extended OUTSIDE-IN", "permit tcp any host 203.0.113.5 eq www", "permit tcp any host 203.0.113.5 eq 443"),
        },
        {
          title: "Let replies back in",
          detail: "Add permit tcp any any established and permit icmp any any echo-reply. Everything else hits the implicit deny.",
          check: c.all(c.aclHasLine("r1", "OUTSIDE-IN", "permit tcp any any established"), c.aclHasLine("r1", "OUTSIDE-IN", "permit icmp any any echo-reply")),
          do: on("r1", "ip access-list extended OUTSIDE-IN", "permit tcp any any established", "permit icmp any any echo-reply"),
        },
        {
          title: "Apply it",
          detail: "Inbound on Gi0/0.",
          check: c.all(c.aclApplied("r1", G0, "in", "OUTSIDE-IN"), c.blocked("remote", "203.0.113.5")),
          do: on("r1", "interface g0/0", "ip access-group OUTSIDE-IN in"),
        },
        {
          title: "Verify",
          detail: "REMOTE: curl http://203.0.113.5 (works), ping 203.0.113.5 (blocked). PC1: ping 192.0.2.50 and curl http://192.0.2.50 (both work, thanks to echo-reply and established).",
          check: c.all(c.portReaches("remote", "203.0.113.5", 80), c.blocked("remote", "203.0.113.5"), c.reaches("pc1", "192.0.2.50"), c.portReaches("pc1", "192.0.2.50", 80)),
          do: [...on("remote", "curl http://203.0.113.5", "ping 203.0.113.5"), ...on("pc1", "ping 192.0.2.50", "curl http://192.0.2.50")],
        },
      ],
    },
    fix: {
      title: "NAT troubleshooting: the firewall that blocks the website",
      difficulty: "Hard",
      minutes: 25,
      summary: "An outside ACL that names the server's private address and forgot return traffic.",
      scenario: `OUTSIDE-IN on R1 Gi0/0 should let the internet reach WEB (published as 203.0.113.5) on HTTP and HTTPS and let replies to the company's own traffic back in. The website is unreachable from outside, and LAN users can ping out but can't browse. ${PLAN}`,
      flagWord: "nat_firewall_fixed",
      faults: [
        { device: "r1", find: "permit tcp any host 203.0.113.5 eq www", with: ["permit tcp any host 172.16.1.10 eq www"] },
        { device: "r1", find: "permit tcp any host 203.0.113.5 eq 443", with: ["permit tcp any host 172.16.1.10 eq 443"] },
        { device: "r1", find: "permit tcp any any established", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "From REMOTE curl http://203.0.113.5, then show access-lists OUTSIDE-IN on R1. Which line counts the matches?",
          check: c.all(c.ran("remote", /^curl/), c.ran("r1", /^show (ip )?access-lists/)),
          do: [...on("remote", "curl http://203.0.113.5"), ...on("r1", "show access-lists OUTSIDE-IN")],
        },
        {
          title: "The website is blocked",
          detail: "On the outside interface, packets still carry the public address when the ACL checks them. Fix both web lines.",
          check: c.all(c.aclHasLine("r1", "OUTSIDE-IN", "permit tcp any host 203.0.113.5 eq www"), c.aclHasLine("r1", "OUTSIDE-IN", "permit tcp any host 203.0.113.5 eq https"), c.portReaches("remote", "203.0.113.5", 80)),
          do: on(
            "r1",
            "ip access-list extended OUTSIDE-IN",
            "no permit tcp any host 172.16.1.10 eq www",
            "no permit tcp any host 172.16.1.10 eq 443",
            "permit tcp any host 203.0.113.5 eq www",
            "permit tcp any host 203.0.113.5 eq 443"
          ),
        },
        {
          title: "Users can't browse",
          detail: "Web replies to the LAN are TCP packets the ACL never permits. Add the line that matches replies.",
          check: c.all(c.aclHasLine("r1", "OUTSIDE-IN", "permit tcp any any established"), c.portReaches("pc1", "192.0.2.50", 80)),
          do: on("r1", "ip access-list extended OUTSIDE-IN", "permit tcp any any established"),
        },
        {
          title: "Verify",
          detail: "REMOTE: curl http://203.0.113.5 (works), ping 203.0.113.5 (blocked). PC1: curl http://192.0.2.50 (works).",
          check: c.all(c.portReaches("remote", "203.0.113.5", 80), c.blocked("remote", "203.0.113.5"), c.portReaches("pc1", "192.0.2.50", 80)),
          do: [...on("remote", "curl http://203.0.113.5", "ping 203.0.113.5"), ...on("pc1", "curl http://192.0.2.50")],
        },
      ],
    },
  },
];

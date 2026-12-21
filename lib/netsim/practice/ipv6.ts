import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, dev, ifc, on, pc, type Practice } from "./kit";

/*
 * IPv6 practice on a line of three routers (2001:db8:1::/48):
 *
 *   PC1 ── R1 ──2001:db8:1:12::/64── R2 ──2001:db8:1:23::/64── R3 ── PC3
 *   2001:db8:1:1::/64                                       2001:db8:1:3::/64
 */

const v4 = {
  r1: [...ifc("gigabitethernet0/0", "10.1.12.1", MASK30), ...ifc("gigabitethernet0/1", "192.168.1.1", MASK24), "exit"],
  r2: [...ifc("gigabitethernet0/0", "10.1.12.2", MASK30), ...ifc("gigabitethernet0/1", "10.1.23.1", MASK30), "exit"],
  r3: [...ifc("gigabitethernet0/0", "10.1.23.2", MASK30), ...ifc("gigabitethernet0/1", "192.168.3.1", MASK24), "exit"],
};
/** IPv6-only interfaces (the OSPFv3 lab): no IPv4 anywhere on the routers. */
const v6only = {
  r1: ["ipv6 unicast-routing", "interface gigabitethernet0/0", "ipv6 address 2001:db8:1:12::1/64", "no shutdown", "interface gigabitethernet0/1", "ipv6 address 2001:db8:1:1::1/64", "no shutdown", "exit"],
  r2: ["ipv6 unicast-routing", "interface gigabitethernet0/0", "ipv6 address 2001:db8:1:12::2/64", "no shutdown", "interface gigabitethernet0/1", "ipv6 address 2001:db8:1:23::1/64", "no shutdown", "exit"],
  r3: ["ipv6 unicast-routing", "interface gigabitethernet0/0", "ipv6 address 2001:db8:1:23::2/64", "no shutdown", "interface gigabitethernet0/1", "ipv6 address 2001:db8:1:3::1/64", "no shutdown", "exit"],
};

const PLAN =
  "Network. R1 Gi0/1 is LAN 2001:db8:1:1::/64 (PC1), R1 Gi0/0 to R2 Gi0/0 is 2001:db8:1:12::/64, R2 Gi0/1 to R3 Gi0/0 is 2001:db8:1:23::/64 and R3 Gi0/1 is LAN 2001:db8:1:3::/64 (PC3). On each link the lower-numbered router is ::1 and the other ::2; on the LANs the router is ::1. The PCs get their IPv6 addresses by SLAAC from the router's advertisements.";

const devices = (r: { r1?: string[]; r2?: string[]; r3?: string[] } = {}, only6 = false): LabDeviceSpec[] => [
  pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
  pc("pc3", "PC3", "192.168.3.10", "192.168.3.1"),
  dev("r1", "R1", "2911", [...(only6 ? v6only.r1 : v4.r1), ...(r.r1 ?? [])]),
  dev("r2", "R2", "2911", [...(only6 ? v6only.r2 : v4.r2), ...(r.r2 ?? [])]),
  dev("r3", "R3", "2911", [...(only6 ? v6only.r3 : v4.r3), ...(r.r3 ?? [])]),
];
const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/0", "r2", "GigabitEthernet0/0"],
  ["r2", "GigabitEthernet0/1", "r3", "GigabitEthernet0/0"],
  ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/1"],
  ["pc3", "FastEthernet0", "r3", "GigabitEthernet0/1"],
];
const base = { student: ["r1", "r2", "r3"], links, start: "r1" };
const G0 = "GigabitEthernet0/0";
const G1 = "GigabitEthernet0/1";

const ADDR = {
  r1: ["ipv6 unicast-routing", "interface g0/0", "ipv6 address 2001:db8:1:12::1/64", "interface g0/1", "ipv6 address 2001:db8:1:1::1/64", "exit"],
  r2: ["ipv6 unicast-routing", "interface g0/0", "ipv6 address 2001:db8:1:12::2/64", "interface g0/1", "ipv6 address 2001:db8:1:23::1/64", "exit"],
  r3: ["ipv6 unicast-routing", "interface g0/0", "ipv6 address 2001:db8:1:23::2/64", "interface g0/1", "ipv6 address 2001:db8:1:3::1/64", "exit"],
};

export const IPV6_PRACTICE: Practice[] = [
  /* ---------- 1. Addresses and static routes ---------- */
  {
    ...base,
    id: "p-ipv6-static",
    topic: "Routing",
    devices: devices(),
    build: {
      title: "IPv6 practice: addresses and static routes",
      difficulty: "Easy",
      minutes: 20,
      summary: "Turn on IPv6 routing, address every interface, let the PCs autoconfigure, and add IPv6 static and default routes.",
      scenario: `The network runs IPv4 today. Add IPv6 alongside it, with static routes, so PC1 and PC3 can reach each other over IPv6. ${PLAN}`,
      flagWord: "ipv6_static",
      tasks: [
        {
          title: "Routing and addresses",
          detail: "On each router: ipv6 unicast-routing (without it a router won't forward IPv6 or send router advertisements), then the ipv6 address on each interface from the plan.",
          check: c.all(c.ipv6Routing("r1"), c.ipv6Routing("r2"), c.ipv6Routing("r3"), c.ipv6Addr("r1", G1, "2001:db8:1:1::1", 64), c.ipv6Addr("r2", G1, "2001:db8:1:23::1", 64), c.ipv6Addr("r3", G1, "2001:db8:1:3::1", 64)),
          do: [...on("r1", ...ADDR.r1), ...on("r2", ...ADDR.r2), ...on("r3", ...ADDR.r3)],
        },
        {
          title: "SLAAC on the PCs",
          detail: "ipconfig on PC1: it built an address in 2001:db8:1:1::/64 from R1's router advertisement, with R1's link-local address as its default gateway.",
          check: c.all(c.ran("pc1", /^ipconfig/), c.reaches6Ip("pc1", "2001:db8:1:1::1")),
          do: on("pc1", "ipconfig", "ping 2001:db8:1:1::1"),
        },
        {
          title: "Static routes",
          detail: "R1: ipv6 route 2001:db8:1:3::/64 2001:db8:1:12::2. R2: routes to both LANs (2001:db8:1:1::/64 via 2001:db8:1:12::1 and 2001:db8:1:3::/64 via 2001:db8:1:23::2). R3 is a stub: ipv6 route ::/0 2001:db8:1:23::1.",
          check: c.all(c.ipv6Route("r1", "2001:db8:1:3::", 64, "2001:db8:1:12::2"), c.ipv6Route("r2", "2001:db8:1:1::", 64, "2001:db8:1:12::1"), c.ipv6Route("r3", "::", 0, "2001:db8:1:23::1"), c.reaches6Ip("pc1", "2001:db8:1:3::1")),
          do: [
            ...on("r1", "ipv6 route 2001:db8:1:3::/64 2001:db8:1:12::2"),
            ...on("r2", "ipv6 route 2001:db8:1:1::/64 2001:db8:1:12::1", "ipv6 route 2001:db8:1:3::/64 2001:db8:1:23::2"),
            ...on("r3", "ipv6 route ::/0 2001:db8:1:23::1"),
          ],
        },
        {
          title: "Verify",
          detail: "show ipv6 route on R2 (two S routes), then PC1 pings PC3's LAN gateway 2001:db8:1:3::1 and PC3 pings 2001:db8:1:1::1.",
          check: c.all(c.ran("r2", /^show ipv6 route/), c.reaches6Ip("pc1", "2001:db8:1:3::1"), c.reaches6Ip("pc3", "2001:db8:1:1::1")),
          do: [...on("r2", "show ipv6 route"), ...on("pc1", "ping 2001:db8:1:3::1"), ...on("pc3", "ping 2001:db8:1:1::1")],
        },
      ],
    },
    fix: {
      title: "IPv6 troubleshooting: half the path forgets IPv6",
      difficulty: "Easy",
      minutes: 15,
      summary: "A router that isn't forwarding IPv6, a next hop that doesn't exist and a stub with no way out.",
      scenario: `PC1 and PC3 should reach each other over IPv6 with static routes (R3 uses a default). Neither can reach the other side. ${PLAN}`,
      flagWord: "ipv6_static_fixed",
      faults: [
        { device: "r2", find: "ipv6 unicast-routing", with: [] },
        { device: "r1", find: "ipv6 route 2001:db8:1:3::/64 2001:db8:1:12::2", with: ["ipv6 route 2001:db8:1:3::/64 2001:db8:1:12::3"] },
        { device: "r3", find: "ipv6 route ::/0 2001:db8:1:23::1", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ipv6 route and show ipv6 interface brief on all three routers.",
          check: c.all(c.ran("r1", /^show ipv6 route/), c.ran("r2", /^show ipv6/), c.ran("r3", /^show ipv6 route/)),
          do: [...on("r1", "show ipv6 route"), ...on("r2", "show ipv6 interface brief", "show ipv6 route"), ...on("r3", "show ipv6 route")],
        },
        {
          title: "R2 drops IPv6",
          detail: "R2 has addresses and routes but isn't acting as an IPv6 router.",
          check: c.ipv6Routing("r2"),
          do: on("r2", "ipv6 unicast-routing"),
        },
        {
          title: "R1's next hop",
          detail: "R1's route to PC3's LAN points at an address nobody has.",
          check: c.ipv6Route("r1", "2001:db8:1:3::", 64, "2001:db8:1:12::2"),
          do: on("r1", "no ipv6 route 2001:db8:1:3::/64 2001:db8:1:12::3", "ipv6 route 2001:db8:1:3::/64 2001:db8:1:12::2"),
        },
        {
          title: "R3 has no way out",
          detail: "R3 only knows its own networks.",
          check: c.all(c.ipv6Route("r3", "::", 0, "2001:db8:1:23::1"), c.reaches6Ip("pc3", "2001:db8:1:1::1")),
          do: on("r3", "ipv6 route ::/0 2001:db8:1:23::1"),
        },
        {
          title: "Verify",
          detail: "PC1 pings 2001:db8:1:3::1 and PC3 pings 2001:db8:1:1::1.",
          check: c.all(c.reaches6Ip("pc1", "2001:db8:1:3::1"), c.reaches6Ip("pc3", "2001:db8:1:1::1")),
          do: [...on("pc1", "ping 2001:db8:1:3::1"), ...on("pc3", "ping 2001:db8:1:1::1")],
        },
      ],
    },
  },

  /* ---------- 2. EUI-64 and link-local next hops ---------- */
  {
    ...base,
    id: "p-ipv6-linklocal",
    topic: "Routing",
    devices: devices({ r1: ["ipv6 unicast-routing"], r2: ["ipv6 unicast-routing"], r3: ["ipv6 unicast-routing"] }),
    build: {
      title: "IPv6 practice: EUI-64 and link-local next hops",
      difficulty: "Medium",
      minutes: 25,
      summary: "Build interface IDs with EUI-64, set easy-to-read link-local addresses, and write static routes that use a link-local next hop and an exit interface.",
      scenario: `This time the routers' global addresses come from EUI-64, so nobody knows them by heart. Give every router interface a readable link-local address instead (R1 fe80::1, R2 fe80::2, R3 fe80::3 on all their interfaces) and point the static routes at those. IPv6 routing is already on. ${PLAN}`,
      flagWord: "ipv6_linklocal",
      tasks: [
        {
          title: "EUI-64 global addresses",
          detail: "On every router interface: ipv6 address <prefix>/64 eui-64 (for example ipv6 address 2001:db8:1:12::/64 eui-64 on R1 Gi0/0). show ipv6 interface brief shows the interface ID built from the MAC, with FFFE in the middle and the 7th bit flipped.",
          check: c.all(c.ipv6Addr("r1", G0, "2001:db8:1:12::", 64, true), c.ipv6Addr("r2", G1, "2001:db8:1:23::", 64, true), c.ipv6Addr("r3", G1, "2001:db8:1:3::", 64, true)),
          do: [
            ...on("r1", "interface g0/0", "ipv6 address 2001:db8:1:12::/64 eui-64", "interface g0/1", "ipv6 address 2001:db8:1:1::/64 eui-64"),
            ...on("r2", "interface g0/0", "ipv6 address 2001:db8:1:12::/64 eui-64", "interface g0/1", "ipv6 address 2001:db8:1:23::/64 eui-64"),
            ...on("r3", "interface g0/0", "ipv6 address 2001:db8:1:23::/64 eui-64", "interface g0/1", "ipv6 address 2001:db8:1:3::/64 eui-64"),
          ],
        },
        {
          title: "Readable link-local addresses",
          detail: "ipv6 address fe80::1 link-local on both R1 interfaces, fe80::2 on R2's and fe80::3 on R3's. The same link-local can be reused on every interface: it only has to be unique on its link.",
          check: c.all(c.ipv6LinkLocal("r1", G0, "fe80::1"), c.ipv6LinkLocal("r2", G0, "fe80::2"), c.ipv6LinkLocal("r2", G1, "fe80::2"), c.ipv6LinkLocal("r3", G0, "fe80::3")),
          do: [
            ...on("r1", "interface g0/0", "ipv6 address fe80::1 link-local", "interface g0/1", "ipv6 address fe80::1 link-local"),
            ...on("r2", "interface g0/0", "ipv6 address fe80::2 link-local", "interface g0/1", "ipv6 address fe80::2 link-local"),
            ...on("r3", "interface g0/0", "ipv6 address fe80::3 link-local", "interface g0/1", "ipv6 address fe80::3 link-local"),
          ],
        },
        {
          title: "Routes via link-local",
          detail: "A link-local next hop exists on every link, so the route needs the exit interface too: on R1 ipv6 route 2001:db8:1:3::/64 g0/0 fe80::2. R2: routes to both LANs via fe80::1 out g0/0 and fe80::3 out g0/1. R3: ipv6 route ::/0 g0/0 fe80::2.",
          check: c.all(c.ipv6Route("r1", "2001:db8:1:3::", 64, "fe80::2"), c.ipv6Route("r2", "2001:db8:1:1::", 64, "fe80::1"), c.ipv6Route("r3", "::", 0, "fe80::2")),
          do: [
            ...on("r1", "ipv6 route 2001:db8:1:3::/64 g0/0 fe80::2"),
            ...on("r2", "ipv6 route 2001:db8:1:1::/64 g0/0 fe80::1", "ipv6 route 2001:db8:1:3::/64 g0/1 fe80::3"),
            ...on("r3", "ipv6 route ::/0 g0/0 fe80::2"),
          ],
        },
        {
          title: "Verify",
          detail: "PC1 pings PC3's SLAAC address (ipconfig on PC3 shows it).",
          check: c.reaches6("pc1", "pc3"),
          do: [...on("pc3", "ipconfig"), ...on("pc1", "ping {ipv6:pc3}")],
        },
      ],
    },
    fix: {
      title: "IPv6 troubleshooting: next hops on the wrong link",
      difficulty: "Medium",
      minutes: 20,
      summary: "Link-local next hops that point at the wrong router or the wrong exit interface.",
      scenario: `Static routes should use link-local next hops (R1 fe80::1, R2 fe80::2, R3 fe80::3). PC1 can't reach PC3. ${PLAN}`,
      flagWord: "ipv6_linklocal_fixed",
      faults: [
        { device: "r1", find: "ipv6 route 2001:db8:1:3::/64 g0/0 fe80::2", with: ["ipv6 route 2001:db8:1:3::/64 g0/0 fe80::3"] },
        { device: "r2", find: "ipv6 route 2001:db8:1:3::/64 g0/1 fe80::3", with: ["ipv6 route 2001:db8:1:3::/64 g0/0 fe80::3"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ipv6 route static and show ipv6 neighbors on R1 and R2.",
          check: c.all(c.ran("r1", /^show ipv6 route/), c.ran("r2", /^show ipv6 route/)),
          do: [...on("r1", "show ipv6 route static", "show ipv6 neighbors"), ...on("r2", "show ipv6 route static", "show ipv6 neighbors")],
        },
        {
          title: "R1 asks the wrong neighbor",
          detail: "R3 isn't on R1's Gi0/0 link; R2 is.",
          check: c.ipv6Route("r1", "2001:db8:1:3::", 64, "fe80::2"),
          do: on("r1", "no ipv6 route 2001:db8:1:3::/64 g0/0 fe80::3", "ipv6 route 2001:db8:1:3::/64 g0/0 fe80::2"),
        },
        {
          title: "R2 uses the wrong exit",
          detail: "fe80::3 is reachable on Gi0/1, not Gi0/0.",
          check: c.all(c.ipv6Route("r2", "2001:db8:1:3::", 64, "fe80::3"), c.reaches6("pc1", "pc3")),
          do: on("r2", "no ipv6 route 2001:db8:1:3::/64 g0/0 fe80::3", "ipv6 route 2001:db8:1:3::/64 g0/1 fe80::3"),
        },
        {
          title: "Verify",
          detail: "PC1 pings PC3's IPv6 address.",
          check: c.reaches6("pc1", "pc3"),
          do: on("pc1", "ping {ipv6:pc3}"),
        },
      ],
    },
  },

  /* ---------- 3. OSPFv3 ---------- */
  {
    ...base,
    id: "p-ipv6-ospfv3",
    topic: "Routing",
    devices: devices({}, true),
    build: {
      title: "IPv6 practice: OSPFv3 on IPv6-only routers",
      difficulty: "Medium",
      minutes: 20,
      summary: "Run OSPFv3 on routers that have no IPv4 addresses at all, so every router ID has to be set by hand, and enable it per interface.",
      scenario: `These routers are IPv6-only. Run OSPFv3 process 1 in area 0 on every interface so the LANs reach each other. With no IPv4 address to borrow, OSPFv3 can't pick a router ID by itself: use 1.1.1.1, 2.2.2.2 and 3.3.3.3. ${PLAN}`,
      flagWord: "ospfv3",
      tasks: [
        {
          title: "Router IDs",
          detail: "ipv6 router ospf 1, router-id 1.1.1.1 (2.2.2.2 and 3.3.3.3 on R2 and R3). Make the LAN interfaces passive there too (passive-interface g0/1 on R1 and R3).",
          check: c.all(c.ospf6Rid("r1", "1.1.1.1"), c.ospf6Rid("r2", "2.2.2.2"), c.ospf6Rid("r3", "3.3.3.3")),
          do: [...on("r1", "ipv6 router ospf 1", "router-id 1.1.1.1", "passive-interface g0/1"), ...on("r2", "ipv6 router ospf 1", "router-id 2.2.2.2"), ...on("r3", "ipv6 router ospf 1", "router-id 3.3.3.3", "passive-interface g0/1")],
        },
        {
          title: "Enable it on the interfaces",
          detail: "OSPFv3 has no network command: ipv6 ospf 1 area 0 on every router interface.",
          check: c.all(c.ospf6Full("r1", "2.2.2.2"), c.ospf6Full("r3", "2.2.2.2"), c.ospf6Passive("r1", G1)),
          do: [
            ...on("r1", "interface g0/0", "ipv6 ospf 1 area 0", "interface g0/1", "ipv6 ospf 1 area 0"),
            ...on("r2", "interface g0/0", "ipv6 ospf 1 area 0", "interface g0/1", "ipv6 ospf 1 area 0"),
            ...on("r3", "interface g0/0", "ipv6 ospf 1 area 0", "interface g0/1", "ipv6 ospf 1 area 0"),
          ],
        },
        {
          title: "Verify",
          detail: "show ipv6 ospf neighbor on R2 (two FULL neighbors, listed by link-local address), show ipv6 route ospf on R1, then PC1 pings 2001:db8:1:3::1.",
          check: c.all(c.ran("r2", /^show ipv6 ospf neighbor/), c.ospf6Route("r1", "2001:db8:1:3::", 64, "O"), c.reaches6Ip("pc1", "2001:db8:1:3::1")),
          do: [...on("r2", "show ipv6 ospf neighbor"), ...on("r1", "show ipv6 route ospf"), ...on("pc1", "ping 2001:db8:1:3::1")],
        },
      ],
    },
    fix: {
      title: "IPv6 troubleshooting: OSPFv3 won't start",
      difficulty: "Medium",
      minutes: 20,
      summary: "An OSPFv3 process with no router ID on an IPv6-only router, an area mismatch and a LAN left out.",
      scenario: `OSPFv3 process 1, area 0, should run on every interface (router IDs 1.1.1.1, 2.2.2.2, 3.3.3.3). R2 has no neighbors, and PC3's LAN never appears on R1. ${PLAN}`,
      flagWord: "ospfv3_fixed",
      faults: [
        { device: "r2", find: "router-id 2.2.2.2", with: [] },
        { device: "r3", after: "interface g0/0", find: "ipv6 ospf 1 area 0", with: ["ipv6 ospf 1 area 1"] },
        { device: "r3", after: "interface g0/1", find: "ipv6 ospf 1 area 0", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ipv6 ospf neighbor on R1, show ipv6 ospf on R2 and show ipv6 ospf interface brief on R3.",
          check: c.all(c.ran("r2", /^show ipv6 (ospf|protocols)/), c.ran("r3", /^show ipv6 ospf/)),
          do: [...on("r1", "show ipv6 ospf neighbor"), ...on("r2", "show ipv6 ospf"), ...on("r3", "show ipv6 ospf interface brief")],
        },
        {
          title: "R2 has no router ID",
          detail: "With no IPv4 address on the router, OSPFv3 needs router-id set by hand.",
          check: c.all(c.ospf6Rid("r2", "2.2.2.2"), c.ospf6Full("r2", "1.1.1.1")),
          do: on("r2", "ipv6 router ospf 1", "router-id 2.2.2.2"),
        },
        {
          title: "R2 and R3",
          detail: "Their link is in two different areas.",
          check: c.ospf6Full("r2", "3.3.3.3"),
          do: on("r3", "interface g0/0", "ipv6 ospf 1 area 0"),
        },
        {
          title: "PC3's LAN",
          detail: "R3's LAN interface isn't in OSPFv3.",
          check: c.all(c.ospf6Route("r1", "2001:db8:1:3::", 64, "O"), c.reaches6Ip("pc1", "2001:db8:1:3::1")),
          do: on("r3", "interface g0/1", "ipv6 ospf 1 area 0"),
        },
        {
          title: "Verify",
          detail: "PC1 pings 2001:db8:1:3::1 and PC3 pings 2001:db8:1:1::1.",
          check: c.all(c.reaches6Ip("pc1", "2001:db8:1:3::1"), c.reaches6Ip("pc3", "2001:db8:1:1::1")),
          do: [...on("pc1", "ping 2001:db8:1:3::1"), ...on("pc3", "ping 2001:db8:1:1::1")],
        },
      ],
    },
  },
];

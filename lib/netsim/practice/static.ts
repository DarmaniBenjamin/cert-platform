import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, dev, ifc, on, pc, type Practice } from "./kit";

/*
 * Static routing practice on a line of three routers with an ISP behind R1:
 *
 *   ISP ── R1 ──10.1.12/30── R2 ──10.1.23/30── R3
 *   192.168.1.0/24    192.168.2.0/24    192.168.3.0/24
 */

const R1 = [
  ...ifc("gigabitethernet0/0", "10.1.12.1", MASK30),
  ...ifc("gigabitethernet0/1", "192.168.1.1", MASK24),
  ...ifc("gigabitethernet0/2", "203.0.113.2", MASK30),
  "exit",
];
const R2 = [...ifc("gigabitethernet0/0", "10.1.12.2", MASK30), ...ifc("gigabitethernet0/1", "10.1.23.1", MASK30), ...ifc("gigabitethernet0/2", "192.168.2.1", MASK24), "exit"];
const R3 = [...ifc("gigabitethernet0/0", "10.1.23.2", MASK30), ...ifc("gigabitethernet0/1", "192.168.3.1", MASK24), "exit"];

const ISP: LabDeviceSpec = {
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: ["hostname ISP", ...ifc("gigabitethernet0/0/0", "203.0.113.1", MASK30), "interface loopback 0", "ip address 8.8.8.8 255.255.255.255", "exit", "ip route 192.168.0.0 255.255.252.0 203.0.113.2", "ip route 10.0.0.0 255.0.0.0 203.0.113.2"],
};

const PLAN =
  "Network. R1 Gi0/0 to R2 Gi0/0 is 10.1.12.0/30 (.1 and .2); R2 Gi0/1 to R3 Gi0/0 is 10.1.23.0/30 (.1 and .2). LANs: R1 Gi0/1 192.168.1.0/24 (PC1 .10), R2 Gi0/2 192.168.2.0/24 (PC2 .10), R3 Gi0/1 192.168.3.0/24 (PC3 .10); each router is .1. R1 Gi0/2 goes to the ISP (203.0.113.0/30, ISP .1), which hosts 8.8.8.8 and routes 192.168.0.0/22 back to R1.";

const devices = (r1: string[] = [], r2: string[] = [], r3: string[] = []): LabDeviceSpec[] => [
  pc("pc1", "PC1", "192.168.1.10", "192.168.1.1"),
  pc("pc2", "PC2", "192.168.2.10", "192.168.2.1"),
  pc("pc3", "PC3", "192.168.3.10", "192.168.3.1"),
  dev("r1", "R1", "2911", [...R1, ...r1]),
  dev("r2", "R2", "2911", [...R2, ...r2]),
  dev("r3", "R3", "2911", [...R3, ...r3]),
  ISP,
];
const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/0", "r2", "GigabitEthernet0/0"],
  ["r2", "GigabitEthernet0/1", "r3", "GigabitEthernet0/0"],
  ["r1", "GigabitEthernet0/2", "isp", "GigabitEthernet0/0/0"],
  ["pc1", "FastEthernet0", "r1", "GigabitEthernet0/1"],
  ["pc2", "FastEthernet0", "r2", "GigabitEthernet0/2"],
  ["pc3", "FastEthernet0", "r3", "GigabitEthernet0/1"],
];

const base = { student: ["r1", "r2", "r3"], links, start: "r1" };


const NETS = { r1: ["ip route 192.168.2.0 255.255.255.0 10.1.12.2", "ip route 192.168.3.0 255.255.255.0 10.1.12.2"], r2: ["ip route 192.168.1.0 255.255.255.0 10.1.12.1", "ip route 192.168.3.0 255.255.255.0 10.1.23.2"], r3: ["ip route 192.168.1.0 255.255.255.0 10.1.23.1", "ip route 192.168.2.0 255.255.255.0 10.1.23.1"] };

export const STATIC_PRACTICE: Practice[] = [
  /* ---------- 1. Network routes ---------- */
  {
    ...base,
    id: "p-static-routes",
    topic: "Routing",
    devices: devices(),
    build: {
      title: "Static route practice: every router needs both directions",
      difficulty: "Easy",
      minutes: 15,
      summary: "Add the network routes three routers need so all three LANs reach each other, and see why the return path matters as much as the way there.",
      scenario: `The three routers only know their connected networks. Add static routes so PC1, PC2 and PC3 can all reach each other. ${PLAN}`,
      flagWord: "static_routes",
      tasks: [
        {
          title: "One way isn't enough",
          detail: "On R1 add ip route 192.168.3.0 255.255.255.0 10.1.12.2, then ping PC3 from PC1: it still fails, because R2 and R3 can't route the reply. Note it, and continue.",
          check: c.all(c.staticRoute("r1", "192.168.3.0", "255.255.255.0", "10.1.12.2"), c.ran("pc1", /^ping 192\.168\.3\.10/)),
          do: [...on("r1", NETS.r1[1]), ...on("pc1", "ping 192.168.3.10")],
        },
        {
          title: "R1's other route",
          detail: "R1 also needs 192.168.2.0/24 via 10.1.12.2.",
          check: c.staticRoute("r1", "192.168.2.0", "255.255.255.0", "10.1.12.2"),
          do: on("r1", NETS.r1[0]),
        },
        {
          title: "R2 in the middle",
          detail: "R2 needs 192.168.1.0/24 via R1 (10.1.12.1) and 192.168.3.0/24 via R3 (10.1.23.2).",
          check: c.all(c.staticRoute("r2", "192.168.1.0", "255.255.255.0", "10.1.12.1"), c.staticRoute("r2", "192.168.3.0", "255.255.255.0", "10.1.23.2"), c.reaches("pc1", "192.168.2.10")),
          do: on("r2", ...NETS.r2),
        },
        {
          title: "R3",
          detail: "R3 needs 192.168.1.0/24 and 192.168.2.0/24, both via R2 (10.1.23.1).",
          check: c.all(c.staticRoute("r3", "192.168.1.0", "255.255.255.0", "10.1.23.1"), c.staticRoute("r3", "192.168.2.0", "255.255.255.0", "10.1.23.1")),
          do: on("r3", ...NETS.r3),
        },
        {
          title: "Verify",
          detail: "show ip route static on R2, then PC1 pings PC3 and PC3 pings PC2.",
          check: c.all(c.ran("r2", /^show ip route/), c.reaches("pc1", "192.168.3.10"), c.reaches("pc3", "192.168.2.10")),
          do: [...on("r2", "show ip route static"), ...on("pc1", "ping 192.168.3.10"), ...on("pc3", "ping 192.168.2.10")],
        },
      ],
    },
    fix: {
      title: "Static route troubleshooting: lost on the way back",
      difficulty: "Easy",
      minutes: 15,
      summary: "Three static route mistakes: a next hop that isn't a neighbor, a wrong mask and a missing return route.",
      scenario: `Every router should have network routes to the two LANs it isn't connected to. PC1 can't reach PC3, PC3 can't reach PC2, and PC2 can't reach PC1. ${PLAN}`,
      flagWord: "static_routes_fixed",
      faults: [
        { device: "r1", find: "ip route 192.168.3.0 255.255.255.0 10.1.12.2", with: ["ip route 192.168.3.0 255.255.255.0 10.1.23.2"] },
        { device: "r3", find: "ip route 192.168.2.0 255.255.255.0 10.1.23.1", with: ["ip route 192.168.2.0 255.255.255.255 10.1.23.1"] },
        { device: "r2", find: "ip route 192.168.1.0 255.255.255.0 10.1.12.1", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip route on all three routers, and tracert between the PCs.",
          check: c.all(c.ran("r1", /^show ip route/), c.ran("r2", /^show ip route/), c.ran("r3", /^show ip route/)),
          do: [...on("r1", "show ip route"), ...on("r2", "show ip route"), ...on("r3", "show ip route"), ...on("pc1", "tracert 192.168.3.10")],
        },
        {
          title: "R1's route to PC3",
          detail: "R1's next hop for 192.168.3.0/24 isn't on any of R1's networks, so the route never enters the table. The next hop is always a directly connected neighbor.",
          check: c.all(c.staticRoute("r1", "192.168.3.0", "255.255.255.0", "10.1.12.2"), c.routeIs("r1", "192.168.3.0", 24, "S")),
          do: on("r1", "no ip route 192.168.3.0 255.255.255.0 10.1.23.2", "ip route 192.168.3.0 255.255.255.0 10.1.12.2"),
        },
        {
          title: "R3's route to PC2's LAN",
          detail: "The mask turns it into a host route for one address.",
          check: c.all(c.staticRoute("r3", "192.168.2.0", "255.255.255.0", "10.1.23.1"), c.reaches("pc3", "192.168.2.10")),
          do: on("r3", "no ip route 192.168.2.0 255.255.255.255 10.1.23.1", "ip route 192.168.2.0 255.255.255.0 10.1.23.1"),
        },
        {
          title: "R2 can't send anything to PC1",
          detail: "R2 has no route back to 192.168.1.0/24.",
          check: c.all(c.staticRoute("r2", "192.168.1.0", "255.255.255.0", "10.1.12.1"), c.reaches("pc2", "192.168.1.10")),
          do: on("r2", "ip route 192.168.1.0 255.255.255.0 10.1.12.1"),
        },
        {
          title: "Verify",
          detail: "PC1 pings PC3, PC3 pings PC2, PC2 pings PC1.",
          check: c.all(c.reaches("pc1", "192.168.3.10"), c.reaches("pc3", "192.168.2.10"), c.reaches("pc2", "192.168.1.10")),
          do: [...on("pc1", "ping 192.168.3.10"), ...on("pc3", "ping 192.168.2.10"), ...on("pc2", "ping 192.168.1.10")],
        },
      ],
    },
  },

  /* ---------- 2. Default and summary routes ---------- */
  {
    ...base,
    id: "p-static-default",
    topic: "Routing",
    devices: devices(),
    build: {
      title: "Static route practice: defaults and a summary",
      difficulty: "Medium",
      minutes: 20,
      summary: "Replace a pile of routes with default routes on the stub routers and one summary route on the edge router.",
      scenario: `R3 is a stub (one way out), and so is R2 for everything that isn't R3's LAN. Only R1 needs to know every LAN, and it can cover R2's and R3's with one summary. Everything must reach the internet (8.8.8.8). ${PLAN}`,
      flagWord: "static_default",
      tasks: [
        {
          title: "R3: one default route",
          detail: "ip route 0.0.0.0 0.0.0.0 10.1.23.1: everything R3 doesn't know goes to R2.",
          check: c.staticRoute("r3", "0.0.0.0", "0.0.0.0", "10.1.23.1"),
          do: on("r3", "ip route 0.0.0.0 0.0.0.0 10.1.23.1"),
        },
        {
          title: "R2: R3's LAN and a default",
          detail: "R2 needs 192.168.3.0/24 via 10.1.23.2 and a default via R1 (10.1.12.1), which also covers PC1's LAN.",
          check: c.all(c.staticRoute("r2", "192.168.3.0", "255.255.255.0", "10.1.23.2"), c.staticRoute("r2", "0.0.0.0", "0.0.0.0", "10.1.12.1")),
          do: on("r2", "ip route 192.168.3.0 255.255.255.0 10.1.23.2", "ip route 0.0.0.0 0.0.0.0 10.1.12.1"),
        },
        {
          title: "R1: a summary and the internet",
          detail: "192.168.2.0/24 and 192.168.3.0/24 fit in 192.168.2.0/23: ip route 192.168.2.0 255.255.254.0 10.1.12.2. Then a default to the ISP: ip route 0.0.0.0 0.0.0.0 203.0.113.1.",
          check: c.all(c.staticRoute("r1", "192.168.2.0", "255.255.254.0", "10.1.12.2"), c.staticRoute("r1", "0.0.0.0", "0.0.0.0", "203.0.113.1")),
          do: on("r1", "ip route 192.168.2.0 255.255.254.0 10.1.12.2", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"),
        },
        {
          title: "Verify",
          detail: "show ip route on R1 (S* is the gateway of last resort). PC3 pings 8.8.8.8 and PC1; PC2 pings 8.8.8.8.",
          check: c.all(c.ran("r1", /^show ip route/), c.reaches("pc3", "8.8.8.8"), c.reaches("pc3", "192.168.1.10"), c.reaches("pc2", "8.8.8.8")),
          do: [...on("r1", "show ip route"), ...on("pc3", "ping 8.8.8.8", "ping 192.168.1.10"), ...on("pc2", "ping 8.8.8.8")],
        },
      ],
    },
    fix: {
      title: "Static route troubleshooting: the summary that missed",
      difficulty: "Medium",
      minutes: 20,
      summary: "A summary route one bit too long, a default route pointing back the way it came and a missing default on the edge.",
      scenario: `R3 and R2 should use default routes, and R1 a summary for 192.168.2.0/23 plus a default to the ISP. PC3 can't reach anything beyond R2, nobody reaches the internet, and the network team says R2's traffic for the internet loops. ${PLAN}`,
      flagWord: "static_default_fixed",
      faults: [
        { device: "r1", find: "ip route 192.168.2.0 255.255.254.0 10.1.12.2", with: ["ip route 192.168.2.0 255.255.255.0 10.1.12.2"] },
        { device: "r1", find: "ip route 0.0.0.0 0.0.0.0 203.0.113.1", with: ["ip route 0.0.0.0 0.0.0.0 10.1.12.2"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip route on R1 and R2, and tracert 8.8.8.8 from PC2.",
          check: c.all(c.ran("r1", /^show ip route/), c.ran("pc2", /^tracert 8\.8\.8\.8/)),
          do: [...on("r1", "show ip route"), ...on("r2", "show ip route"), ...on("pc2", "tracert 8.8.8.8")],
        },
        {
          title: "The internet points back inside",
          detail: "R1's default route sends traffic back to R2, whose default sends it to R1 again.",
          check: c.all(c.staticRoute("r1", "0.0.0.0", "0.0.0.0", "203.0.113.1"), c.not(c.staticRoute("r1", "0.0.0.0", "0.0.0.0", "10.1.12.2")), c.reaches("pc2", "8.8.8.8")),
          do: on("r1", "no ip route 0.0.0.0 0.0.0.0 10.1.12.2", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"),
        },
        {
          title: "PC3's LAN isn't covered",
          detail: "The summary for 192.168.2.0 and 192.168.3.0 has the wrong mask: it only covers one of them.",
          check: c.all(c.staticRoute("r1", "192.168.2.0", "255.255.254.0", "10.1.12.2"), c.reaches("pc3", "192.168.1.10")),
          do: on("r1", "no ip route 192.168.2.0 255.255.255.0 10.1.12.2", "ip route 192.168.2.0 255.255.254.0 10.1.12.2"),
        },
        {
          title: "Verify",
          detail: "PC3 pings 8.8.8.8 and PC1; PC2 pings 8.8.8.8.",
          check: c.all(c.reaches("pc3", "8.8.8.8"), c.reaches("pc3", "192.168.1.10"), c.reaches("pc2", "8.8.8.8")),
          do: [...on("pc3", "ping 8.8.8.8", "ping 192.168.1.10"), ...on("pc2", "ping 8.8.8.8")],
        },
      ],
    },
  },

  /* ---------- 3. Host routes and exit interfaces ---------- */
  {
    ...base,
    id: "p-static-host",
    topic: "Routing",
    devices: devices(
      ["ip route 192.168.2.0 255.255.254.0 10.1.12.2", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"],
      ["ip route 192.168.3.0 255.255.255.0 10.1.23.2", "ip route 0.0.0.0 0.0.0.0 10.1.12.1"],
      ["ip route 0.0.0.0 0.0.0.0 10.1.23.1", "interface loopback 0", "ip address 172.16.3.3 255.255.255.255", "exit"]
    ),
    build: {
      title: "Static route practice: host routes and the longest match",
      difficulty: "Medium",
      minutes: 15,
      summary: "Add host routes for a management address and watch the router prefer the most specific route over a summary and a default.",
      scenario: `R3 has a management address on loopback 0, 172.16.3.3/32. R1 and R2 need to reach it, and R1 should reach it with a /32 host route even though its default route would also match (and take it to the ISP). ${PLAN}`,
      flagWord: "static_host",
      tasks: [
        {
          title: "Where does it go now?",
          detail: "From R1: show ip route 172.16.3.3. Only the default matches, so the packet would go to the ISP.",
          check: c.ran("r1", /^show ip route 172\.16\.3\.3/),
          do: on("r1", "show ip route 172.16.3.3"),
        },
        {
          title: "Host routes",
          detail: "On R1: ip route 172.16.3.3 255.255.255.255 10.1.12.2. On R2: ip route 172.16.3.3 255.255.255.255 10.1.23.2. A /32 beats the /0 default: longest prefix wins, whatever the administrative distance.",
          check: c.all(c.staticRoute("r1", "172.16.3.3", "255.255.255.255", "10.1.12.2"), c.staticRoute("r2", "172.16.3.3", "255.255.255.255", "10.1.23.2"), c.reaches("pc1", "172.16.3.3")),
          do: [...on("r1", "ip route 172.16.3.3 255.255.255.255 10.1.12.2"), ...on("r2", "ip route 172.16.3.3 255.255.255.255 10.1.23.2")],
        },
        {
          title: "Verify",
          detail: "show ip route 172.16.3.3 on R1 now shows the /32. PC1 and PC2 ping 172.16.3.3.",
          check: c.all(c.reaches("pc1", "172.16.3.3"), c.reaches("pc2", "172.16.3.3")),
          do: [...on("r1", "show ip route 172.16.3.3"), ...on("pc1", "ping 172.16.3.3"), ...on("pc2", "ping 172.16.3.3")],
        },
      ],
    },
    fix: {
      title: "Static route troubleshooting: the management address goes to the internet",
      difficulty: "Medium",
      minutes: 15,
      summary: "A host route that isn't a host route, so the default wins, and a next hop typo.",
      scenario: `R1 and R2 should reach R3's management address 172.16.3.3 with /32 host routes. Traffic from PC1 to it goes out to the ISP, and PC2 can't reach it either. ${PLAN}`,
      flagWord: "static_host_fixed",
      faults: [
        { device: "r1", find: "ip route 172.16.3.3 255.255.255.255 10.1.12.2", with: ["ip route 172.16.3.0 255.255.255.0 10.1.12.2"] },
        { device: "r2", find: "ip route 172.16.3.3 255.255.255.255 10.1.23.2", with: ["ip route 172.16.3.3 255.255.255.255 10.1.23.3"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip route 172.16.3.3 on R1 and R2.",
          check: c.all(c.ran("r1", /^show ip route/), c.ran("r2", /^show ip route/)),
          do: [...on("r1", "show ip route 172.16.3.3"), ...on("r2", "show ip route 172.16.3.3")],
        },
        {
          title: "R2's next hop",
          detail: "10.1.23.3 is the broadcast address of a /30; R3 is .2.",
          check: c.all(c.staticRoute("r2", "172.16.3.3", "255.255.255.255", "10.1.23.2"), c.reaches("pc2", "172.16.3.3")),
          do: on("r2", "no ip route 172.16.3.3 255.255.255.255 10.1.23.3", "ip route 172.16.3.3 255.255.255.255 10.1.23.2"),
        },
        {
          title: "R1's route",
          detail: "R1 has a /24 for the wrong network instead of a host route.",
          check: c.all(c.staticRoute("r1", "172.16.3.3", "255.255.255.255", "10.1.12.2"), c.reaches("pc1", "172.16.3.3")),
          do: on("r1", "no ip route 172.16.3.0 255.255.255.0 10.1.12.2", "ip route 172.16.3.3 255.255.255.255 10.1.12.2"),
        },
        {
          title: "Verify",
          detail: "PC1 and PC2 ping 172.16.3.3.",
          check: c.all(c.reaches("pc1", "172.16.3.3"), c.reaches("pc2", "172.16.3.3")),
          do: [...on("pc1", "ping 172.16.3.3"), ...on("pc2", "ping 172.16.3.3")],
        },
      ],
    },
  },
];

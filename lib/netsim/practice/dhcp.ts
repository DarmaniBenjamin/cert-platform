import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, dev, dhcpPc, ifc, on, pc, type Practice } from "./kit";

/*
 * DHCP practice: R1 serves its own LAN and, through a relay on R2, a remote LAN.
 *
 *   LAN-A 192.168.10.0/24 ── R1 ──10.1.12/30── R2 ── LAN-B 192.168.20.0/24
 */

const R1 = [...ifc("gigabitethernet0/0", "10.1.12.1", MASK30), ...ifc("gigabitethernet0/1", "192.168.10.1", MASK24), "exit", "ip route 192.168.20.0 255.255.255.0 10.1.12.2"];
const R2 = [...ifc("gigabitethernet0/0", "10.1.12.2", MASK30), ...ifc("gigabitethernet0/1", "192.168.20.1", MASK24), "exit", "ip route 0.0.0.0 0.0.0.0 10.1.12.1"];

const PLAN =
  "Network. R1 Gi0/1 is LAN-A 192.168.10.0/24 (gateway .1) with A1 and A2 (DHCP) and a PRINTER fixed at 192.168.10.5, all on SW1. R1 Gi0/0 to R2 Gi0/0 is 10.1.12.0/30 (.1 and .2). R2 Gi0/1 is LAN-B 192.168.20.0/24 (gateway .1) with B1 (DHCP) on SW2. Routing between the LANs already works. The company's DNS server is 192.168.10.53 and its domain corp.lab.";

const devices = (r1: string[] = [], r2: string[] = []): LabDeviceSpec[] => [
  dhcpPc("a1", "A1"),
  dhcpPc("a2", "A2"),
  pc("printer", "PRINTER", "192.168.10.5", "192.168.10.1"),
  dhcpPc("b1", "B1"),
  dev("r1", "R1", "2911", [...R1, ...r1]),
  dev("r2", "R2", "2911", [...R2, ...r2]),
  dev("sw1", "SW1", "2960"),
  dev("sw2", "SW2", "2960"),
];
const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/0", "r2", "GigabitEthernet0/0"],
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["r2", "GigabitEthernet0/1", "sw2", "GigabitEthernet0/1"],
  ["a1", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["a2", "FastEthernet0", "sw1", "FastEthernet0/2"],
  ["printer", "FastEthernet0", "sw1", "FastEthernet0/3"],
  ["b1", "FastEthernet0", "sw2", "FastEthernet0/1"],
];
const base = { student: ["r1", "r2"], links, start: "r1" };

const POOL_A = ["ip dhcp excluded-address 192.168.10.1 192.168.10.20", "ip dhcp pool LAN-A", "network 192.168.10.0 255.255.255.0", "default-router 192.168.10.1", "dns-server 192.168.10.53", "domain-name corp.lab", "exit"];

export const DHCP_PRACTICE: Practice[] = [
  /* ---------- 1. A DHCP server on the router ---------- */
  {
    ...base,
    id: "p-dhcp-server",
    topic: "Services",
    devices: devices(),
    build: {
      title: "DHCP practice: the router as a DHCP server",
      difficulty: "Easy",
      minutes: 15,
      summary: "A DHCP pool with gateway, DNS server and domain, plus an excluded range that keeps fixed addresses (the gateway and the printer) out of the pool.",
      scenario: `LAN-A's PCs need addresses from R1. Addresses .1 to .20 are reserved for the gateway, the printer and future fixed devices. ${PLAN}`,
      flagWord: "dhcp_server",
      tasks: [
        {
          title: "Keep fixed addresses out",
          detail: "ip dhcp excluded-address 192.168.10.1 192.168.10.20. Do this before the pool, so the router never hands them out.",
          check: c.all(c.dhcpExcludes("r1", "192.168.10.5"), c.dhcpExcludes("r1", "192.168.10.20")),
          do: on("r1", POOL_A[0]),
        },
        {
          title: "The pool",
          detail: "ip dhcp pool LAN-A with network 192.168.10.0 255.255.255.0, default-router 192.168.10.1, dns-server 192.168.10.53 and domain-name corp.lab.",
          check: c.all(c.dhcpPool("r1", "192.168.10.0", "192.168.10.1"), c.dhcpPoolDns("r1", "192.168.10.0", "192.168.10.53")),
          do: on("r1", ...POOL_A.slice(1)),
        },
        {
          title: "Get addresses",
          detail: "ipconfig /renew on A1 and A2, then ipconfig /all: the address is .21 or above, with the gateway and DNS server from the pool.",
          check: c.all(c.dhcpLeased("a1", "192.168.10.0", MASK24), c.dhcpLeased("a2", "192.168.10.0", MASK24), c.pcGateway("a1", "192.168.10.1")),
          do: [...on("a1", "ipconfig /renew", "ipconfig /all"), ...on("a2", "ipconfig /renew")],
        },
        {
          title: "Verify",
          detail: "show ip dhcp binding on R1 lists both PCs. A1 pings the PRINTER and A2.",
          check: c.all(c.ran("r1", /^show ip dhcp binding/), c.reaches("a1", "192.168.10.5")),
          do: [...on("r1", "show ip dhcp binding"), ...on("a1", "ping 192.168.10.5")],
        },
      ],
    },
    fix: {
      title: "DHCP troubleshooting: addresses that don't work",
      difficulty: "Easy",
      minutes: 15,
      summary: "A pool for the wrong network, then a wrong default gateway and a missing DNS server in the leases.",
      scenario: `R1's pool LAN-A should give LAN-A addresses from .21 up, with gateway .1, DNS server 192.168.10.53 and domain corp.lab. A1 and A2 get no address at all, and the helpdesk says that last week, when they did, they couldn't leave the LAN or resolve names. ${PLAN}`,
      flagWord: "dhcp_server_fixed",
      faults: [
        { device: "r1", find: "network 192.168.10.0 255.255.255.0", with: ["network 192.168.100.0 255.255.255.0"] },
        { device: "r1", find: "default-router 192.168.10.1", with: ["default-router 192.168.10.254"] },
        { device: "r1", find: "dns-server 192.168.10.53", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "ipconfig /renew on A1, then show ip dhcp pool and show running-config | section dhcp on R1.",
          check: c.all(c.ran("a1", /^ipconfig/), c.ran("r1", /^show (ip dhcp pool|running-config)/)),
          do: [...on("a1", "ipconfig /renew"), ...on("r1", "show ip dhcp pool", "show running-config | section dhcp")],
        },
        {
          title: "No addresses at all",
          detail: "A router only answers from a pool whose network matches the interface the request arrived on.",
          check: c.dhcpLeased("a1", "192.168.10.0", MASK24),
          do: [...on("r1", "ip dhcp pool LAN-A", "no network 192.168.100.0 255.255.255.0", "network 192.168.10.0 255.255.255.0"), ...on("a1", "ipconfig /renew")],
        },
        {
          title: "Wrong gateway and no DNS",
          detail: "Fix the default router and add the DNS server, then renew on both PCs (a lease keeps its old settings until it's renewed).",
          check: c.all(c.dhcpPool("r1", "192.168.10.0", "192.168.10.1"), c.dhcpPoolDns("r1", "192.168.10.0", "192.168.10.53"), c.pcGateway("a1", "192.168.10.1"), c.pcGateway("a2", "192.168.10.1")),
          do: [...on("r1", "ip dhcp pool LAN-A", "default-router 192.168.10.1", "dns-server 192.168.10.53"), ...on("a1", "ipconfig /release", "ipconfig /renew"), ...on("a2", "ipconfig /release", "ipconfig /renew")],
        },
        {
          title: "Verify",
          detail: "A1 pings B1's gateway 192.168.20.1 and the PRINTER.",
          check: c.all(c.reaches("a1", "192.168.20.1"), c.reaches("a2", "192.168.10.5")),
          do: [...on("a1", "ping 192.168.20.1"), ...on("a2", "ping 192.168.10.5")],
        },
      ],
    },
  },

  /* ---------- 2. DHCP relay ---------- */
  {
    ...base,
    id: "p-dhcp-relay",
    topic: "Services",
    devices: devices(POOL_A),
    start: "r2",
    build: {
      title: "DHCP practice: relay requests to another router",
      difficulty: "Medium",
      minutes: 15,
      summary: "Serve a remote LAN from a central DHCP server: a pool for that LAN on R1, and ip helper-address on R2 to turn broadcasts into unicasts.",
      scenario: `R1 already serves LAN-A. LAN-B behind R2 should get its addresses from R1 as well (.1 to .20 reserved), not from a second server. ${PLAN}`,
      flagWord: "dhcp_relay",
      tasks: [
        {
          title: "A pool for LAN-B on R1",
          detail: "ip dhcp excluded-address 192.168.20.1 192.168.20.20, then ip dhcp pool LAN-B with network 192.168.20.0 255.255.255.0, default-router 192.168.20.1 and dns-server 192.168.10.53.",
          check: c.all(c.dhcpPool("r1", "192.168.20.0", "192.168.20.1"), c.dhcpExcludes("r1", "192.168.20.10")),
          do: on("r1", "ip dhcp excluded-address 192.168.20.1 192.168.20.20", "ip dhcp pool LAN-B", "network 192.168.20.0 255.255.255.0", "default-router 192.168.20.1", "dns-server 192.168.10.53"),
        },
        {
          title: "Try it",
          detail: "ipconfig /renew on B1 fails: its broadcast stops at R2.",
          check: c.ran("b1", /^ipconfig \/renew/),
          do: on("b1", "ipconfig /renew"),
        },
        {
          title: "Relay on R2",
          detail: "On R2 Gi0/1 (the interface the broadcasts arrive on): ip helper-address 10.1.12.1. R2 forwards each request to R1 and adds its own Gi0/1 address, which R1 uses to choose the pool.",
          check: c.all(c.helperAddress("r2", "GigabitEthernet0/1", "10.1.12.1"), c.dhcpLeased("b1", "192.168.20.0", MASK24)),
          do: [...on("r2", "interface g0/1", "ip helper-address 10.1.12.1"), ...on("b1", "ipconfig /renew")],
        },
        {
          title: "Verify",
          detail: "show ip dhcp binding on R1 shows B1's lease. B1 pings A1's gateway 192.168.10.1.",
          check: c.all(c.ran("r1", /^show ip dhcp binding/), c.reaches("b1", "192.168.10.1")),
          do: [...on("r1", "show ip dhcp binding"), ...on("b1", "ping 192.168.10.1")],
        },
      ],
    },
    fix: {
      title: "DHCP troubleshooting: the relay that goes nowhere",
      difficulty: "Medium",
      minutes: 15,
      summary: "A relay to the wrong address and a server with no route back to the relay's LAN.",
      scenario: `B1 on LAN-B should get its address from R1 through a relay on R2. It gets nothing. ${PLAN}`,
      flagWord: "dhcp_relay_fixed",
      faults: [
        { device: "r2", find: "ip helper-address 10.1.12.1", with: ["ip helper-address 10.1.12.10"] },
        { device: "r1", find: "ip route 192.168.20.0 255.255.255.0 10.1.12.2", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show running-config interface g0/1 on R2, show ip route on R1, and ipconfig /renew on B1.",
          check: c.all(c.ran("r2", /^show running-config/), c.ran("r1", /^show ip route/)),
          do: [...on("r2", "show running-config interface g0/1"), ...on("r1", "show ip route"), ...on("b1", "ipconfig /renew")],
        },
        {
          title: "The helper points nowhere",
          detail: "The helper address must be the DHCP server's address.",
          check: c.helperAddress("r2", "GigabitEthernet0/1", "10.1.12.1"),
          do: on("r2", "interface g0/1", "no ip helper-address 10.1.12.10", "ip helper-address 10.1.12.1"),
        },
        {
          title: "The offer can't come back",
          detail: "R1 sends its offer to the relay's LAN address (192.168.20.1). It needs a route there.",
          check: c.all(c.staticRoute("r1", "192.168.20.0", "255.255.255.0", "10.1.12.2"), c.dhcpLeased("b1", "192.168.20.0", MASK24)),
          do: [...on("r1", "ip route 192.168.20.0 255.255.255.0 10.1.12.2"), ...on("b1", "ipconfig /renew")],
        },
        {
          title: "Verify",
          detail: "B1 pings 192.168.10.5 (the printer).",
          check: c.reaches("b1", "192.168.10.5"),
          do: on("b1", "ping 192.168.10.5"),
        },
      ],
    },
  },
];

import type { LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, dhcpPc, isp, pc, type Draft } from "./kit";

const PLAN =
  "Plan. HQ (2911): Gi0/0 203.0.113.2/30 to the ISP (203.0.113.1); Gi0/1 to HQ-SW with subinterfaces for VLAN 10 OFFICE 172.20.10.0/24 and VLAN 20 SERVERS 172.20.20.0/24 (.1 each); Gi0/2 10.1.1.1/30 to STORE1 Gi0/0 (10.1.1.2/30). STORE1 Gi0/2 10.1.2.1/30 links to STORE2 Gi0/0 (10.1.2.2/30). Store tills: STORE1 Gi0/1 172.21.1.1/24 with POS-1 172.21.1.10, STORE2 Gi0/1 172.21.2.1/24 with POS-2 172.21.2.10 (each till is cabled straight to its router). On HQ-SW (2960): Gi0/1 to HQ, Fa0/1 OFFICE-PC (VLAN 10, DHCP), Fa0/2 ADMIN-PC 172.20.10.50 (VLAN 10), Fa0/3 the payment server PAY-SRV 172.20.20.10 (VLAN 20). Stores use static routes only; HQ reaches all store tills with one summary route, 172.21.0.0/16.";

const LINKS: LabSpec["links"] = [
  ["hq", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["hq", "GigabitEthernet0/1", "hqsw", "GigabitEthernet0/1"],
  ["hq", "GigabitEthernet0/2", "store1", "GigabitEthernet0/0"],
  ["store1", "GigabitEthernet0/2", "store2", "GigabitEthernet0/0"],
  ["pos1", "FastEthernet0", "store1", "GigabitEthernet0/1"],
  ["pos2", "FastEthernet0", "store2", "GigabitEthernet0/1"],
  ["office", "FastEthernet0", "hqsw", "FastEthernet0/1"],
  ["admin", "FastEthernet0", "hqsw", "FastEthernet0/2"],
  ["paysrv", "FastEthernet0", "hqsw", "FastEthernet0/3"],
];

const PCS = [pc("pos1", "POS-1", "172.21.1.10", "172.21.1.1"), pc("pos2", "POS-2", "172.21.2.10", "172.21.2.1"), dhcpPc("office", "OFFICE-PC"), pc("admin", "ADMIN-PC", "172.20.10.50", "172.20.10.1"), pc("paysrv", "PAY-SRV", "172.20.20.10", "172.20.20.1")];
const ALL = ["hq", "store1", "store2", "hqsw"];

export const RETAIL: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-retail-build",
    title: "Mega build: the store chain and its payment server",
    difficulty: "Hard",
    minutes: 80,
    summary: "Static routing across a chain of stores with a summary route, router-on-a-stick at HQ, PAT, and both kinds of ACL in the right places: a standard ACL next to the server, extended ACLs next to the tills.",
    scenario: `Island Mart runs two stores off its head office. Card payments go from each store's till to the payment server at HQ. The card company's rules: only tills and the admin PC may reach the payment server, and tills may reach nothing except the payment server. Every device is at factory defaults; the ISP is live. ${PLAN}`,
    flagWord: "island_mart_secure",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name HQ, STORE1, STORE2 and HQ-SW, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("hq", "HQ"), c.hostname("store1", "STORE1"), c.hostname("store2", "STORE2"), c.hostname("hqsw", "HQ-SW"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "Head office LAN",
        detail: "On HQ-SW: VLAN 10 OFFICE and VLAN 20 SERVERS, Gi0/1 a trunk, Fa0/1–2 in VLAN 10 and Fa0/3 in VLAN 20 (access, PortFast). On HQ: Gi0/1.10 and Gi0/1.20, and DHCP pool OFFICE for VLAN 10 (router .1, DNS 8.8.8.8, .1–.99 excluded).",
        check: c.all(c.trunk("hqsw", "GigabitEthernet0/1"), c.accessPort("hqsw", "FastEthernet0/3", 20), c.dot1q("hq", "GigabitEthernet0/1.20", 20), c.dhcpPool("hq", "172.20.10.0", "172.20.10.1"), c.dhcpLeased("office", "172.20.10.0", MASK24), c.reaches("admin", "172.20.20.10")),
      },
      {
        title: "The WAN links",
        detail: "Address HQ Gi0/0 and Gi0/2, both STORE routers' Gi0/0, Gi0/1 and the STORE1–STORE2 link, and bring everything up.",
        check: c.all(c.ifaceIp("hq", "GigabitEthernet0/2", "10.1.1.1", MASK30), c.ifaceIp("store1", "GigabitEthernet0/2", "10.1.2.1", MASK30), c.ifaceIp("store2", "GigabitEthernet0/1", "172.21.2.1", MASK24), c.reaches("hq", "10.1.1.2"), c.reaches("store1", "10.1.2.2")),
      },
      {
        title: "Static routes and a summary",
        detail: "STORE2: a default route to STORE1. STORE1: a default route to HQ and a route to 172.21.2.0/24 via STORE2. HQ: a default route to the ISP and one summary route, 172.21.0.0/16, via STORE1.",
        check: c.all(
          c.staticRoute("store2", "0.0.0.0", "0.0.0.0", "10.1.2.1"),
          c.staticRoute("store1", "0.0.0.0", "0.0.0.0", "10.1.1.1"),
          c.staticRoute("store1", "172.21.2.0", MASK24, "10.1.2.2"),
          c.staticRoute("hq", "172.21.0.0", "255.255.0.0", "10.1.1.2"),
          c.staticRoute("hq", "0.0.0.0", "0.0.0.0", "203.0.113.1"),
          c.reaches("pos2", "172.20.20.10")
        ),
      },
      {
        title: "Internet for the office",
        detail: "On HQ, PAT VLAN 10 (access list 1, 172.20.10.0/24) to the Gi0/0 address. Tills don't get internet.",
        check: c.all(c.natOverload("hq"), c.aclPermitsNet("hq", "1", "172.20.10.0", "0.0.0.255"), c.reaches("office", "8.8.8.8")),
      },
      {
        title: "Guard the payment server (standard ACL)",
        detail: "Standard ACL PAY-SRV-ACCESS allows the till networks (172.21.0.0/16) and host 172.20.10.50 only. A standard ACL only sees the source, so place it as close to the destination as possible: outbound on Gi0/1.20.",
        check: c.all(c.aclKindIs("hq", "PAY-SRV-ACCESS", "standard"), c.aclApplied("hq", "GigabitEthernet0/1.20", "out", "PAY-SRV-ACCESS"), c.reaches("admin", "172.20.20.10"), c.blocked("office", "172.20.20.10"), c.reaches("office", "8.8.8.8")),
      },
      {
        title: "Tills reach only the server (extended ACL)",
        detail: "Extended ACL POS-ONLY on each store router, inbound on Gi0/1 (as close to the source as possible): the till network may reach host 172.20.20.10 and nothing else.",
        check: c.all(c.aclApplied("store1", "GigabitEthernet0/1", "in", "POS-ONLY"), c.aclApplied("store2", "GigabitEthernet0/1", "in", "POS-ONLY"), c.reaches("pos1", "172.20.20.10"), c.reaches("pos2", "172.20.20.10"), c.blocked("pos1", "172.20.10.50"), c.blocked("pos2", "10.1.1.1")),
      },
      {
        title: "Prove it and save",
        detail: "Ping PAY-SRV from POS-1, POS-2 and ADMIN-PC, ping 8.8.8.8 from OFFICE-PC, then save all four devices.",
        check: c.all(c.reaches("pos1", "172.20.20.10"), c.reaches("pos2", "172.20.20.10"), c.reaches("admin", "172.20.20.10"), c.reaches("office", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, blank("hq", "HQ", "2911"), blank("store1", "STORE1", "2911"), blank("store2", "STORE2", "2911"), blank("hqsw", "HQ-SW", "2960"), isp()],
    links: LINKS,
    start: "hq",
  },

  /* ============ Fix ============ */
  {
    id: "mega-retail-fix",
    title: "Mega fix: card payments down at Store 2",
    difficulty: "Hard",
    minutes: 50,
    summary: "The store chain with five faults: a summary route that summarizes too little, a wrong next hop, a standard ACL facing the wrong way, an extended ACL naming the wrong host and an admin PC in the wrong VLAN.",
    scenario: `Island Mart's network from the build lab is configured, but after an audit 'cleanup' card payments fail. The enable secret on every device is ${SECRET}. Store 2's till can't reach anything at HQ, Store 1's till reaches HQ but payments still fail, the admin PC can't reach the payment server, and HQ's routing table looks short. ${PLAN}`,
    flagWord: "island_mart_paying",
    tasks: [
      {
        title: "Look first",
        detail: "Run show ip route static on HQ and STORE2, show access-lists and show ip interface gi0/1.20 on HQ, and show vlan brief on HQ-SW.",
        check: c.all(c.ran("hq", /^show ip route static$/), c.ran("store2", /^show ip route static$/), c.ran("hq", /^show (ip )?access-lists/), c.ran("hqsw", /^show vlan brief$/)),
      },
      {
        title: "HQ only knows one store",
        detail: "HQ's summary route covers Store 1's tills but not Store 2's. Fix it so one route covers 172.21.0.0/16.",
        check: c.all(c.staticRoute("hq", "172.21.0.0", "255.255.0.0", "10.1.1.2"), c.not(c.staticRoute("hq", "172.21.0.0", MASK24, "10.1.1.2"))),
      },
      {
        title: "Store 2 has no way out",
        detail: "STORE2's default route points at an address that isn't on its link. Fix it.",
        check: c.all(c.staticRoute("store2", "0.0.0.0", "0.0.0.0", "10.1.2.1"), c.not(c.staticRoute("store2", "0.0.0.0", "0.0.0.0", "10.1.2.5"))),
      },
      {
        title: "Payments fail from Store 1",
        detail: "POS-ONLY on STORE1 allows the wrong host. Fix it so POS-1 reaches 172.20.20.10, and still nothing else.",
        check: c.all(c.reaches("pos1", "172.20.20.10"), c.blocked("pos1", "172.20.10.50"), c.aclApplied("store1", "GigabitEthernet0/1", "in", "POS-ONLY")),
      },
      {
        title: "The server ACL faces the wrong way",
        detail: "PAY-SRV-ACCESS is applied in the wrong direction on Gi0/1.20, so the server's own answers are filtered. Fix that.",
        check: c.all(c.aclApplied("hq", "GigabitEthernet0/1.20", "out", "PAY-SRV-ACCESS"), c.not(c.aclApplied("hq", "GigabitEthernet0/1.20", "in")), c.reaches("pos2", "172.20.20.10"), c.blocked("office", "172.20.20.10")),
      },
      {
        title: "The admin PC is locked out",
        detail: "ADMIN-PC's switch port is in the wrong VLAN. Fix it.",
        check: c.all(c.accessPort("hqsw", "FastEthernet0/2", 10), c.reaches("admin", "172.20.20.10")),
      },
      {
        title: "Prove it and save",
        detail: "Ping PAY-SRV from POS-1, POS-2 and ADMIN-PC and 8.8.8.8 from OFFICE-PC, then save all four devices.",
        check: c.all(c.reaches("pos1", "172.20.20.10"), c.reaches("pos2", "172.20.20.10"), c.reaches("admin", "172.20.20.10"), c.reaches("office", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...PCS, derived("hq", "HQ", "2911"), derived("store1", "STORE1", "2911"), derived("store2", "STORE2", "2911"), derived("hqsw", "HQ-SW", "2960"), isp()],
    links: LINKS,
    start: "store2",
  },
];

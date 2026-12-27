import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, pc, type Draft } from "./kit";

const PLAN =
  "Plan. HQ: HQ-R (2911) Gi0/1 to HQ-SW Gi0/1 with subinterfaces for VLAN 10 SCANNERS 10.50.10.0/24, VLAN 20 SERVERS 10.50.20.0/24 and VLAN 99 WLC 10.50.99.0/24 (.1 in each). On HQ-SW (2960): the controller WLC (9800-L) on Gi0/2 (its Tw0/0/0) and the warehouse system WMS-SRV 10.50.20.10 on Fa0/1 (VLAN 20). WLC management is 10.50.99.5/24 on Vlan99. The branch warehouse: HQ-R Gi0/2 10.0.0.1/30 to BR-R Gi0/0 10.0.0.2/30; BR-R Gi0/1 is the AP network 10.60.60.0/24 (.1) through BR-SW, with AP-AISLE1 and AP-AISLE2 on BR-SW Fa0/1–2. OSPF 1, area 0, on both routers (router IDs 1.1.1.1 HQ-R, 2.2.2.2 BR-R). HQ-R is the only DHCP server: for the APs (relayed by BR-R, with option 43 pointing at 10.50.99.5) and for the scanners. The APs run in local mode, so scanner traffic is tunnelled back to the controller and the scanners get HQ addresses in VLAN 10. Wi-Fi: SSID SCANNERS (WLAN ID 1, WPA2-Personal, key Pick-2026) in VLAN 10. SCANNER-1 and SCANNER-2 sit near AP-AISLE1 and AP-AISLE2.";

const LINKS: LabSpec["links"] = [
  ["hqr", "GigabitEthernet0/1", "hqsw", "GigabitEthernet0/1"],
  ["hqr", "GigabitEthernet0/2", "brr", "GigabitEthernet0/0"],
  ["wlc", "TwoGigabitEthernet0/0/0", "hqsw", "GigabitEthernet0/2"],
  ["wms", "FastEthernet0", "hqsw", "FastEthernet0/1"],
  ["brr", "GigabitEthernet0/1", "brsw", "GigabitEthernet0/1"],
  ["ap1", "GigabitEthernet0", "brsw", "FastEthernet0/1"],
  ["ap2", "GigabitEthernet0", "brsw", "FastEthernet0/2"],
];

const HOSTS: LabDeviceSpec[] = [
  pc("wms", "WMS-SRV", "10.50.20.10", "10.50.20.1"),
  { id: "ap1", label: "AP-AISLE1", model: "ap" },
  { id: "ap2", label: "AP-AISLE2", model: "ap" },
  { id: "scan1", label: "SCANNER-1", model: "phone", near: "ap1", wifi: { ssid: "SCANNERS", security: "wpa2-psk", key: "Pick-2026" } },
  { id: "scan2", label: "SCANNER-2", model: "phone", near: "ap2", wifi: { ssid: "SCANNERS", security: "wpa2-psk", key: "Pick-2026" } },
];
const ALL = ["hqr", "hqsw", "brr", "brsw", "wlc"];

export const SCANNERS: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-scanners-wifi-build",
    title: "Mega build: branch APs on a central controller",
    difficulty: "Hard",
    minutes: 100,
    summary: "Lightweight APs at a branch join a controller at HQ across a routed WAN: relayed DHCP with option 43, OSPF, and local-mode APs that tunnel the scanners' traffic back to HQ.",
    scenario: `Island Freight is putting handheld scanners in its branch warehouse. There's no controller at the branch: the APs must join the 9800 at HQ over the WAN, and the scanners must land in the HQ scanners VLAN where the warehouse system lives. Everything is at factory defaults. Put the controller on the network from its CLI, then do the wireless settings in its web GUI (log in with the admin account you create): the CCNA tests the GUI, and the wireless CLI is an optional extra. ${PLAN}`,
    flagWord: "scanners_on_air",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name HQ-R, HQ-SW, BR-R, BR-SW and WLC, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("hqr", "HQ-R"), c.hostname("hqsw", "HQ-SW"), c.hostname("brr", "BR-R"), c.hostname("brsw", "BR-SW"), c.hostname("wlc", "WLC"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "HQ switching and routing",
        detail: "HQ-SW: VLANs 10 SCANNERS, 20 SERVERS and 99 WLC, Gi0/1 and Gi0/2 trunks, Fa0/1 in VLAN 20. HQ-R: subinterfaces Gi0/1.10, .20 and .99.",
        check: c.all(c.vlanNamed("hqsw", 10, "SCANNERS"), c.trunk("hqsw", "GigabitEthernet0/2"), c.accessPort("hqsw", "FastEthernet0/1", 20), c.dot1q("hqr", "GigabitEthernet0/1.99", 99), c.reaches("wms", "10.50.20.1")),
      },
      {
        title: "The WAN and OSPF",
        detail: "Address the HQ-R–BR-R link and BR-R Gi0/1, then run OSPF 1 in area 0 on both routers (router IDs from the plan) for every network they have, with the LAN-facing interfaces passive.",
        check: c.all(c.ifaceIp("brr", "GigabitEthernet0/1", "10.60.60.1", MASK24), c.ifaceIp("hqr", "GigabitEthernet0/2", "10.0.0.1", MASK30), c.ospfNbrFull("hqr", "2.2.2.2"), c.routeIs("hqr", "10.60.60.0", 24, "O"), c.routeIs("brr", "10.50.99.0", 24, "O")),
      },
      {
        title: "The controller",
        detail: "On WLC: VLANs 10 and 99, Tw0/0/0 a trunk, SVI Vlan99 10.50.99.5/24, a default route to 10.50.99.1, Vlan99 as wireless management, and admin with privilege 15.",
        check: c.all(c.ifaceIp("wlc", "Vlan99", "10.50.99.5", MASK24), c.wlcMgmtIs("wlc", "Vlan99"), c.privilegedUser("wlc", "admin"), c.reaches("wlc", "10.60.60.1")),
      },
      {
        title: "DHCP across the WAN",
        detail: "On HQ-R: pool BRANCH-APS for 10.60.60.0/24 (router .1, .1–.20 excluded, option 43 for 10.50.99.5: f104.0a32.6305) and pool SCANNERS for 10.50.10.0/24 (router .1, DNS 8.8.8.8, .1–.20 excluded). On BR-R, relay Gi0/1's DHCP to 10.0.0.1. Both APs must get addresses and join the controller across the WAN.",
        check: c.all(c.option43Has("hqr", "10.60.60.0", "10.50.99.5"), c.helperAddress("brr", "GigabitEthernet0/1", "10.0.0.1"), c.dhcpPool("hqr", "10.50.10.0", "10.50.10.1"), c.apJoined("ap1"), c.apJoined("ap2")),
      },
      {
        title: "The scanners' WLAN",
        detail: "Policy profile SCAN-POL puts clients in VLAN 10. WLAN SCANNERS (ID 1, SSID SCANNERS) is WPA2-Personal with the key Pick-2026, enabled. Policy tag BRANCH-TAG maps SCANNERS to SCAN-POL, and both APs get BRANCH-TAG.",
        gui: ["On WLC, switch to Web GUI and log in with the admin account you created.", "Configuration > Tags & Profiles > Policy > + Add: SCAN-POL, Status ENABLED, Access Policies VLAN0010 > Apply to Device.", "Configuration > Tags & Profiles > WLANs > + Add: SCANNERS, SSID SCANNERS, ID 1, Status ENABLED; Security > Layer2: WPA + WPA2, Auth Key Mgmt PSK only, Pre-Shared Key Pick-2026 > Apply to Device.", "Configuration > Tags & Profiles > Tags, Policy tab > + Add: BRANCH-TAG; WLAN-POLICY Maps + Add: SCANNERS → SCAN-POL > ✓ > Apply to Device.", "Configuration > Wireless > Access Points: click each AP, Tags: Policy BRANCH-TAG > Update & Apply to Device."],
        check: c.all(c.policyVlanIs("wlc", "SCAN-POL", "10"), c.wlanSecurity("wlc", "SCANNERS", "wpa2-psk", "Pick-2026"), c.wlanUp("wlc", "SCANNERS", "SCANNERS", 1), c.tagMaps("wlc", "BRANCH-TAG", "SCANNERS", "SCAN-POL"), c.apTagIs("wlc", "ap1", "BRANCH-TAG"), c.apTagIs("wlc", "ap2", "BRANCH-TAG")),
      },
      {
        title: "Scanners online",
        detail: "Both scanners must be associated with HQ addresses in 10.50.10.0/24 (the branch has no scanner VLAN of its own: local-mode APs tunnel everything to the controller).",
        check: c.all(c.wifiAssociated("scan1", "SCANNERS"), c.wifiAssociated("scan2", "SCANNERS"), c.dhcpLeased("scan1", "10.50.10.0", MASK24), c.dhcpLeased("scan2", "10.50.10.0", MASK24)),
      },
      {
        title: "Prove it and save",
        detail: "Ping WMS-SRV from both scanners, then save all five devices.",
        check: c.all(c.reaches("scan1", "10.50.20.10"), c.reaches("scan2", "10.50.20.10"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, blank("hqr", "HQ-R", "2911"), blank("hqsw", "HQ-SW", "2960"), blank("brr", "BR-R", "2911"), blank("brsw", "BR-SW", "2960"), blank("wlc", "WLC", "9800")],
    links: LINKS,
    start: "hqr",
  },

  /* ============ Fix ============ */
  {
    id: "mega-scanners-wifi-fix",
    title: "Mega fix: the branch APs never join",
    difficulty: "Hard",
    minutes: 60,
    summary: "Branch APs and a central controller, with five faults between them: a missing relay, a route nobody advertises, a wrong option 43, a pruned trunk and a WLAN mapped to the wrong policy.",
    scenario: `The branch scanner network from the build lab was rebuilt after a power cut and nothing works. The enable secret on every device is ${SECRET}; the controller's admin password is Scan-Admin-1. Symptoms: the branch APs have no addresses, and once they do they still don't show up on the controller; when they finally join, scanners connect but get no address, and when that's fixed they get addresses from the wrong range. ${PLAN}`,
    flagWord: "scanners_rescued",
    tasks: [
      {
        title: "Look first",
        detail: "On AP-AISLE1: show ip interface brief and show capwap client rcb. On HQ-R: show ip route ospf and show running-config | section dhcp. On WLC: Monitoring > Wireless > AP Statistics and Configuration > Tags & Profiles > Tags in the web GUI (admin / Scan-Admin-1), or show ap summary and show wireless tag policy detailed BRANCH-TAG.",
        check: c.all(c.ran("ap1", /^show capwap client rcb$/), c.ran("hqr", /^show ip route ospf$/), c.looked("wlc", /^show ap summary$/, "aps"), c.looked("wlc", /^show wireless tag policy detailed branch-tag$/i, "tags")),
      },
      {
        title: "APs have no address",
        detail: "The branch's DHCP requests never leave the branch. Fix it on BR-R.",
        check: c.all(c.helperAddress("brr", "GigabitEthernet0/1", "10.0.0.1")),
      },
      {
        title: "APs can't reach the controller",
        detail: "The APs have addresses but the controller can't route back to them. Find the network OSPF isn't carrying and fix it.",
        check: c.all(c.routeIs("hqr", "10.60.60.0", 24, "O")),
      },
      {
        title: "APs look in the wrong place",
        detail: "With routing fixed, the APs still go to the wrong controller address. Fix option 43 (10.50.99.5 is 0a32.6305).",
        check: c.all(c.option43Has("hqr", "10.60.60.0", "10.50.99.5"), c.apJoined("ap1"), c.apJoined("ap2")),
      },
      {
        title: "Scanners get no address",
        detail: "Scanners associate, but their DHCP never reaches HQ-R. Follow VLAN 10 from the controller.",
        check: c.all(c.allowedIncludes("hqsw", "GigabitEthernet0/2", [10, 99]), c.dhcpLeased("scan1", "10.50.10.0", MASK24)),
      },
      {
        title: "Scanners in the wrong range",
        detail: "BRANCH-TAG maps SCANNERS to the wrong policy profile. Map it to SCAN-POL and renew on both scanners.",
        gui: ["On WLC (Web GUI, admin / Scan-Admin-1): Configuration > Tags & Profiles > Tags > click BRANCH-TAG.", "WLAN-POLICY Maps > + Add: SCANNERS and SCAN-POL > ✓ > Update & Apply to Device.", "On both scanners: ipconfig /renew."],
        check: c.all(c.tagMaps("wlc", "BRANCH-TAG", "SCANNERS", "SCAN-POL"), c.dhcpLeased("scan1", "10.50.10.0", MASK24), c.dhcpLeased("scan2", "10.50.10.0", MASK24)),
      },
      {
        title: "Prove it and save",
        detail: "Ping WMS-SRV from both scanners, then save HQ-R, HQ-SW, BR-R and WLC.",
        check: c.all(c.reaches("scan1", "10.50.20.10"), c.reaches("scan2", "10.50.20.10"), c.saved("hqr"), c.saved("hqsw"), c.saved("brr"), c.saved("wlc")),
      },
    ],
    devices: [...HOSTS, derived("hqr", "HQ-R", "2911"), derived("hqsw", "HQ-SW", "2960"), derived("brr", "BR-R", "2911"), derived("brsw", "BR-SW", "2960"), derived("wlc", "WLC", "9800")],
    links: LINKS,
    start: "brr",
  },
];

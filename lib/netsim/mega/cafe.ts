import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, isp, type Draft } from "./kit";

const PLAN =
  "Plan. VLAN 10 STAFF 10.20.10.0/24, VLAN 20 GUEST 10.20.20.0/24 and VLAN 99 WIRELESS 10.20.99.0/24 (the APs and the controller). R1 routes all three on Gi0/1 subinterfaces (.1 in each), serves DHCP for all three and connects to the ISP on Gi0/0 (203.0.113.2/30, ISP 203.0.113.1). SW1 (2960): Gi0/1 to R1, Gi0/2 to the controller WLC (Catalyst 9800-L) port Tw0/0/0, and the two lightweight APs AP-BAR on Fa0/1 and AP-PATIO on Fa0/2, both access ports in VLAN 99. WLC's management address is 10.20.99.5/24 (Vlan99), gateway 10.20.99.1. Wi-Fi: SSID STAFF (WLAN ID 1) is WPA3-Personal with the key Staff-Wifi-2026 and puts clients in VLAN 10; SSID GUEST (WLAN ID 2) is WPA2-Personal with the key Welcome2026 and puts clients in VLAN 20. The staff laptop STAFF-LAPTOP sits near AP-BAR and the customer phone GUEST-PHONE near AP-PATIO; both already have the right network saved.";

const LINKS: LabSpec["links"] = [
  ["r1", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["wlc", "TwoGigabitEthernet0/0/0", "sw1", "GigabitEthernet0/2"],
  ["apbar", "GigabitEthernet0", "sw1", "FastEthernet0/1"],
  ["appatio", "GigabitEthernet0", "sw1", "FastEthernet0/2"],
];

const WIFI: LabDeviceSpec[] = [
  { id: "apbar", label: "AP-BAR", model: "ap" },
  { id: "appatio", label: "AP-PATIO", model: "ap" },
  { id: "laptop", label: "STAFF-LAPTOP", model: "laptop", near: "apbar", wifi: { ssid: "STAFF", security: "wpa3-sae", key: "Staff-Wifi-2026" } },
  { id: "phone", label: "GUEST-PHONE", model: "phone", near: "appatio", wifi: { ssid: "GUEST", security: "wpa2-psk", key: "Welcome2026" } },
];
const ALL = ["r1", "sw1", "wlc"];

export const CAFE: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-cafe-wifi-build",
    title: "Mega build: Wi-Fi for the harbour café",
    difficulty: "Hard",
    minutes: 90,
    summary: "A Catalyst 9800 controller and two lightweight APs: AP discovery, WPA3 and WPA2 WLANs, policy profiles and tags, AP tagging, and the wired network that carries it all. Configure the controller from its CLI or its web GUI.",
    scenario: `The Harbour Café wants proper Wi-Fi: one secure network for staff tills and laptops, and one for customers that only reaches the internet. You have a router, a switch, a Catalyst 9800 wireless controller and two APs, all straight out of the box. You can configure the controller with its CLI or with its web GUI (switch the WLC tab to Web GUI and log in once you've created a privilege 15 account). ${PLAN}`,
    flagWord: "harbour_cafe_wifi",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name R1, SW1 and WLC, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("r1", "R1"), c.hostname("sw1", "SW1"), c.hostname("wlc", "WLC"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "Switching for wired and wireless",
        detail: "On SW1: VLANs 10 STAFF, 20 GUEST and 99 WIRELESS. Gi0/1 and Gi0/2 are trunks carrying all three; Fa0/1–2 are access ports in VLAN 99 with PortFast (APs in local mode only need their own VLAN).",
        check: c.all(c.vlanNamed("sw1", 10, "STAFF"), c.vlanNamed("sw1", 20, "GUEST"), c.vlanNamed("sw1", 99, "WIRELESS"), c.trunk("sw1", "GigabitEthernet0/1"), c.trunk("sw1", "GigabitEthernet0/2"), c.accessPort("sw1", "FastEthernet0/1", 99), c.accessPort("sw1", "FastEthernet0/2", 99)),
      },
      {
        title: "Routing and DHCP on R1",
        detail: "R1: subinterfaces Gi0/1.10, .20 and .99; DHCP pools STAFF, GUEST and APS for the three VLANs (router .1, DNS 8.8.8.8, .1–.20 excluded in each); a default route to the ISP and PAT for 10.20.0.0/16 (access list 1).",
        check: c.all(c.ifaceIp("r1", "GigabitEthernet0/1.99", "10.20.99.1", MASK24), c.dhcpPool("r1", "10.20.10.0", "10.20.10.1"), c.dhcpPool("r1", "10.20.20.0", "10.20.20.1"), c.dhcpPool("r1", "10.20.99.0", "10.20.99.1"), c.natOverload("r1"), c.reaches("r1", "8.8.8.8")),
      },
      {
        title: "Bring the controller online",
        detail: "On WLC: the same three VLANs, Tw0/0/0 a trunk for them, SVI Vlan99 10.20.99.5/24, a default route to 10.20.99.1, and Vlan99 as the wireless management interface. Then create local user admin with privilege 15 (the web GUI needs it).",
        check: c.all(c.vlan("wlc", 10), c.vlan("wlc", 20), c.trunk("wlc", "TwoGigabitEthernet0/0/0"), c.ifaceIp("wlc", "Vlan99", "10.20.99.5", MASK24), c.wlcMgmtIs("wlc", "Vlan99"), c.privilegedUser("wlc", "admin"), c.reaches("wlc", "10.20.99.1")),
      },
      {
        title: "The APs join",
        detail: "With the controller on the APs' own subnet, they find it by broadcast once they have an address. Check show ap summary on WLC (or Monitoring > Access points in the GUI): both APs must be registered.",
        check: c.all(c.apJoined("apbar"), c.apJoined("appatio"), c.ran("wlc", /^show ap summary$/)),
      },
      {
        title: "Policy profiles",
        detail: "Policy profile STAFF-POLICY puts clients in VLAN 10, GUEST-POLICY in VLAN 20. Both enabled.",
        check: c.all(c.policyVlanIs("wlc", "STAFF-POLICY", "10"), c.policyVlanIs("wlc", "GUEST-POLICY", "20")),
      },
      {
        title: "The two WLANs",
        detail: "WLAN STAFF (ID 1, SSID STAFF): WPA3-Personal (SAE, PMF required, no WPA2, no 802.1X) with the key Staff-Wifi-2026. WLAN GUEST (ID 2, SSID GUEST): WPA2-Personal (PSK, no 802.1X) with the key Welcome2026. Both enabled.",
        check: c.all(c.wlanUp("wlc", "STAFF", "STAFF", 1), c.wlanUp("wlc", "GUEST", "GUEST", 2), c.wlanSecurity("wlc", "STAFF", "wpa3-sae", "Staff-Wifi-2026"), c.wlanSecurity("wlc", "GUEST", "wpa2-psk", "Welcome2026")),
      },
      {
        title: "Tag the APs",
        detail: "Policy tag CAFE-TAG maps STAFF to STAFF-POLICY and GUEST to GUEST-POLICY. Give both APs that tag (find their MAC addresses in show ap summary).",
        check: c.all(c.tagMaps("wlc", "CAFE-TAG", "STAFF", "STAFF-POLICY"), c.tagMaps("wlc", "CAFE-TAG", "GUEST", "GUEST-POLICY"), c.apTagIs("wlc", "apbar", "CAFE-TAG"), c.apTagIs("wlc", "appatio", "CAFE-TAG")),
      },
      {
        title: "Clients on the air",
        detail: "STAFF-LAPTOP and GUEST-PHONE connect on their own once their SSIDs are up. Each must be associated and have an address from its own VLAN (check netsh wlan show interfaces and ipconfig on them, and show wireless client summary on WLC).",
        check: c.all(c.wifiAssociated("laptop", "STAFF"), c.wifiAssociated("phone", "GUEST"), c.dhcpLeased("laptop", "10.20.10.0", MASK24), c.dhcpLeased("phone", "10.20.20.0", MASK24)),
      },
      {
        title: "Customers get only the internet",
        detail: "Extended ACL GUEST-IN, inbound on R1 Gi0/1.20: keep DHCP working, deny anything to 10.20.0.0/16, permit the rest.",
        check: c.all(c.aclApplied("r1", "GigabitEthernet0/1.20", "in", "GUEST-IN"), c.blocked("phone", "10.20.10.1"), c.reaches("phone", "8.8.8.8")),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from STAFF-LAPTOP and from GUEST-PHONE, then save R1, SW1 and WLC.",
        check: c.all(c.reaches("laptop", "8.8.8.8"), c.reaches("phone", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...WIFI, blank("r1", "R1", "2911"), blank("sw1", "SW1", "2960"), blank("wlc", "WLC", "9800"), isp()],
    links: LINKS,
    start: "wlc",
  },

  /* ============ Fix ============ */
  {
    id: "mega-cafe-wifi-fix",
    title: "Mega fix: nobody can get on the café Wi-Fi",
    difficulty: "Hard",
    minutes: 60,
    summary: "The café's controller-based Wi-Fi with six faults across the WLC, the switch and the GUI account: a WLAN left off, a wrong key, an untagged AP, a policy profile in a VLAN that doesn't exist and a trunk that drops the guests.",
    scenario: `The Harbour Café's Wi-Fi from the build lab was 'tidied up' by a contractor. The enable secret on every device is ${SECRET}. The manager reports: the STAFF network doesn't show up at all, and when it did once the laptop said the key was wrong; customers on the patio connect but get no address; and the help desk can't log in to the controller's web GUI with the admin account. Use the WLC's CLI or its web GUI. ${PLAN}`,
    flagWord: "harbour_cafe_wifi_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "On WLC: show ap summary, show wlan summary, show ap tag summary and show wireless client summary. On STAFF-LAPTOP: netsh wlan show interfaces.",
        check: c.all(c.ran("wlc", /^show ap summary$/), c.ran("wlc", /^show wlan summary$/), c.ran("wlc", /^show ap tag summary$/), c.ran("wlc", /^show wireless client summary$/), c.ran("laptop", /^netsh wlan show interfaces?$/)),
      },
      {
        title: "The GUI login fails",
        detail: "The admin account exists but the web GUI refuses it. Fix the account so the GUI accepts it.",
        check: c.privilegedUser("wlc", "admin"),
      },
      {
        title: "STAFF doesn't show up",
        detail: "Find why the STAFF network isn't broadcast and fix it. Once it is, the laptop will tell you about the next problem.",
        check: c.wlanUp("wlc", "STAFF", "STAFF", 1),
      },
      {
        title: "The key is wrong",
        detail: "The laptop has the right key (Staff-Wifi-2026); the WLAN doesn't. Set it again (remember: a WLAN must be disabled while you change its security).",
        check: c.all(c.wlanSecurity("wlc", "STAFF", "wpa3-sae", "Staff-Wifi-2026"), c.wlanUp("wlc", "STAFF", "STAFF", 1), c.wifiAssociated("laptop", "STAFF"), c.dhcpLeased("laptop", "10.20.10.0", MASK24)),
      },
      {
        title: "Patio customers get no address",
        detail: "GUEST-PHONE associates but never gets an address. There are three faults on the way from AP-PATIO to R1: one on the AP's tag, one in a policy profile and one on SW1. Fix all three.",
        check: c.all(c.apTagIs("wlc", "appatio", "CAFE-TAG"), c.policyVlanIs("wlc", "GUEST-POLICY", "20"), c.allowedIncludes("sw1", "GigabitEthernet0/2", [10, 20, 99]), c.dhcpLeased("phone", "10.20.20.0", MASK24)),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from STAFF-LAPTOP and GUEST-PHONE, then save SW1 and WLC.",
        check: c.all(c.reaches("laptop", "8.8.8.8"), c.reaches("phone", "8.8.8.8"), c.blocked("phone", "10.20.10.1"), c.saved("sw1"), c.saved("wlc")),
      },
    ],
    devices: [...WIFI, derived("r1", "R1", "2911"), derived("sw1", "SW1", "2960"), derived("wlc", "WLC", "9800"), isp()],
    links: LINKS,
    start: "wlc",
  },
];

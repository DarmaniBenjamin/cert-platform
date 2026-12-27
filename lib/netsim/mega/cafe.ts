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
    scenario: `The Harbour Café wants proper Wi-Fi: one secure network for staff tills and laptops, and one for customers that only reaches the internet. You have a router, a switch, a Catalyst 9800 wireless controller and two APs, all straight out of the box. Set the controller up on the network from its CLI, then do the wireless settings in its web GUI (switch the WLC tab to Web GUI and log in once you've created a privilege 15 account): the CCNA tests the GUI, and the wireless CLI is an optional extra. ${PLAN}`,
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
        detail: "With the controller on the APs' own subnet, they find it by broadcast once they have an address. Check Monitoring > Wireless > AP Statistics in WLC's web GUI (or show ap summary on the CLI): both APs must be registered.",
        gui: ["On WLC, switch to Web GUI and log in with the admin account you created.", "Monitoring > Wireless > AP Statistics: AP-BAR and AP-PATIO are both listed."],
        check: c.all(c.apJoined("apbar"), c.apJoined("appatio"), c.looked("wlc", /^show ap summary$/, "aps")),
      },
      {
        title: "Policy profiles",
        detail: "Policy profile STAFF-POLICY puts clients in VLAN 10, GUEST-POLICY in VLAN 20. Both enabled.",
        gui: ["Configuration > Tags & Profiles > Policy > + Add: Name STAFF-POLICY, Status ENABLED, Access Policies: VLAN0010 > Apply to Device.", "+ Add again: Name GUEST-POLICY, Status ENABLED, Access Policies: VLAN0020 > Apply to Device."],
        check: c.all(c.policyVlanIs("wlc", "STAFF-POLICY", "10"), c.policyVlanIs("wlc", "GUEST-POLICY", "20")),
      },
      {
        title: "The two WLANs",
        detail: "WLAN STAFF (ID 1, SSID STAFF): WPA3-Personal (SAE, PMF required, no WPA2, no 802.1X) with the key Staff-Wifi-2026. WLAN GUEST (ID 2, SSID GUEST): WPA2-Personal (PSK, no 802.1X) with the key Welcome2026. Both enabled.",
        gui: ["Configuration > Tags & Profiles > WLANs > + Add: Profile Name STAFF, SSID STAFF, WLAN ID 1, Status ENABLED. Security > Layer2: WPA3, Pre-Shared Key Staff-Wifi-2026 > Apply to Device.", "+ Add again: Profile Name GUEST, SSID GUEST, WLAN ID 2, Status ENABLED. Security > Layer2: WPA + WPA2, Auth Key Mgmt PSK only, Pre-Shared Key Welcome2026 > Apply to Device."],
        check: c.all(c.wlanUp("wlc", "STAFF", "STAFF", 1), c.wlanUp("wlc", "GUEST", "GUEST", 2), c.wlanSecurity("wlc", "STAFF", "wpa3-sae", "Staff-Wifi-2026"), c.wlanSecurity("wlc", "GUEST", "wpa2-psk", "Welcome2026")),
      },
      {
        title: "Tag the APs",
        detail: "Policy tag CAFE-TAG maps STAFF to STAFF-POLICY and GUEST to GUEST-POLICY. Give both APs that tag (Configuration > Wireless > Access Points in the GUI; on the CLI, find their MAC addresses in show ap summary).",
        gui: ["Configuration > Tags & Profiles > Tags, Policy tab > + Add: Name CAFE-TAG.", "WLAN-POLICY Maps > + Add: STAFF and STAFF-POLICY > ✓, then + Add: GUEST and GUEST-POLICY > ✓ > Apply to Device.", "Configuration > Wireless > Access Points: click each AP, General tab, Tags: Policy CAFE-TAG > Update & Apply to Device."],
        check: c.all(c.tagMaps("wlc", "CAFE-TAG", "STAFF", "STAFF-POLICY"), c.tagMaps("wlc", "CAFE-TAG", "GUEST", "GUEST-POLICY"), c.apTagIs("wlc", "apbar", "CAFE-TAG"), c.apTagIs("wlc", "appatio", "CAFE-TAG")),
      },
      {
        title: "Clients on the air",
        detail: "STAFF-LAPTOP and GUEST-PHONE connect on their own once their SSIDs are up. Each must be associated and have an address from its own VLAN (check ipconfig on them, and Monitoring > Wireless > Clients on WLC).",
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
    scenario: `The Harbour Café's Wi-Fi from the build lab was 'tidied up' by a contractor. The enable secret on every device is ${SECRET}. The manager reports: the STAFF network doesn't show up at all, and when it did once the laptop said the key was wrong; customers on the patio connect but get no address; and the help desk can't log in to the controller's web GUI with the admin account. Use the WLC's web GUI for the wireless settings once you can log in (the CLI works too). ${PLAN}`,
    flagWord: "harbour_cafe_wifi_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "The GUI login is broken (that's the next task), so look with the CLI this time. On WLC: show ap summary, show wlan summary, show ap tag summary and show wireless client summary. On STAFF-LAPTOP: ipconfig.",
        check: c.all(c.looked("wlc", /^show ap summary$/, "aps"), c.looked("wlc", /^show wlan summary$/, "wlans"), c.looked("wlc", /^show ap tag summary$/, "aptags"), c.looked("wlc", /^show wireless client summary$/, "clients"), c.ran("laptop", /^ipconfig/)),
      },
      {
        title: "The GUI login fails",
        detail: "The admin account exists but the web GUI refuses it. Fix the account so the GUI accepts it.",
        check: c.privilegedUser("wlc", "admin"),
      },
      {
        title: "STAFF doesn't show up",
        detail: "Find why the STAFF network isn't broadcast and fix it (the web GUI works now). Once it is, the laptop will tell you about the next problem.",
        gui: ["Switch WLC to Web GUI and log in as admin.", "Configuration > Tags & Profiles > WLANs > click STAFF. General tab: Status ENABLED > Update & Apply to Device."],
        check: c.wlanUp("wlc", "STAFF", "STAFF", 1),
      },
      {
        title: "The key is wrong",
        detail: "The laptop has the right key (Staff-Wifi-2026); the WLAN doesn't. Set it again. (On the CLI a WLAN must be disabled while you change its security; the GUI does that for you.)",
        gui: ["Configuration > Tags & Profiles > WLANs > click STAFF.", "Security tab > Layer2: WPA3, Pre-Shared Key Staff-Wifi-2026 > Update & Apply to Device."],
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

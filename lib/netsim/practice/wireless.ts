import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, dev, ifc, on, type Practice } from "./kit";

/*
 * Wireless on a Catalyst 9800 controller (WLC), one idea per lab. The wired network around it
 * already works: R1 routes the VLANs on Gi0/1 subinterfaces and hands out addresses, SW1
 * trunks them to R1 and to the controller.
 *
 *   VLAN 10 STAFF 10.40.10.0/24 · VLAN 20 GUEST 10.40.20.0/24 · VLAN 99 WIRELESS 10.40.99.0/24
 *   (and, in the joining lab, VLAN 50 APS 10.40.50.0/24 for the access points)
 *   R1 Gi0/1 ── SW1 Gi0/1 (trunk) · WLC Tw0/0/0 ── SW1 Gi0/2 (trunk) · AP1 Fa0/1, AP2 Fa0/2
 */

const pool = (name: string, net: string, extra: string[] = []) => [`ip dhcp excluded-address ${net}.1 ${net}.20`, `ip dhcp pool ${name}`, `network ${net}.0 255.255.255.0`, `default-router ${net}.1`, "dns-server 8.8.8.8", ...extra, "exit"];
const subif = (vlan: number, net: string) => [`interface gigabitethernet0/1.${vlan}`, `encapsulation dot1q ${vlan}`, `ip address ${net}.1 255.255.255.0`];

const r1 = (apVlan: 99 | 50) => [
  "interface gigabitethernet0/1",
  "no shutdown",
  ...subif(10, "10.40.10"),
  ...subif(20, "10.40.20"),
  ...subif(99, "10.40.99"),
  ...(apVlan === 50 ? subif(50, "10.40.50") : []),
  "exit",
  ...pool("STAFF", "10.40.10"),
  ...pool("GUEST", "10.40.20"),
  ...(apVlan === 99 ? pool("APS", "10.40.99") : pool("APS", "10.40.50")),
];
const vlans = (apVlan: 99 | 50) => ["vlan 10", "name STAFF", "vlan 20", "name GUEST", "vlan 99", "name WIRELESS", ...(apVlan === 50 ? ["vlan 50", "name APS"] : []), "exit"];
const sw1 = (apVlan: 99 | 50) => [
  ...vlans(apVlan),
  "interface gigabitethernet0/1",
  "switchport mode trunk",
  "interface gigabitethernet0/2",
  "switchport mode trunk",
  "interface fastethernet0/1",
  "switchport mode access",
  `switchport access vlan ${apVlan}`,
  "spanning-tree portfast",
  "interface fastethernet0/2",
  "switchport mode access",
  `switchport access vlan ${apVlan}`,
  "spanning-tree portfast",
  "exit",
];
const wlc = (apVlan: 99 | 50, mgmt = true) => [
  ...vlans(apVlan),
  "interface twogigabitethernet0/0/0",
  "switchport mode trunk",
  ...ifc("vlan 99", "10.40.99.5", MASK24),
  "exit",
  "ip route 0.0.0.0 0.0.0.0 10.40.99.1",
  ...(mgmt ? ["wireless management interface vlan 99"] : []),
  "username admin privilege 15 secret Wlc-Admin-1",
];

const LINKS: Practice["links"] = [
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["wlc", "TwoGigabitEthernet0/0/0", "sw1", "GigabitEthernet0/2"],
  ["ap1", "GigabitEthernet0", "sw1", "FastEthernet0/1"],
  ["ap2", "GigabitEthernet0", "sw1", "FastEthernet0/2"],
];

type Wifi = NonNullable<Extract<LabDeviceSpec, { wifi?: unknown }>["wifi"]>;
const devices = (apVlan: 99 | 50, clients: { id: string; label: string; model: "laptop" | "phone"; near: string; wifi: Wifi }[], mgmt = true): LabDeviceSpec[] => [
  { id: "ap1", label: "AP-LOBBY", model: "ap" },
  { id: "ap2", label: "AP-OFFICE", model: "ap" },
  ...clients,
  dev("r1", "R1", "2911", r1(apVlan)),
  dev("sw1", "SW1", "2960", sw1(apVlan)),
  dev("wlc", "WLC", "9800", wlc(apVlan, mgmt)),
];

const NET =
  "Network. VLAN 10 STAFF 10.40.10.0/24, VLAN 20 GUEST 10.40.20.0/24 and VLAN 99 WIRELESS 10.40.99.0/24. R1 routes them on Gi0/1 subinterfaces (.1) and is the DHCP server for all of them. SW1 trunks them to R1 (Gi0/1) and to the controller WLC, a Catalyst 9800 (Gi0/2 to Tw0/0/0). WLC's management address is 10.40.99.5 (Vlan99, the wireless management interface). The access points AP-LOBBY (SW1 Fa0/1) and AP-OFFICE (Fa0/2) are lightweight APs in local mode. Configure the controller in its web GUI (the WLC tab opens on it; log in as admin / Wlc-Admin-1): that's what the CCNA tests. Its CLI works too, as an optional extra.";

/* ---------------------------------------------------------------- 1. a first WLAN */

const FIRST_DEVICES = devices(99, [{ id: "laptop", label: "STAFF-LAPTOP", model: "laptop", near: "ap1", wifi: { ssid: "OFFICE", security: "wpa2-psk", key: "Office-Wifi-26" } }]);
const FIRST_POLICY = ["wireless profile policy default-policy-profile", "vlan 10", "no shutdown", "exit"];
const FIRST_WLAN = ["wlan OFFICE 1 OFFICE", "no security wpa akm dot1x", "security wpa akm psk", "security wpa psk set-key ascii 0 Office-Wifi-26", "no shutdown", "exit"];

/* ---------------------------------------------------------------- 2. two WLANs, two VLANs */

const TWO_DEVICES = devices(99, [
  { id: "laptop", label: "STAFF-LAPTOP", model: "laptop", near: "ap1", wifi: { ssid: "STAFF", security: "wpa3-sae", key: "Staff-Wifi-26" } },
  { id: "phone", label: "GUEST-PHONE", model: "phone", near: "ap2", wifi: { ssid: "GUEST", security: "wpa2-psk", key: "Guest-Wifi-26" } },
]);
const TWO_POLICIES = ["wireless profile policy STAFF-POL", "vlan 10", "no shutdown", "wireless profile policy GUEST-POL", "vlan 20", "no shutdown", "exit"];
const TWO_STAFF = ["wlan STAFF 1 STAFF", "no security wpa akm dot1x", "no security wpa wpa2", "security wpa wpa3", "security wpa akm sae", "security pmf mandatory", "security wpa psk set-key ascii 0 Staff-Wifi-26", "no shutdown", "exit"];
const TWO_GUEST = ["wlan GUEST 2 GUEST", "no security wpa akm dot1x", "security wpa akm psk", "security wpa psk set-key ascii 0 Guest-Wifi-26", "no shutdown", "exit"];
const TWO_TAG = ["wireless tag policy OFFICE-TAG", "wlan STAFF policy STAFF-POL", "wlan GUEST policy GUEST-POL", "exit"];
const TWO_APS = ["ap {mac:ap1}", "policy-tag OFFICE-TAG", "ap {mac:ap2}", "policy-tag OFFICE-TAG", "exit"];

/* ---------------------------------------------------------------- 3. getting APs to join */

const JOIN_DEVICES = devices(50, [{ id: "laptop", label: "STAFF-LAPTOP", model: "laptop", near: "ap2", wifi: { ssid: "OFFICE", security: "wpa2-psk", key: "Office-Wifi-26" } }]);
const JOIN_NET =
  "Network. VLAN 10 STAFF 10.40.10.0/24, VLAN 20 GUEST 10.40.20.0/24, VLAN 50 APS 10.40.50.0/24 (the access points) and VLAN 99 WIRELESS 10.40.99.0/24 (the controller). R1 routes all four on Gi0/1 subinterfaces (.1) and is the DHCP server for VLANs 10, 20 and 50. SW1 trunks them to R1 (Gi0/1) and to the controller WLC, a Catalyst 9800 (Gi0/2 to Tw0/0/0); AP-LOBBY (Fa0/1) and AP-OFFICE (Fa0/2) are lightweight APs in VLAN 50. WLC's address is 10.40.99.5 on Vlan99. Because the APs aren't on the controller's subnet, they can't find it by broadcast: DHCP option 43 has to tell them where it is. Option 43 for one controller is the hex f1 (type), 04 (length: 4 bytes per controller), then the controller's address in hex: 10.40.99.5 is 0a.28.63.05, so f104.0a28.6305. Configure the controller in its web GUI (the WLC tab opens on it; log in as admin / Wlc-Admin-1): that's what the CCNA tests. Its CLI works too, as an optional extra.";

export const WIRELESS_PRACTICE: Practice[] = [
  {
    id: "p-wlc-first-wlan",
    topic: "Services",
    student: ["wlc"],
    devices: FIRST_DEVICES,
    links: LINKS,
    start: "wlc",
    build: {
      title: "WLC practice: your first WLAN",
      difficulty: "Medium",
      minutes: 20,
      summary: "Two APs have joined a Catalyst 9800 controller but broadcast nothing yet. Create a WPA2-Personal WLAN and put its clients in the staff VLAN.",
      scenario: `The office wants one Wi-Fi network: SSID OFFICE, WPA2-Personal with the key Office-Wifi-26, for staff in VLAN 10. STAFF-LAPTOP already has OFFICE saved and connects as soon as it's on the air. The APs have no policy tag of their own, so they use default-policy-tag, which sends WLAN IDs 1 to 16 to default-policy-profile. ${NET}`,
      flagWord: "first_wlan",
      tasks: [
        {
          title: "See what you have",
          detail: "On WLC: Monitoring > Wireless > AP Statistics (both APs registered) and Configuration > Tags & Profiles > WLANs (no WLANs yet). On the CLI: show ap summary and show wlan summary.",
          gui: ["Open the WLC tab, pick Web GUI and log in as admin / Wlc-Admin-1.", "Monitoring > Wireless > AP Statistics: AP-LOBBY and AP-OFFICE are registered.", "Configuration > Tags & Profiles > WLANs: the list is empty."],
          check: c.all(c.looked("wlc", /^show ap summary$/, "aps"), c.looked("wlc", /^show wlan summary$/, "wlans")),
          do: on("wlc", "show ap summary", "show wlan summary"),
        },
        {
          title: "Pick the VLAN",
          detail: "Clients of a WLAN go into the VLAN of the policy profile it's mapped to. Set default-policy-profile to VLAN 10 and make sure it's enabled.",
          gui: ["Configuration > Tags & Profiles > Policy > click default-policy-profile.", "General tab: Status ENABLED. Access Policies tab: VLAN/VLAN Group VLAN0010 > Update & Apply to Device."],
          check: c.policyVlanIs("wlc", "default-policy-profile", "10"),
          do: on("wlc", ...FIRST_POLICY),
        },
        {
          title: "Create the WLAN",
          detail: "WLAN OFFICE, ID 1, SSID OFFICE, WPA2-Personal with the key Office-Wifi-26, enabled. (On the CLI, a new WLAN starts as WPA2-Enterprise: switch the key management to PSK before you set the key, then no shutdown.)",
          gui: ["Configuration > Tags & Profiles > WLANs > + Add.", "General tab: Profile Name OFFICE, SSID OFFICE, WLAN ID 1, Status ENABLED.", "Security tab > Layer2: WPA + WPA2; under Auth Key Mgmt untick 802.1X and tick PSK; Pre-Shared Key Office-Wifi-26 > Apply to Device."],
          check: c.all(c.wlanUp("wlc", "OFFICE", "OFFICE", 1), c.wlanSecurity("wlc", "OFFICE", "wpa2-psk", "Office-Wifi-26")),
          do: on("wlc", ...FIRST_WLAN, "show wlan summary"),
        },
        {
          title: "Verify",
          detail: "STAFF-LAPTOP joins OFFICE and gets an address from VLAN 10 (ipconfig on the laptop; Monitoring > Wireless > Clients on WLC). Then ping its gateway 10.40.10.1 from the laptop.",
          gui: ["On WLC: Monitoring > Wireless > Clients shows STAFF-LAPTOP on OFFICE.", "On STAFF-LAPTOP: ipconfig (an address in 10.40.10.0/24), then ping 10.40.10.1."],
          check: c.all(c.wifiAssociated("laptop", "OFFICE"), c.dhcpLeased("laptop", "10.40.10.0", MASK24), c.reaches("laptop", "10.40.10.1")),
          do: [...on("laptop", "ipconfig", "ping 10.40.10.1"), ...on("wlc", "show wireless client summary")],
        },
      ],
    },
    fix: {
      title: "WLC troubleshooting: the office Wi-Fi is gone",
      difficulty: "Medium",
      minutes: 20,
      summary: "The OFFICE network from the build lab has three faults: it isn't broadcast, the laptop says the key is wrong, and once it joins it gets the wrong address.",
      scenario: `The OFFICE Wi-Fi (SSID OFFICE, WPA2-Personal, key Office-Wifi-26, VLAN 10) stopped working after someone 'tidied up' the controller. Staff say the network has vanished; when it showed up for a moment the laptop rejected the key. Fix the controller only. ${NET}`,
      flagWord: "first_wlan_fixed",
      faults: [
        { device: "wlc", add: ["wlan OFFICE", "shutdown", "security wpa psk set-key ascii 0 Office-Wifi-25", "exit"] },
        { device: "wlc", after: "wireless profile policy default-policy-profile", find: "vlan 10", with: ["vlan 1"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "On WLC: Configuration > Tags & Profiles > WLANs and Configuration > Tags & Profiles > Policy (on the CLI: show wlan summary and show wireless profile policy summary). On STAFF-LAPTOP: ipconfig.",
          gui: ["Open the WLC tab, pick Web GUI and log in as admin / Wlc-Admin-1.", "Configuration > Tags & Profiles > WLANs: look at OFFICE's status and security.", "Configuration > Tags & Profiles > Policy > click default-policy-profile: look at the VLAN on the Access Policies tab (then Cancel).", "On STAFF-LAPTOP: ipconfig."],
          check: c.all(c.looked("wlc", /^show wlan summary$/, "wlans"), c.looked("wlc", /^show wireless profile policy summary$/, "policy"), c.ran("laptop", /^ipconfig/)),
          do: [...on("wlc", "show wlan summary", "show wireless profile policy summary"), ...on("laptop", "ipconfig")],
        },
        {
          title: "Not broadcast",
          detail: "Find why OFFICE isn't on the air and fix it.",
          gui: ["Configuration > Tags & Profiles > WLANs > click OFFICE.", "General tab: Status ENABLED > Update & Apply to Device."],
          check: c.wlanUp("wlc", "OFFICE", "OFFICE", 1),
          do: on("wlc", "wlan OFFICE", "no shutdown", "exit"),
        },
        {
          title: "Wrong key",
          detail: "The laptop's key Office-Wifi-26 is right. Put it back on the WLAN. (On the CLI a WLAN must be shut down while you change its security; the GUI does that for you.)",
          gui: ["Configuration > Tags & Profiles > WLANs > click OFFICE.", "Security tab > Layer2: Pre-Shared Key Office-Wifi-26 > Update & Apply to Device.", "On STAFF-LAPTOP: ipconfig (it's connected now)."],
          check: c.all(c.wlanSecurity("wlc", "OFFICE", "wpa2-psk", "Office-Wifi-26"), c.wlanUp("wlc", "OFFICE", "OFFICE", 1), c.wifiAssociated("laptop", "OFFICE")),
          do: [...on("wlc", "wlan OFFICE", "shutdown", "security wpa psk set-key ascii 0 Office-Wifi-26", "no shutdown", "exit"), ...on("laptop", "ipconfig")],
        },
        {
          title: "Wrong address",
          detail: "The laptop now joins but doesn't get a staff address. Fix it so it lands in VLAN 10, then ping 10.40.10.1 from the laptop.",
          gui: ["Configuration > Tags & Profiles > Policy > click default-policy-profile.", "Access Policies tab: VLAN/VLAN Group VLAN0010 > Update & Apply to Device.", "On STAFF-LAPTOP: ipconfig /renew, then ping 10.40.10.1."],
          check: c.all(c.policyVlanIs("wlc", "default-policy-profile", "10"), c.dhcpLeased("laptop", "10.40.10.0", MASK24), c.reaches("laptop", "10.40.10.1")),
          do: [...on("wlc", "wireless profile policy default-policy-profile", "vlan 10", "exit"), ...on("laptop", "ipconfig /renew", "ping 10.40.10.1")],
        },
      ],
    },
  },
  {
    id: "p-wlc-two-wlans",
    topic: "Services",
    student: ["wlc"],
    devices: TWO_DEVICES,
    links: LINKS,
    start: "wlc",
    build: {
      title: "WLC practice: staff and guests on their own VLANs",
      difficulty: "Hard",
      minutes: 30,
      summary: "Two WLANs (WPA3 for staff, WPA2 for guests), two policy profiles, a policy tag that ties them together, and the tag on both APs.",
      scenario: `Staff and guests need separate Wi-Fi. SSID STAFF (WLAN ID 1): WPA3-Personal with the key Staff-Wifi-26, clients in VLAN 10. SSID GUEST (WLAN ID 2): WPA2-Personal with the key Guest-Wifi-26, clients in VLAN 20. STAFF-LAPTOP (near AP-LOBBY) and GUEST-PHONE (near AP-OFFICE) already have their networks saved. On a 9800, a WLAN only goes on the air through a policy tag: the tag maps each WLAN to a policy profile (which holds the VLAN), and each AP is given a tag. ${NET}`,
      flagWord: "two_wlans",
      tasks: [
        {
          title: "Two policy profiles",
          detail: "STAFF-POL puts clients in VLAN 10, GUEST-POL in VLAN 20. Enable both.",
          gui: ["Open the WLC tab, pick Web GUI and log in as admin / Wlc-Admin-1.", "Configuration > Tags & Profiles > Policy > + Add. General tab: Name STAFF-POL, Status ENABLED. Access Policies tab: VLAN/VLAN Group VLAN0010 > Apply to Device.", "+ Add again: Name GUEST-POL, Status ENABLED, Access Policies: VLAN0020 > Apply to Device."],
          check: c.all(c.policyVlanIs("wlc", "STAFF-POL", "10"), c.policyVlanIs("wlc", "GUEST-POL", "20")),
          do: on("wlc", ...TWO_POLICIES),
        },
        {
          title: "WLAN STAFF: WPA3",
          detail: "WLAN STAFF, ID 1, SSID STAFF, WPA3-Personal (SAE) with the key Staff-Wifi-26, enabled. WPA3 requires PMF (Protected Management Frames) set to mandatory: the GUI sets it for you. (On the CLI: turn off WPA2 and 802.1X, turn on WPA3 with SAE key management, and set PMF mandatory yourself.)",
          gui: ["Configuration > Tags & Profiles > WLANs > + Add. General tab: Profile Name STAFF, SSID STAFF, WLAN ID 1, Status ENABLED.", "Security tab > Layer2: WPA3 (it ticks SAE and sets PMF to Required for you); Pre-Shared Key Staff-Wifi-26 > Apply to Device."],
          check: c.all(c.wlanUp("wlc", "STAFF", "STAFF", 1), c.wlanSecurity("wlc", "STAFF", "wpa3-sae", "Staff-Wifi-26")),
          do: on("wlc", ...TWO_STAFF),
        },
        {
          title: "WLAN GUEST: WPA2",
          detail: "WLAN GUEST, ID 2, SSID GUEST. WPA2-Personal (PSK, no 802.1X) with the key Guest-Wifi-26. Enable it.",
          gui: ["Configuration > Tags & Profiles > WLANs > + Add. General tab: Profile Name GUEST, SSID GUEST, WLAN ID 2, Status ENABLED.", "Security tab > Layer2: WPA + WPA2; under Auth Key Mgmt untick 802.1X and tick PSK; Pre-Shared Key Guest-Wifi-26 > Apply to Device."],
          check: c.all(c.wlanUp("wlc", "GUEST", "GUEST", 2), c.wlanSecurity("wlc", "GUEST", "wpa2-psk", "Guest-Wifi-26")),
          do: on("wlc", ...TWO_GUEST, "show wlan summary"),
        },
        {
          title: "The policy tag",
          detail: "Policy tag OFFICE-TAG maps STAFF to STAFF-POL and GUEST to GUEST-POL.",
          gui: ["Configuration > Tags & Profiles > Tags, Policy tab > + Add: Name OFFICE-TAG.", "WLAN-POLICY Maps > + Add: WLAN Profile STAFF, Policy Profile STAFF-POL > ✓. + Add again: GUEST and GUEST-POL > ✓.", "Apply to Device."],
          check: c.all(c.tagMaps("wlc", "OFFICE-TAG", "STAFF", "STAFF-POL"), c.tagMaps("wlc", "OFFICE-TAG", "GUEST", "GUEST-POL")),
          do: on("wlc", ...TWO_TAG),
        },
        {
          title: "Tag the APs",
          detail: "Give both APs the tag OFFICE-TAG: Configuration > Wireless > Access Points in the GUI. (On the CLI, APs are tagged by their Ethernet MAC address: find it in show ap summary, then ap <mac> and policy-tag OFFICE-TAG.)",
          gui: ["Configuration > Wireless > Access Points.", "Click AP-LOBBY. General tab, Tags: Policy OFFICE-TAG > Update & Apply to Device. Then the same for AP-OFFICE."],
          check: c.all(c.apTagIs("wlc", "ap1", "OFFICE-TAG"), c.apTagIs("wlc", "ap2", "OFFICE-TAG")),
          do: [...on("wlc", "show ap summary"), ...on("wlc", ...TWO_APS, "show ap tag summary")],
        },
        {
          title: "Verify",
          detail: "STAFF-LAPTOP joins STAFF with a VLAN 10 address and GUEST-PHONE joins GUEST with a VLAN 20 address. Ping each one's gateway (10.40.10.1 and 10.40.20.1).",
          gui: ["On WLC: Monitoring > Wireless > Clients shows STAFF-LAPTOP on STAFF and GUEST-PHONE on GUEST.", "On STAFF-LAPTOP: ping 10.40.10.1. On GUEST-PHONE: ping 10.40.20.1."],
          check: c.all(c.wifiAssociated("laptop", "STAFF"), c.wifiAssociated("phone", "GUEST"), c.dhcpLeased("laptop", "10.40.10.0", MASK24), c.dhcpLeased("phone", "10.40.20.0", MASK24), c.reaches("laptop", "10.40.10.1"), c.reaches("phone", "10.40.20.1")),
          do: [...on("laptop", "ipconfig", "ping 10.40.10.1"), ...on("phone", "ipconfig", "ping 10.40.20.1"), ...on("wlc", "show wireless client summary")],
        },
      ],
    },
    fix: {
      title: "WLC troubleshooting: guests in the staff VLAN",
      difficulty: "Hard",
      minutes: 30,
      summary: "The two-WLAN office from the build lab with three faults: one AP lost its tag, the tag sends guests to the wrong profile, and the staff WLAN's security no longer matches the laptops.",
      scenario: `The office's two networks from the build lab (STAFF: WPA3-Personal, key Staff-Wifi-26, VLAN 10; GUEST: WPA2-Personal, key Guest-Wifi-26, VLAN 20) are misbehaving. Staff laptops near AP-LOBBY can't connect at all, and guests near AP-OFFICE see only the guest network and get addresses from the staff VLAN, which they should never reach. Fix the controller only. ${NET}`,
      flagWord: "two_wlans_fixed",
      faults: [
        { device: "wlc", add: ["ap {mac:ap1}", "no policy-tag", "exit"] },
        { device: "wlc", find: "wlan GUEST policy GUEST-POL", with: ["wlan GUEST policy STAFF-POL"] },
        { device: "wlc", add: ["wlan STAFF", "shutdown", "no security wpa wpa3", "no security wpa akm sae", "security wpa wpa2", "security wpa akm psk", "no shutdown", "exit"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "On WLC: Configuration > Wireless > Access Points, Configuration > Tags & Profiles > Tags and Configuration > Tags & Profiles > WLANs (on the CLI: show ap tag summary, show wireless tag policy detailed OFFICE-TAG and show wlan id 1).",
          gui: ["Open the WLC tab, pick Web GUI and log in as admin / Wlc-Admin-1.", "Configuration > Wireless > Access Points: which policy tag does each AP use?", "Configuration > Tags & Profiles > Tags > click OFFICE-TAG: which policy profile is GUEST mapped to? (then Cancel)", "Configuration > Tags & Profiles > WLANs: what security does STAFF use?"],
          check: c.all(c.looked("wlc", /^show ap tag summary$/, "aptags"), c.looked("wlc", /^show wireless tag policy detailed office-tag$/i, "tags"), c.looked("wlc", /^show wlan id 1$/, "wlans")),
          do: on("wlc", "show ap tag summary", "show wireless tag policy detailed OFFICE-TAG", "show wlan id 1"),
        },
        {
          title: "AP-LOBBY",
          detail: "AP-LOBBY only broadcasts what default-policy-tag gives it. Give it the office tag again.",
          gui: ["Configuration > Wireless > Access Points > click AP-LOBBY. General tab, Tags: Policy OFFICE-TAG > Update & Apply to Device."],
          check: c.apTagIs("wlc", "ap1", "OFFICE-TAG"),
          do: on("wlc", "ap {mac:ap1}", "policy-tag OFFICE-TAG", "exit"),
        },
        {
          title: "Guests in the wrong VLAN",
          detail: "Fix the tag so guests land in VLAN 20 again (renew the phone's address afterwards with ipconfig /renew).",
          gui: ["Configuration > Tags & Profiles > Tags, Policy tab > click OFFICE-TAG.", "WLAN-POLICY Maps > + Add: WLAN Profile GUEST, Policy Profile GUEST-POL > ✓ (it replaces GUEST's old map) > Update & Apply to Device.", "On GUEST-PHONE: ipconfig /renew."],
          check: c.all(c.tagMaps("wlc", "OFFICE-TAG", "GUEST", "GUEST-POL"), c.dhcpLeased("phone", "10.40.20.0", MASK24)),
          do: [...on("wlc", "wireless tag policy OFFICE-TAG", "no wlan GUEST policy STAFF-POL", "wlan GUEST policy GUEST-POL", "exit"), ...on("phone", "ipconfig /renew")],
        },
        {
          title: "Staff can't connect",
          detail: "The laptops are set for WPA3-Personal. Make the STAFF WLAN match them again: WPA3 with SAE only, PMF mandatory, key Staff-Wifi-26.",
          gui: ["Configuration > Tags & Profiles > WLANs > click STAFF.", "Security tab > Layer2: WPA3 (SAE ticked, PMF Required); Pre-Shared Key Staff-Wifi-26 > Update & Apply to Device.", "On STAFF-LAPTOP: ipconfig."],
          check: c.all(c.wlanSecurity("wlc", "STAFF", "wpa3-sae", "Staff-Wifi-26"), c.wlanUp("wlc", "STAFF", "STAFF", 1), c.wifiAssociated("laptop", "STAFF"), c.dhcpLeased("laptop", "10.40.10.0", MASK24)),
          do: [...on("wlc", "wlan STAFF", "shutdown", "no security wpa akm psk", "no security wpa wpa2", "security wpa wpa3", "security wpa akm sae", "security pmf mandatory", "no shutdown", "exit"), ...on("laptop", "ipconfig")],
        },
        {
          title: "Verify",
          detail: "Ping 10.40.10.1 from STAFF-LAPTOP and 10.40.20.1 from GUEST-PHONE.",
          check: c.all(c.reaches("laptop", "10.40.10.1"), c.reaches("phone", "10.40.20.1")),
          do: [...on("laptop", "ping 10.40.10.1"), ...on("phone", "ping 10.40.20.1")],
        },
      ],
    },
  },
  {
    id: "p-wlc-ap-join",
    topic: "Services",
    student: ["r1", "wlc"],
    devices: JOIN_DEVICES,
    links: LINKS,
    start: "r1",
    build: {
      title: "WLC practice: help the APs find the controller",
      difficulty: "Medium",
      minutes: 25,
      summary: "The APs are on their own VLAN, away from the controller, so they can't find it. Point them at it with DHCP option 43, then give them something to broadcast.",
      scenario: `Two new APs are plugged in and have addresses, but neither has joined the controller, so no Wi-Fi is broadcast. Get them registered, then put SSID OFFICE (WLAN ID 1, WPA2-Personal, key Office-Wifi-26) on the air for staff in VLAN 10. STAFF-LAPTOP, near AP-OFFICE, already has OFFICE saved. ${JOIN_NET}`,
      flagWord: "ap_join",
      tasks: [
        {
          title: "Why they don't join",
          detail: "On WLC: Monitoring > Wireless > AP Statistics (on the CLI: show ap summary): no APs. On AP-LOBBY: show ip interface brief (it has a VLAN 50 address) and show capwap client rcb (it hasn't found a controller).",
          gui: ["On WLC: open the WLC tab, pick Web GUI and log in as admin / Wlc-Admin-1.", "Monitoring > Wireless > AP Statistics: no APs have joined.", "On AP-LOBBY: show ip interface brief (a VLAN 50 address) and show capwap client rcb (no controller found)."],
          check: c.all(c.looked("wlc", /^show ap summary$/, "aps"), c.ran("ap1", /^show capwap client rcb$/)),
          do: [...on("wlc", "show ap summary"), ...on("ap1", "show ip interface brief", "show capwap client rcb")],
        },
        {
          title: "Option 43",
          detail: "On R1, add option 43 to the APS pool: option 43 hex f104.0a28.6305 (type f1, length 04, then 10.40.99.5 in hex).",
          check: c.option43Has("r1", "10.40.50.0", "10.40.99.5"),
          do: on("r1", "ip dhcp pool APS", "option 43 hex f104.0a28.6305", "exit"),
        },
        {
          title: "The APs join",
          detail: "The APs pick up option 43 the next time they ask for an address, then join. Check Monitoring > Wireless > AP Statistics on WLC (or show ap summary) until both are registered.",
          gui: ["On WLC: Monitoring > Wireless > AP Statistics. Open it again until AP-LOBBY and AP-OFFICE are both listed."],
          check: c.all(c.apJoined("ap1"), c.apJoined("ap2"), c.looked("wlc", /^show ap summary$/, "aps")),
          do: on("wlc", "show ap summary"),
        },
        {
          title: "Something to broadcast",
          detail: "Set default-policy-profile to VLAN 10, then create WLAN OFFICE (ID 1, SSID OFFICE): WPA2-Personal with PSK (not 802.1X) and the key Office-Wifi-26. Enable it.",
          gui: ["Configuration > Tags & Profiles > Policy > click default-policy-profile. General: Status ENABLED; Access Policies: VLAN/VLAN Group VLAN0010 > Update & Apply to Device.", "Configuration > Tags & Profiles > WLANs > + Add. General tab: Profile Name OFFICE, SSID OFFICE, WLAN ID 1, Status ENABLED.", "Security tab > Layer2: WPA + WPA2; under Auth Key Mgmt untick 802.1X and tick PSK; Pre-Shared Key Office-Wifi-26 > Apply to Device."],
          check: c.all(c.policyVlanIs("wlc", "default-policy-profile", "10"), c.wlanUp("wlc", "OFFICE", "OFFICE", 1), c.wlanSecurity("wlc", "OFFICE", "wpa2-psk", "Office-Wifi-26")),
          do: on("wlc", ...FIRST_POLICY, ...FIRST_WLAN),
        },
        {
          title: "Verify",
          detail: "STAFF-LAPTOP joins OFFICE with a VLAN 10 address and pings 10.40.10.1.",
          check: c.all(c.wifiAssociated("laptop", "OFFICE"), c.dhcpLeased("laptop", "10.40.10.0", MASK24), c.reaches("laptop", "10.40.10.1")),
          do: on("laptop", "ipconfig", "ping 10.40.10.1"),
        },
      ],
    },
    fix: {
      title: "WLC troubleshooting: the APs won't join",
      difficulty: "Medium",
      minutes: 25,
      summary: "The APs from the build lab dropped off the controller: option 43 points to the wrong address, and the controller has lost its wireless management interface.",
      scenario: `After a weekend of changes, neither AP is registered on the controller and the OFFICE Wi-Fi is gone. Nothing on SW1 changed. Fix R1 and WLC. ${JOIN_NET}`,
      flagWord: "ap_join_fixed",
      faults: [
        { device: "r1", find: "option 43 hex f104.0a28.6305", with: ["option 43 hex f104.0a28.6306"] },
        { device: "wlc", find: "wireless management interface vlan 99", with: [] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "On WLC: Monitoring > Wireless > AP Statistics and Configuration > Interface > Wireless (on the CLI: show ap summary and show running-config | include wireless management). On R1: show running-config | section dhcp. On AP-LOBBY: show capwap client rcb.",
          gui: ["On WLC: open the WLC tab, pick Web GUI and log in as admin / Wlc-Admin-1.", "Monitoring > Wireless > AP Statistics, then Configuration > Interface > Wireless: is a management interface set?", "On R1: show running-config | section dhcp (look at option 43).", "On AP-LOBBY: show capwap client rcb."],
          check: c.all(c.looked("wlc", /^show ap summary$/, "aps"), c.ran("r1", /^show run/), c.ran("ap1", /^show capwap client rcb$/)),
          do: [...on("wlc", "show ap summary", "show running-config | include wireless management"), ...on("r1", "show running-config | section dhcp"), ...on("ap1", "show capwap client rcb")],
        },
        {
          title: "Option 43",
          detail: "Decode the option 43 value on R1: is that the controller's address? Fix it.",
          check: c.option43Has("r1", "10.40.50.0", "10.40.99.5"),
          do: on("r1", "ip dhcp pool APS", "option 43 hex f104.0a28.6305", "exit"),
        },
        {
          title: "The controller isn't listening",
          detail: "Even with the right address, APs join only the controller's wireless management interface. Set it again (Vlan99).",
          gui: ["On WLC: Configuration > Interface > Wireless > + Add: Interface Name Vlan99 > Apply to Device.", "Monitoring > Wireless > AP Statistics: both APs join again."],
          check: c.all(c.wlcMgmtIs("wlc", "Vlan99"), c.apJoined("ap1"), c.apJoined("ap2")),
          do: on("wlc", "wireless management interface vlan 99", "show ap summary"),
        },
        {
          title: "Verify",
          detail: "STAFF-LAPTOP is back on OFFICE with a VLAN 10 address and pings 10.40.10.1.",
          check: c.all(c.wifiAssociated("laptop", "OFFICE"), c.dhcpLeased("laptop", "10.40.10.0", MASK24), c.reaches("laptop", "10.40.10.1")),
          do: on("laptop", "ipconfig /renew", "ping 10.40.10.1"),
        },
      ],
    },
  },
];

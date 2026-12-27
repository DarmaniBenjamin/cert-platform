import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, pc, type Draft } from "./kit";

const PLAN =
  "Plan. CORE (Catalyst 3650) routes VLAN 10 STAFF 10.60.10.0/24, VLAN 20 PATRONS 10.60.20.0/24, VLAN 30 KIOSKS 10.60.30.0/24, VLAN 50 SERVERS 10.60.50.0/24 and VLAN 99 WIRELESS 10.60.99.0/24 with SVIs at .1, and serves DHCP for 10, 20, 30 and 99 (.1–.20 excluded). CATALOG-SRV 10.60.50.10 is on CORE Gi1/0/5. CORE Gi1/0/1 trunks to ACC (2960) Gi0/1, and CORE Gi1/0/10 trunks to the controller WLC (9800-L) Tw0/0/0. WLC management: Vlan99 10.60.99.5/24, gateway 10.60.99.1. AP-1 and AP-2 are on ACC Fa0/1 and Fa0/2 (VLAN 99). Wi-Fi, all on both APs through policy tag LIBRARY-TAG: STAFF (WLAN ID 1, key Shelf-Mark-26) in VLAN 10, PATRONS (ID 2, open) in VLAN 20, KIOSKS (ID 3, WPA2-Personal, key Kiosk-2026, hidden) in VLAN 30. Policy profiles are named after their WLAN with -POL.";

const LINKS: LabSpec["links"] = [
  ["core", "GigabitEthernet1/0/1", "acc", "GigabitEthernet0/1"],
  ["core", "GigabitEthernet1/0/10", "wlc", "TwoGigabitEthernet0/0/0"],
  ["catalog", "FastEthernet0", "core", "GigabitEthernet1/0/5"],
  ["ap1", "GigabitEthernet0", "acc", "FastEthernet0/1"],
  ["ap2", "GigabitEthernet0", "acc", "FastEthernet0/2"],
];

const HOSTS: LabDeviceSpec[] = [
  pc("catalog", "CATALOG-SRV", "10.60.50.10", "10.60.50.1"),
  { id: "ap1", label: "AP-1", model: "ap" },
  { id: "ap2", label: "AP-2", model: "ap" },
  { id: "newlap", label: "NEW-LAPTOP", model: "laptop", near: "ap1", wifi: { ssid: "STAFF", security: "wpa3-sae", key: "Shelf-Mark-26" } },
  { id: "oldlap", label: "OLD-LAPTOP", model: "laptop", near: "ap2", wifi: { ssid: "STAFF", security: "wpa2-psk", key: "Shelf-Mark-26" } },
  { id: "patron", label: "PATRON-PHONE", model: "phone", near: "ap1", wifi: { ssid: "PATRONS", security: "open" } },
  { id: "kiosk", label: "SELF-CHECKOUT", model: "laptop", near: "ap2", wifi: { ssid: "KIOSKS", security: "wpa2-psk", key: "Kiosk-2026" } },
];
const ALL = ["core", "acc", "wlc"];
const VLANS: [number, string][] = [
  [10, "STAFF"],
  [20, "PATRONS"],
  [30, "KIOSKS"],
  [50, "SERVERS"],
  [99, "WIRELESS"],
];

export const LIBRARY: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-library-wifi-build",
    title: "Mega build: the library moves to WPA3",
    difficulty: "Hard",
    minutes: 90,
    summary: "WPA2/WPA3 transition mode so old and new laptops share one SSID, an open patron network fenced in by an ACL, a hidden WPA2 network for kiosks that can't do WPA3, and one policy tag for the whole building.",
    scenario: `The city library is replacing its staff laptops with WPA3-capable ones, but the old laptops stay in service until next year, so STAFF must accept both. The self-checkout kiosks only do WPA2. Patrons get open Wi-Fi that reaches the catalogue and nothing else. Everything is at factory defaults. Put the controller on the network from its CLI, then do the wireless settings in its web GUI (log in with the admin account you create): the CCNA tests the GUI, and the wireless CLI is an optional extra. ${PLAN}`,
    flagWord: "wpa3_transition",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name CORE, ACC and WLC, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("core", "CORE"), c.hostname("acc", "ACC"), c.hostname("wlc", "WLC"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "VLANs and links",
        detail: "Create the five VLANs on CORE, ACC and WLC. CORE Gi1/0/1 and Gi1/0/10, ACC Gi0/1 and WLC Tw0/0/0 are trunks. The AP ports are access ports in VLAN 99 and CATALOG-SRV's port is in VLAN 50, all with PortFast.",
        check: c.all(...ALL.flatMap((id) => VLANS.map(([vlan, name]) => c.vlanNamed(id, vlan, name))), c.trunk("acc", "GigabitEthernet0/1"), c.trunk("wlc", "TwoGigabitEthernet0/0/0"), c.accessPort("acc", "FastEthernet0/2", 99), c.accessPort("core", "GigabitEthernet1/0/5", 50)),
      },
      {
        title: "Routing and DHCP on CORE",
        detail: "CORE: IP routing, the five SVIs, and DHCP pools STAFF, PATRONS, KIOSKS and APS.",
        check: c.all(c.ipRouting("core"), c.ifaceIp("core", "Vlan99", "10.60.99.1", MASK24), c.dhcpPool("core", "10.60.10.0", "10.60.10.1"), c.dhcpPool("core", "10.60.30.0", "10.60.30.1"), c.dhcpPool("core", "10.60.99.0", "10.60.99.1"), c.reaches("catalog", "10.60.99.1")),
      },
      {
        title: "Controller up, APs joined",
        detail: "WLC: Vlan99 address, default route, Vlan99 as the wireless management interface and user admin with privilege 15. Both APs must join.",
        check: c.all(c.wlcMgmtIs("wlc", "Vlan99"), c.privilegedUser("wlc", "admin"), c.apJoined("ap1"), c.apJoined("ap2")),
      },
      {
        title: "Three kinds of security",
        detail: "Policy profiles STAFF-POL, PATRONS-POL and KIOSKS-POL for VLANs 10, 20 and 30. WLAN STAFF in WPA2/WPA3 transition mode: WPA2 and WPA3, PSK and SAE, PMF optional. PATRONS open. KIOSKS WPA2-Personal and hidden. All enabled.",
        gui: ["On WLC, switch to Web GUI and log in with the admin account you created.", "Configuration > Tags & Profiles > Policy > + Add: STAFF-POL (Access Policies VLAN0010), PATRONS-POL (VLAN0020) and KIOSKS-POL (VLAN0030), each Status ENABLED > Apply to Device.", "Configuration > Tags & Profiles > WLANs > + Add: STAFF, Status ENABLED; Security > Layer2: WPA2 + WPA3 (PSK and SAE ticked, PMF Optional), key from the plan > Apply to Device.", "+ Add: PATRONS, Status ENABLED; Security > Layer2: None > Apply to Device.", "+ Add: KIOSKS, Status ENABLED, Broadcast SSID DISABLED; Security > Layer2: WPA + WPA2, PSK only, key from the plan > Apply to Device."],
        check: c.all(
          c.policyVlanIs("wlc", "STAFF-POL", "10"),
          c.policyVlanIs("wlc", "KIOSKS-POL", "30"),
          c.wlanSecurity("wlc", "STAFF", "wpa3-transition", "Shelf-Mark-26"),
          c.wlanSecurity("wlc", "PATRONS", "open"),
          c.wlanSecurity("wlc", "KIOSKS", "wpa2-psk", "Kiosk-2026"),
          c.wlanHidden("wlc", "KIOSKS"),
          c.wlanUp("wlc", "STAFF", "STAFF", 1),
          c.wlanUp("wlc", "KIOSKS", "KIOSKS", 3)
        ),
      },
      {
        title: "One tag for the building",
        detail: "Policy tag LIBRARY-TAG maps each WLAN to its policy profile. Give it to both APs.",
        gui: ["Configuration > Tags & Profiles > Tags, Policy tab > + Add: LIBRARY-TAG; WLAN-POLICY Maps: STAFF → STAFF-POL, PATRONS → PATRONS-POL, KIOSKS → KIOSKS-POL (+ Add, ✓ each) > Apply to Device.", "Configuration > Wireless > Access Points: click each AP, Tags: Policy LIBRARY-TAG > Update & Apply to Device."],
        check: c.all(c.tagMaps("wlc", "LIBRARY-TAG", "STAFF", "STAFF-POL"), c.tagMaps("wlc", "LIBRARY-TAG", "PATRONS", "PATRONS-POL"), c.tagMaps("wlc", "LIBRARY-TAG", "KIOSKS", "KIOSKS-POL"), c.apTagIs("wlc", "ap1", "LIBRARY-TAG"), c.apTagIs("wlc", "ap2", "LIBRARY-TAG")),
      },
      {
        title: "Old and new on one SSID",
        detail: "NEW-LAPTOP (WPA3) and OLD-LAPTOP (WPA2) both join STAFF, PATRON-PHONE joins PATRONS and SELF-CHECKOUT joins KIOSKS, each with an address from its VLAN.",
        check: c.all(
          c.wifiAssociated("newlap", "STAFF"),
          c.wifiAssociated("oldlap", "STAFF"),
          c.wifiAssociated("patron", "PATRONS"),
          c.wifiAssociated("kiosk", "KIOSKS"),
          c.dhcpLeased("oldlap", "10.60.10.0", MASK24),
          c.dhcpLeased("kiosk", "10.60.30.0", MASK24)
        ),
      },
      {
        title: "Patrons see only the catalogue",
        detail: "Extended ACL PATRONS-IN, inbound on CORE's VLAN 20 SVI: allow DHCP (udp to bootps) and anything to host 10.60.50.10, nothing else.",
        check: c.all(c.aclApplied("core", "Vlan20", "in", "PATRONS-IN"), c.reaches("patron", "10.60.50.10"), c.blocked("patron", "10.60.10.1"), c.blocked("patron", "10.60.30.1")),
      },
      {
        title: "Prove it and save",
        detail: "From NEW-LAPTOP, OLD-LAPTOP, PATRON-PHONE and SELF-CHECKOUT ping CATALOG-SRV, then save all three devices.",
        check: c.all(c.reaches("newlap", "10.60.50.10"), c.reaches("oldlap", "10.60.50.10"), c.reaches("patron", "10.60.50.10"), c.reaches("kiosk", "10.60.50.10"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, blank("core", "CORE", "3650"), blank("acc", "ACC", "2960"), blank("wlc", "WLC", "9800")],
    links: LINKS,
    start: "wlc",
  },

  /* ============ Fix ============ */
  {
    id: "mega-library-wifi-fix",
    title: "Mega fix: the WPA3 upgrade weekend",
    difficulty: "Hard",
    minutes: 50,
    summary: "The library Wi-Fi after an over-eager upgrade: STAFF switched to WPA3-only, the kiosks' network moved to WPA3, AP-2 in the wrong VLAN, the patron profile disabled and the patron ACL opened up.",
    scenario: `Over the weekend a contractor 'finished the WPA3 migration'. On Monday the old staff laptops can't connect, the self-checkouts are offline, patrons near AP-2 have no Wi-Fi, nobody at all can join PATRONS, and a patron was seen browsing the staff file share. The enable secret on every device is ${SECRET}; the controller's admin password is Library-Admin-1. ${PLAN}`,
    flagWord: "transition_restored",
    tasks: [
      {
        title: "Look first",
        detail: "On WLC, open Configuration » Tags & Profiles » WLANs, Monitoring » Wireless » AP Statistics and Configuration » Tags & Profiles » Policy in the web GUI (admin / Library-Admin-1), or run show wlan summary, show ap summary and show wireless profile policy summary. On CORE: show access-lists.",
        check: c.all(c.looked("wlc", /^show wlan summary$/, "wlans"), c.looked("wlc", /^show ap summary$/, "aps"), c.looked("wlc", /^show wireless profile policy summary$/, "policy"), c.ran("core", /^show (ip )?access-lists/)),
      },
      {
        title: "AP-2 never joins",
        detail: "AP-2 isn't in show ap summary. Check its switch port.",
        check: c.all(c.accessPort("acc", "FastEthernet0/2", 99), c.apJoined("ap2")),
      },
      {
        title: "Old laptops are locked out",
        detail: "STAFF is WPA3-only now. Put it back in transition mode: WPA2 and WPA3, PSK and SAE, PMF optional. (On the CLI a WLAN must be shut down to change its security; the GUI does that for you.)",
        gui: ["On WLC, switch to Web GUI and log in as admin / Library-Admin-1.", "Configuration > Tags & Profiles > WLANs > click STAFF.", "Security tab > Layer2: WPA2 + WPA3 (PSK and SAE ticked, PMF Optional) > Update & Apply to Device. The GUI disables and re-enables the WLAN for you."],
        check: c.all(c.wlanSecurity("wlc", "STAFF", "wpa3-transition", "Shelf-Mark-26"), c.wlanUp("wlc", "STAFF", "STAFF", 1), c.wifiAssociated("oldlap", "STAFF"), c.wifiAssociated("newlap", "STAFF")),
      },
      {
        title: "The self-checkouts are offline",
        detail: "The kiosks only speak WPA2, but KIOSKS was moved to WPA3. Make it WPA2-Personal again (still hidden).",
        gui: ["Configuration > Tags & Profiles > WLANs > click KIOSKS.", "Security tab > Layer2: WPA + WPA2; Auth Key Mgmt PSK only; Pre-Shared Key Kiosk-2026 > Update & Apply to Device."],
        check: c.all(c.wlanSecurity("wlc", "KIOSKS", "wpa2-psk", "Kiosk-2026"), c.wlanHidden("wlc", "KIOSKS"), c.wlanUp("wlc", "KIOSKS", "KIOSKS", 3), c.wifiAssociated("kiosk", "KIOSKS")),
      },
      {
        title: "Nobody can join PATRONS",
        detail: "The WLAN is up, but the policy profile behind it is not.",
        gui: ["Configuration > Tags & Profiles > Policy: PATRONS-POL shows a red Admin Status.", "Click PATRONS-POL. General tab: Status ENABLED > Update & Apply to Device."],
        check: c.all(c.policyVlanIs("wlc", "PATRONS-POL", "20"), c.wifiAssociated("patron", "PATRONS")),
      },
      {
        title: "A patron on the staff network",
        detail: "PATRONS-IN lets too much through. Patrons may reach DHCP and the catalogue only.",
        check: c.all(c.aclApplied("core", "Vlan20", "in", "PATRONS-IN"), c.blocked("patron", "10.60.10.1"), c.reaches("patron", "10.60.50.10")),
      },
      {
        title: "Prove it and save",
        detail: "From NEW-LAPTOP, OLD-LAPTOP, PATRON-PHONE and SELF-CHECKOUT ping CATALOG-SRV, then save all three devices.",
        check: c.all(c.reaches("newlap", "10.60.50.10"), c.reaches("oldlap", "10.60.50.10"), c.reaches("patron", "10.60.50.10"), c.reaches("kiosk", "10.60.50.10"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, derived("core", "CORE", "3650"), derived("acc", "ACC", "2960"), derived("wlc", "WLC", "9800")],
    links: LINKS,
    start: "wlc",
  },
];

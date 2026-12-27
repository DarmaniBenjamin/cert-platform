import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, SECRET, blank, derived, pc, type Draft } from "./kit";

const PLAN =
  "Plan. CORE (Catalyst 3650) routes VLAN 10 EVENTS 10.40.10.0/24, VLAN 20 CREW 10.40.20.0/24, VLAN 30 SPEAKERS 10.40.30.0/24, VLAN 50 SERVERS 10.40.50.0/24 and VLAN 99 WIRELESS 10.40.99.0/24 with SVIs at .1, and serves DHCP for 10, 20, 30 and 99. The schedule server SCHED-SRV 10.40.50.10 is on CORE Gi1/0/5 (VLAN 50). The controller WLC (9800-L) connects with two links bundled as a LAG: WLC Tw0/0/0–1 to CORE Gi1/0/11–12 (port-channel 1, static: mode on, as controllers use), management 10.40.99.5/24 on Vlan99. ACC-F1 and ACC-F2 (2960) connect Gi0/1 to CORE Gi1/0/1 and Gi1/0/2; the APs are on their Fa0/1 in VLAN 99: AP-HALL (floor 1) and AP-ROOMS (floor 2). Wi-Fi: EVENTS (WLAN ID 1, WPA2-Personal, key Expo-2026) in VLAN 10 on floor 1 only; CREW (ID 2, WPA3-Personal, key Crew-2026) in VLAN 20 on both floors; SPEAKERS (ID 3, WPA2-Personal, key Stage-2026, hidden) in VLAN 30 on floor 2 only.";

const LINKS: LabSpec["links"] = [
  ["wlc", "TwoGigabitEthernet0/0/0", "core", "GigabitEthernet1/0/11"],
  ["wlc", "TwoGigabitEthernet0/0/1", "core", "GigabitEthernet1/0/12"],
  ["core", "GigabitEthernet1/0/1", "accf1", "GigabitEthernet0/1"],
  ["core", "GigabitEthernet1/0/2", "accf2", "GigabitEthernet0/1"],
  ["sched", "FastEthernet0", "core", "GigabitEthernet1/0/5"],
  ["aphall", "GigabitEthernet0", "accf1", "FastEthernet0/1"],
  ["aprooms", "GigabitEthernet0", "accf2", "FastEthernet0/1"],
];

const HOSTS: LabDeviceSpec[] = [
  pc("sched", "SCHED-SRV", "10.40.50.10", "10.40.50.1"),
  { id: "aphall", label: "AP-HALL", model: "ap" },
  { id: "aprooms", label: "AP-ROOMS", model: "ap" },
  { id: "attendee", label: "ATTENDEE-PHONE", model: "phone", near: "aphall", wifi: { ssid: "EVENTS", security: "wpa2-psk", key: "Expo-2026" } },
  { id: "crew", label: "CREW-TABLET", model: "laptop", near: "aprooms", wifi: { ssid: "CREW", security: "wpa3-sae", key: "Crew-2026" } },
  { id: "speaker", label: "SPEAKER-LAPTOP", model: "laptop", near: "aprooms", wifi: { ssid: "SPEAKERS", security: "wpa2-psk", key: "Stage-2026" } },
  { id: "wander", label: "WANDER-PHONE", model: "phone", near: "aprooms", wifi: { ssid: "EVENTS", security: "wpa2-psk", key: "Expo-2026" } },
];
const ALL = ["core", "accf1", "accf2", "wlc"];
const VLANS: [number, string][] = [
  [10, "EVENTS"],
  [20, "CREW"],
  [30, "SPEAKERS"],
  [50, "SERVERS"],
  [99, "WIRELESS"],
];

export const EXPO: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-expo-wifi-build",
    title: "Mega build: different Wi-Fi on every floor",
    difficulty: "Hard",
    minutes: 100,
    summary: "Two policy tags so each floor broadcasts different SSIDs, a hidden SSID, WPA2 and WPA3 side by side, and a controller connected to the core with a LAG.",
    scenario: `The Harbour Expo Centre runs events on floor 1 and speaker rooms on floor 2. Attendees' EVENTS network must exist only on floor 1; speakers' SPEAKERS network only on floor 2, and hidden; the crew's CREW network everywhere. Attendees may only reach the schedule server. Everything is at factory defaults. Put the controller on the network from its CLI, then do the wireless settings in its web GUI (log in with the admin account you create): the CCNA tests the GUI, and the wireless CLI is an optional extra. ${PLAN}`,
    flagWord: "expo_floors_live",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name CORE, ACC-F1, ACC-F2 and WLC, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("core", "CORE"), c.hostname("accf1", "ACC-F1"), c.hostname("accf2", "ACC-F2"), c.hostname("wlc", "WLC"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "VLANs and access",
        detail: "Create the five VLANs on all four switches (WLC included). CORE Gi1/0/1–2 and the ACCs' Gi0/1 are trunks; the APs' ports are access ports in VLAN 99 and SCHED-SRV's port is in VLAN 50, all with PortFast.",
        check: c.all(...ALL.flatMap((id) => VLANS.map(([vlan, name]) => c.vlanNamed(id, vlan, name))), c.trunk("accf1", "GigabitEthernet0/1"), c.accessPort("accf2", "FastEthernet0/1", 99), c.accessPort("core", "GigabitEthernet1/0/5", 50)),
      },
      {
        title: "The controller's LAG",
        detail: "Bundle WLC Tw0/0/0–1 and CORE Gi1/0/11–12 into port-channel 1 with mode on at both ends, and make it a trunk on both.",
        check: c.all(c.bundled("wlc", 1, 2), c.bundled("core", 1, 2), c.trunk("wlc", "Port-channel1"), c.trunk("core", "Port-channel1")),
      },
      {
        title: "Routing and DHCP on CORE",
        detail: "CORE: IP routing, the five SVIs, and DHCP pools EVENTS, CREW, SPEAKERS and APS for VLANs 10, 20, 30 and 99 (router .1, .1–.20 excluded).",
        check: c.all(c.ipRouting("core"), c.ifaceIp("core", "Vlan99", "10.40.99.1", MASK24), c.ifaceIp("core", "Vlan50", "10.40.50.1", MASK24), c.dhcpPool("core", "10.40.30.0", "10.40.30.1"), c.dhcpPool("core", "10.40.99.0", "10.40.99.1"), c.reaches("sched", "10.40.99.1")),
      },
      {
        title: "Controller up, APs joined",
        detail: "WLC: SVI Vlan99 10.40.99.5/24, a default route to 10.40.99.1, Vlan99 as the wireless management interface, user admin with privilege 15. Both APs must join.",
        check: c.all(c.wlcMgmtIs("wlc", "Vlan99"), c.privilegedUser("wlc", "admin"), c.apJoined("aphall"), c.apJoined("aprooms")),
      },
      {
        title: "Policy profiles and WLANs",
        detail: "Policy profiles EVENTS-POL (VLAN 10), CREW-POL (VLAN 20) and SPEAKERS-POL (VLAN 30). WLANs EVENTS, CREW and SPEAKERS with the IDs, security and keys from the plan; SPEAKERS doesn't broadcast its SSID. All enabled.",
        gui: ["On WLC, switch to Web GUI and log in with the admin account you created.", "Configuration > Tags & Profiles > Policy > + Add: EVENTS-POL (Access Policies VLAN0010), CREW-POL (VLAN0020) and SPEAKERS-POL (VLAN0030), each Status ENABLED > Apply to Device.", "Configuration > Tags & Profiles > WLANs > + Add: EVENTS, ID 1, Status ENABLED; Security > Layer2: WPA + WPA2, Auth Key Mgmt PSK only, key Expo-2026 > Apply to Device.", "+ Add: CREW, ID 2, Status ENABLED; Security > Layer2: WPA3, key Crew-2026 > Apply to Device.", "+ Add: SPEAKERS, ID 3, Status ENABLED, Broadcast SSID DISABLED; Security > Layer2: WPA + WPA2, PSK only, key Stage-2026 > Apply to Device."],
        check: c.all(
          c.policyVlanIs("wlc", "EVENTS-POL", "10"),
          c.policyVlanIs("wlc", "CREW-POL", "20"),
          c.policyVlanIs("wlc", "SPEAKERS-POL", "30"),
          c.wlanSecurity("wlc", "EVENTS", "wpa2-psk", "Expo-2026"),
          c.wlanSecurity("wlc", "CREW", "wpa3-sae", "Crew-2026"),
          c.wlanSecurity("wlc", "SPEAKERS", "wpa2-psk", "Stage-2026"),
          c.wlanHidden("wlc", "SPEAKERS"),
          c.wlanUp("wlc", "SPEAKERS", "SPEAKERS", 3)
        ),
      },
      {
        title: "One tag per floor",
        detail: "Policy tag FLOOR1-TAG maps EVENTS and CREW; FLOOR2-TAG maps CREW and SPEAKERS (each to its own policy profile). AP-HALL gets FLOOR1-TAG, AP-ROOMS gets FLOOR2-TAG.",
        gui: ["Configuration > Tags & Profiles > Tags, Policy tab > + Add: FLOOR1-TAG; WLAN-POLICY Maps: EVENTS → EVENTS-POL and CREW → CREW-POL (+ Add, ✓ each) > Apply to Device.", "+ Add: FLOOR2-TAG with CREW → CREW-POL and SPEAKERS → SPEAKERS-POL > Apply to Device.", "Configuration > Wireless > Access Points: click AP-HALL, Tags: Policy FLOOR1-TAG > Update & Apply to Device; AP-ROOMS gets FLOOR2-TAG."],
        check: c.all(c.tagMaps("wlc", "FLOOR1-TAG", "EVENTS", "EVENTS-POL"), c.tagMaps("wlc", "FLOOR2-TAG", "SPEAKERS", "SPEAKERS-POL"), c.tagMaps("wlc", "FLOOR2-TAG", "CREW", "CREW-POL"), c.apTagIs("wlc", "aphall", "FLOOR1-TAG"), c.apTagIs("wlc", "aprooms", "FLOOR2-TAG")),
      },
      {
        title: "Who gets on where",
        detail: "ATTENDEE-PHONE (floor 1), CREW-TABLET and SPEAKER-LAPTOP (floor 2) connect with addresses from their VLANs. WANDER-PHONE is an attendee who walked up to floor 2: EVENTS isn't there, so it must not connect.",
        check: c.all(
          c.wifiAssociated("attendee", "EVENTS"),
          c.wifiAssociated("crew", "CREW"),
          c.wifiAssociated("speaker", "SPEAKERS"),
          c.dhcpLeased("speaker", "10.40.30.0", MASK24),
          c.dhcpLeased("crew", "10.40.20.0", MASK24),
          c.not(c.wifiAssociated("wander"))
        ),
      },
      {
        title: "Attendees reach only the schedule",
        detail: "Extended ACL EVENTS-IN, inbound on CORE's VLAN 10 SVI: DHCP and host 10.40.50.10 only.",
        check: c.all(c.aclApplied("core", "Vlan10", "in", "EVENTS-IN"), c.reaches("attendee", "10.40.50.10"), c.blocked("attendee", "10.40.20.1")),
      },
      {
        title: "Prove it and save",
        detail: "From ATTENDEE-PHONE, CREW-TABLET and SPEAKER-LAPTOP ping SCHED-SRV, then save all four devices.",
        check: c.all(c.reaches("attendee", "10.40.50.10"), c.reaches("crew", "10.40.50.10"), c.reaches("speaker", "10.40.50.10"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...HOSTS, blank("core", "CORE", "3650"), blank("accf1", "ACC-F1", "2960"), blank("accf2", "ACC-F2", "2960"), blank("wlc", "WLC", "9800")],
    links: LINKS,
    start: "core",
  },

  /* ============ Fix ============ */
  {
    id: "mega-expo-wifi-fix",
    title: "Mega fix: the expo opens in an hour",
    difficulty: "Hard",
    minutes: 60,
    summary: "The floor-by-floor Wi-Fi with five faults: a LAG that won't bundle, two APs with swapped tags, a hidden SSID that isn't hidden, a policy profile in the wrong VLAN and an ACL missing its one permit.",
    scenario: `The Harbour Expo Centre's Wi-Fi from the build lab was reconfigured overnight and doors open in an hour. The enable secret on every device is ${SECRET}; the controller's admin password is Expo-Admin-1. The floor managers report: the controller is unreachable and shows no APs, attendees on floor 1 can't see EVENTS (but people on floor 2 can!), the SPEAKERS network shows up in everyone's Wi-Fi list, crew tablets get addresses from the wrong range, and attendees can't open the schedule. ${PLAN}`,
    flagWord: "expo_floors_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "Run show etherchannel summary on CORE and WLC. On WLC, open Configuration » Wireless » Access Points and Configuration » Tags & Profiles » WLANs in the web GUI (admin / Expo-Admin-1), or run show ap tag summary and show wlan summary. On CORE: show access-lists.",
        check: c.all(c.ran("core", /^show etherchannel summary$/), c.ran("wlc", /^show etherchannel summary$/), c.looked("wlc", /^show ap tag summary$/, "aptags"), c.looked("wlc", /^show wlan summary$/, "wlans"), c.ran("core", /^show (ip )?access-lists/)),
      },
      {
        title: "The controller's LAG is down",
        detail: "CORE and the WLC don't agree on how to form port-channel 1. Controllers use mode on: fix CORE to match.",
        check: c.all(c.bundled("wlc", 1, 2), c.bundled("core", 1, 2), c.apJoined("aphall"), c.apJoined("aprooms")),
      },
      {
        title: "EVENTS on the wrong floor",
        detail: "The two APs have each other's tags. Swap them back.",
        gui: ["On WLC (Web GUI, admin / Expo-Admin-1): Configuration > Wireless > Access Points.", "Click AP-HALL, Tags: Policy FLOOR1-TAG > Update & Apply to Device. Click AP-ROOMS, Policy FLOOR2-TAG > Update & Apply to Device."],
        check: c.all(c.apTagIs("wlc", "aphall", "FLOOR1-TAG"), c.apTagIs("wlc", "aprooms", "FLOOR2-TAG"), c.wifiAssociated("attendee", "EVENTS"), c.not(c.wifiAssociated("wander"))),
      },
      {
        title: "SPEAKERS is visible",
        detail: "Hide the SPEAKERS SSID again.",
        gui: ["Configuration > Tags & Profiles > WLANs > click SPEAKERS.", "General tab: Broadcast SSID DISABLED > Update & Apply to Device."],
        check: c.all(c.wlanHidden("wlc", "SPEAKERS"), c.wlanUp("wlc", "SPEAKERS", "SPEAKERS", 3)),
      },
      {
        title: "Crew in the wrong range",
        detail: "CREW-TABLET gets an address from the speakers' range. Fix the policy profile and renew on CREW-TABLET.",
        gui: ["Configuration > Tags & Profiles > Policy > click CREW-POL.", "Access Policies tab: VLAN/VLAN Group VLAN0020 > Update & Apply to Device.", "On CREW-TABLET: ipconfig /renew."],
        check: c.all(c.policyVlanIs("wlc", "CREW-POL", "20"), c.dhcpLeased("crew", "10.40.20.0", MASK24)),
      },
      {
        title: "Attendees can't open the schedule",
        detail: "EVENTS-IN has lost its permit for the schedule server. Put it back (before the deny).",
        check: c.all(c.reaches("attendee", "10.40.50.10"), c.blocked("attendee", "10.40.20.1"), c.aclApplied("core", "Vlan10", "in", "EVENTS-IN")),
      },
      {
        title: "Prove it and save",
        detail: "Ping SCHED-SRV from ATTENDEE-PHONE, CREW-TABLET and SPEAKER-LAPTOP, then save CORE and WLC.",
        check: c.all(c.reaches("attendee", "10.40.50.10"), c.reaches("crew", "10.40.50.10"), c.reaches("speaker", "10.40.50.10"), c.saved("core"), c.saved("wlc")),
      },
    ],
    devices: [...HOSTS, derived("core", "CORE", "3650"), derived("accf1", "ACC-F1", "2960"), derived("accf2", "ACC-F2", "2960"), derived("wlc", "WLC", "9800")],
    links: LINKS,
    start: "wlc",
  },
];

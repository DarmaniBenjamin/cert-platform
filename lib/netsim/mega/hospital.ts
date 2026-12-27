import type { LabDeviceSpec, LabSpec } from "../labs";
import * as c from "../checks";
import { MASK24, MASK30, SECRET, blank, derived, isp, type Draft } from "./kit";

const PLAN =
  "Plan. CORE (Catalyst 3650) routes four VLANs with SVIs at .1: VLAN 10 CLINICAL 10.30.10.0/24, VLAN 20 PATIENT 10.30.20.0/24, VLAN 50 APS 10.30.50.0/24 and VLAN 60 WLC 10.30.60.0/24. CORE is also the DHCP server for VLANs 10, 20 and 50. CORE Gi1/0/24 (10.0.0.2/30) is a routed link to EDGE Gi0/1 (10.0.0.1/30); EDGE Gi0/0 is 203.0.113.2/30 to the ISP (203.0.113.1). ACC1 (2960) connects to CORE with Gi0/1 to Gi1/0/1; the ward APs AP-WARD1 and AP-WARD2 are on ACC1 Fa0/1–2 in VLAN 50. The controller WLC (9800-L) connects Tw0/0/0 to CORE Gi1/0/10, and its management address is 10.30.60.10/24 (Vlan60). The APs are not on the controller's subnet, so DHCP option 43 must tell them where it is. Wi-Fi: SSID CLINICAL (WLAN ID 1, WPA2-Personal, key Clinical-2026) in VLAN 10; SSID PATIENT-WIFI (WLAN ID 2, open) in VLAN 20. NURSE-TABLET sits near AP-WARD1, PATIENT-PHONE near AP-WARD2.";

const LINKS: LabSpec["links"] = [
  ["edge", "GigabitEthernet0/0", "isp", "GigabitEthernet0/0/0"],
  ["edge", "GigabitEthernet0/1", "core", "GigabitEthernet1/0/24"],
  ["core", "GigabitEthernet1/0/1", "acc1", "GigabitEthernet0/1"],
  ["wlc", "TwoGigabitEthernet0/0/0", "core", "GigabitEthernet1/0/10"],
  ["ap1", "GigabitEthernet0", "acc1", "FastEthernet0/1"],
  ["ap2", "GigabitEthernet0", "acc1", "FastEthernet0/2"],
];

const WIFI: LabDeviceSpec[] = [
  { id: "ap1", label: "AP-WARD1", model: "ap" },
  { id: "ap2", label: "AP-WARD2", model: "ap" },
  { id: "tablet", label: "NURSE-TABLET", model: "laptop", near: "ap1", wifi: { ssid: "CLINICAL", security: "wpa2-psk", key: "Clinical-2026" } },
  { id: "phone", label: "PATIENT-PHONE", model: "phone", near: "ap2", wifi: { ssid: "PATIENT-WIFI", security: "open" } },
];
const ALL = ["edge", "core", "acc1", "wlc"];

export const HOSPITAL: Draft[] = [
  /* ============ Build ============ */
  {
    id: "mega-hospital-wifi-build",
    title: "Mega build: hospital wards on controller-based Wi-Fi",
    difficulty: "Hard",
    minutes: 100,
    summary: "APs in their own subnet that find the controller through DHCP option 43, a Layer 3 core, a WPA2 clinical network and an open patient network that only reaches the internet.",
    scenario: `St. George's Clinic is adding Wi-Fi to two wards. Nurses' tablets need the clinical network; patients get open Wi-Fi with internet only. Everything is at factory defaults except the ISP. Put the controller on the network from its CLI, then do the wireless settings in its web GUI (log in with the admin account you create): the CCNA tests the GUI, and the wireless CLI is an optional extra. ${PLAN}`,
    flagWord: "ward_wifi_live",
    tasks: [
      {
        title: "Out of the box",
        detail: `Name EDGE, CORE, ACC1 and WLC, set the enable secret ${SECRET} and turn off DNS lookups on each.`,
        check: c.all(c.hostname("edge", "EDGE"), c.hostname("core", "CORE"), c.hostname("acc1", "ACC1"), c.hostname("wlc", "WLC"), ...ALL.map((id) => c.enableSecretSet(id))),
      },
      {
        title: "VLANs and trunks",
        detail: "Create VLANs 10 CLINICAL, 20 PATIENT, 50 APS and 60 WLC on CORE, ACC1 and WLC. CORE Gi1/0/1 ↔ ACC1 Gi0/1 is a trunk for 10, 20 and 50; CORE Gi1/0/10 ↔ WLC Tw0/0/0 a trunk for 10, 20 and 60. ACC1 Fa0/1–2 are access ports in VLAN 50 with PortFast.",
        check: c.all(
          ...["core", "acc1", "wlc"].flatMap((id) => [c.vlan(id, 10), c.vlan(id, 20)]),
          c.vlanNamed("core", 50, "APS"),
          c.vlanNamed("core", 60, "WLC"),
          c.trunk("acc1", "GigabitEthernet0/1"),
          c.trunk("wlc", "TwoGigabitEthernet0/0/0"),
          c.allowedIncludes("core", "GigabitEthernet1/0/10", [10, 20, 60]),
          c.accessPort("acc1", "FastEthernet0/2", 50)
        ),
      },
      {
        title: "The core routes",
        detail: "On CORE: IP routing, SVIs 10, 20, 50 and 60 at .1, Gi1/0/24 a routed port (10.0.0.2/30) and a default route to EDGE. On EDGE: Gi0/0 and Gi0/1 addressed, a default route to the ISP, a route to 10.30.0.0/16 via CORE, and PAT for 10.30.0.0/16 (access list 1).",
        check: c.all(c.ipRouting("core"), c.ifaceIp("core", "Vlan50", "10.30.50.1", MASK24), c.ifaceIp("core", "Vlan60", "10.30.60.1", MASK24), c.routedPort("core", "GigabitEthernet1/0/24"), c.ifaceIp("edge", "GigabitEthernet0/1", "10.0.0.1", MASK30), c.staticRoute("edge", "10.30.0.0", "255.255.0.0", "10.0.0.2"), c.natOverload("edge"), c.reaches("core", "10.0.0.1"), c.reaches("edge", "8.8.8.8")),
      },
      {
        title: "Controller on the network",
        detail: "On WLC: SVI Vlan60 10.30.60.10/24, a default route to 10.30.60.1, Vlan60 as the wireless management interface, and local user admin with privilege 15.",
        check: c.all(c.ifaceIp("wlc", "Vlan60", "10.30.60.10", MASK24), c.wlcMgmtIs("wlc", "Vlan60"), c.privilegedUser("wlc", "admin"), c.reaches("wlc", "10.30.50.1")),
      },
      {
        title: "DHCP, with a pointer for the APs",
        detail: "CORE serves pools CLINICAL, PATIENT and APS (router .1, DNS 8.8.8.8, .1–.20 excluded in each). The APS pool must also send option 43 pointing at the controller: option 43 hex f104 followed by 10.30.60.10 in hex (0a1e.3c0a). Then both APs must join.",
        check: c.all(c.dhcpPool("core", "10.30.10.0", "10.30.10.1"), c.dhcpPool("core", "10.30.20.0", "10.30.20.1"), c.dhcpPool("core", "10.30.50.0", "10.30.50.1"), c.option43Has("core", "10.30.50.0", "10.30.60.10"), c.apJoined("ap1"), c.apJoined("ap2")),
      },
      {
        title: "Policy profiles and WLANs",
        detail: "Policy profiles CLINICAL-POL (VLAN 10) and PATIENT-POL (VLAN 20), both enabled. WLAN CLINICAL (ID 1, SSID CLINICAL) is WPA2-Personal with the key Clinical-2026; WLAN PATIENT (ID 2, SSID PATIENT-WIFI) is open. Both enabled.",
        gui: ["On WLC, switch to Web GUI and log in with the admin account you created.", "Configuration > Tags & Profiles > Policy > + Add: CLINICAL-POL, Status ENABLED, Access Policies VLAN0010 > Apply to Device. Then PATIENT-POL with VLAN0020.", "Configuration > Tags & Profiles > WLANs > + Add: CLINICAL, SSID CLINICAL, ID 1, Status ENABLED; Security > Layer2: WPA + WPA2, Auth Key Mgmt PSK only, Pre-Shared Key Clinical-2026 > Apply to Device.", "+ Add: PATIENT, SSID PATIENT-WIFI, ID 2, Status ENABLED; Security > Layer2: None > Apply to Device."],
        check: c.all(c.policyVlanIs("wlc", "CLINICAL-POL", "10"), c.policyVlanIs("wlc", "PATIENT-POL", "20"), c.wlanUp("wlc", "CLINICAL", "CLINICAL", 1), c.wlanUp("wlc", "PATIENT", "PATIENT-WIFI", 2), c.wlanSecurity("wlc", "CLINICAL", "wpa2-psk", "Clinical-2026"), c.wlanSecurity("wlc", "PATIENT", "open")),
      },
      {
        title: "Tag the ward APs",
        detail: "Policy tag WARD-TAG maps CLINICAL to CLINICAL-POL and PATIENT to PATIENT-POL. Both APs get WARD-TAG.",
        gui: ["Configuration > Tags & Profiles > Tags, Policy tab > + Add: Name WARD-TAG; WLAN-POLICY Maps: CLINICAL → CLINICAL-POL and PATIENT → PATIENT-POL (+ Add, ✓ for each) > Apply to Device.", "Configuration > Wireless > Access Points: click each AP, Tags: Policy WARD-TAG > Update & Apply to Device."],
        check: c.all(c.tagMaps("wlc", "WARD-TAG", "CLINICAL", "CLINICAL-POL"), c.tagMaps("wlc", "WARD-TAG", "PATIENT", "PATIENT-POL"), c.apTagIs("wlc", "ap1", "WARD-TAG"), c.apTagIs("wlc", "ap2", "WARD-TAG")),
      },
      {
        title: "Tablets and phones online",
        detail: "NURSE-TABLET and PATIENT-PHONE must be associated with addresses from their own VLANs.",
        check: c.all(c.wifiAssociated("tablet", "CLINICAL"), c.wifiAssociated("phone", "PATIENT-WIFI"), c.dhcpLeased("tablet", "10.30.10.0", MASK24), c.dhcpLeased("phone", "10.30.20.0", MASK24)),
      },
      {
        title: "Patients see only the internet",
        detail: "Extended ACL PATIENT-IN, inbound on CORE's VLAN 20 SVI: keep DHCP working, deny anything to 10.30.0.0/16, permit the rest.",
        check: c.all(c.aclApplied("core", "Vlan20", "in", "PATIENT-IN"), c.blocked("phone", "10.30.10.1"), c.reaches("phone", "8.8.8.8")),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from NURSE-TABLET and PATIENT-PHONE, then save all four devices.",
        check: c.all(c.reaches("tablet", "8.8.8.8"), c.reaches("phone", "8.8.8.8"), ...ALL.map((id) => c.saved(id))),
      },
    ],
    devices: [...WIFI, blank("edge", "EDGE", "2911"), blank("core", "CORE", "3650"), blank("acc1", "ACC1", "2960"), blank("wlc", "WLC", "9800"), isp()],
    links: LINKS,
    start: "core",
  },

  /* ============ Fix ============ */
  {
    id: "mega-hospital-wifi-fix",
    title: "Mega fix: the wards lost their Wi-Fi",
    difficulty: "Hard",
    minutes: 60,
    summary: "The hospital Wi-Fi with five faults: option 43 pointing at the wrong address, a policy profile left disabled, a patient network that isn't open, a pruned trunk and an ACL applied to the wrong VLAN.",
    scenario: `After a weekend change at St. George's Clinic, the controller-based Wi-Fi from the build lab is down. The enable secret on every device is ${SECRET} and the controller's admin account still works (password Ward-Admin-1). The ward staff report: the controller shows no APs at all, and once they're back, nurses' tablets can't get on, patients' phones say the network's security doesn't match, and patients who do get on can reach the clinical network. ${PLAN}`,
    flagWord: "ward_wifi_fixed",
    tasks: [
      {
        title: "Look first",
        detail: "On WLC: Monitoring > Wireless > AP Statistics and Configuration > Tags & Profiles > WLANs in the web GUI (admin / Ward-Admin-1), or show ap summary and show wlan summary. On CORE: show running-config | section dhcp and show interfaces trunk. On AP-WARD1: show capwap client rcb.",
        gui: ["On WLC, switch to Web GUI and log in as admin / Ward-Admin-1.", "Monitoring > Wireless > AP Statistics, then Configuration > Tags & Profiles > WLANs.", "On CORE: show running-config | section dhcp and show interfaces trunk.", "On AP-WARD1: show capwap client rcb."],
        check: c.all(c.looked("wlc", /^show ap summary$/, "aps"), c.looked("wlc", /^show wlan summary$/, "wlans"), c.ran("core", /^show interfaces trunk$/), c.ran("ap1", /^show capwap client rcb$/)),
      },
      {
        title: "No APs on the controller",
        detail: "The APs have addresses but look for the controller in the wrong place. Fix the APS pool's option 43 (10.30.60.10 is 0a1e.3c0a in hex).",
        check: c.all(c.option43Has("core", "10.30.50.0", "10.30.60.10"), c.apJoined("ap1"), c.apJoined("ap2")),
      },
      {
        title: "Tablets can't get on",
        detail: "CLINICAL is broadcast on neither AP. Find why: the WLAN is fine, something it's mapped to isn't.",
        gui: ["Configuration > Tags & Profiles > Tags: WARD-TAG maps CLINICAL to CLINICAL-POL.", "Configuration > Tags & Profiles > Policy: look at CLINICAL-POL's status, click it, then General: Status ENABLED and Access Policies: VLAN0010 > Update & Apply to Device."],
        check: c.all(c.policyVlanIs("wlc", "CLINICAL-POL", "10"), c.wifiAssociated("tablet", "CLINICAL"), c.dhcpLeased("tablet", "10.30.10.0", MASK24)),
      },
      {
        title: "Patients' security mismatch",
        detail: "PATIENT-WIFI must be open, as the signs in the wards say. Fix the WLAN's security. (On the CLI, disable it while you change it; the GUI does that for you.)",
        gui: ["Configuration > Tags & Profiles > WLANs > click PATIENT.", "Security tab > Layer2: None; General: Status ENABLED > Update & Apply to Device."],
        check: c.all(c.wlanSecurity("wlc", "PATIENT", "open"), c.wlanUp("wlc", "PATIENT", "PATIENT-WIFI", 2), c.wifiAssociated("phone", "PATIENT-WIFI")),
      },
      {
        title: "Patients get no address",
        detail: "Patients now associate but get nothing from DHCP. Follow VLAN 20 from the controller to CORE.",
        check: c.all(c.allowedIncludes("core", "GigabitEthernet1/0/10", [10, 20, 60]), c.dhcpLeased("phone", "10.30.20.0", MASK24)),
      },
      {
        title: "Patients reach clinical systems",
        detail: "PATIENT-IN is on the wrong SVI. Put it where it belongs (inbound on VLAN 20) and take it off where it isn't.",
        check: c.all(c.aclApplied("core", "Vlan20", "in", "PATIENT-IN"), c.not(c.aclApplied("core", "Vlan10", "in")), c.blocked("phone", "10.30.10.1"), c.reaches("tablet", "8.8.8.8")),
      },
      {
        title: "Prove it and save",
        detail: "Ping 8.8.8.8 from NURSE-TABLET and PATIENT-PHONE, then save CORE and WLC.",
        check: c.all(c.reaches("tablet", "8.8.8.8"), c.reaches("phone", "8.8.8.8"), c.saved("core"), c.saved("wlc")),
      },
    ],
    devices: [...WIFI, derived("edge", "EDGE", "2911"), derived("core", "CORE", "3650"), derived("acc1", "ACC1", "2960"), derived("wlc", "WLC", "9800"), isp()],
    links: LINKS,
    start: "wlc",
  },
];

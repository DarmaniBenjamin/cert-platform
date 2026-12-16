/**
 * Worked solutions for the mega labs, one list of steps per task. Only scripts/mega-labs.ts
 * reads this file: it types each step into the simulator to prove the lab can be solved,
 * and turns the steps into the hints students see. A step is [device id, command]; a plain
 * string is a note shown between commands. Config commands don't need "configure terminal"
 * and show commands don't need "end": the script switches modes itself.
 */
export type Step = [string, string] | string;

/**
 * A fault in a troubleshooting lab: on `device`, find the first line equal to `find` (after
 * the first line equal to `after`, if given) in the build lab's configuration and replace it
 * with `with` (an empty list deletes it). `add` appends lines at the end instead.
 */
export type Fault = { device: string; find?: string; after?: string; with?: string[]; add?: string[] };

/** Troubleshooting labs: which build lab's finished network they start from, and what's broken. */
export const MEGA_FAULTS: Record<string, { from: string; faults: Fault[] }> = {
  "mega-clinic-fix": {
    from: "mega-clinic-build",
    faults: [
      { device: "sw1", find: "switchport trunk allowed vlan 10,20,30,99", with: ["switchport trunk allowed vlan 10,20,99"] },
      { device: "r1", find: "encapsulation dot1q 20", with: ["encapsulation dot1q 21"] },
      { device: "r1", find: "default-router 192.168.10.1", with: ["default-router 192.168.10.254"] },
      { device: "r1", after: "interface g0/1.10", find: "ip nat inside", with: [] },
      { device: "r1", find: "ip access-group GUEST-IN in", with: ["ip access-group GUEST-IN out"] },
      { device: "sw1", find: "transport input ssh", with: ["transport input telnet"] },
    ],
  },
  "mega-hotel-fix": {
    from: "mega-hotel-build",
    faults: [
      { device: "access1", find: "channel-group 1 mode active", with: ["channel-group 1 mode passive"] },
      { device: "core", find: "channel-group 1 mode active", with: ["channel-group 1 mode passive"] },
      { device: "core", find: "network 10.1.1.0 0.0.0.3 area 0", with: ["network 10.1.1.0 0.0.0.0 area 0"] },
      { device: "edge", find: "default-information originate", with: [] },
      { device: "core", after: "ip dhcp pool ROOMS", find: "dns-server 8.8.8.8", with: [] },
      { device: "core", find: "permit ip 10.10.30.0 0.0.0.255 host 198.51.100.50", with: ["permit ip 10.10.30.0 0.0.0.255 host 198.51.100.5"] },
      { device: "access1", find: "switchport port-security mac-address sticky", with: ["switchport port-security mac-address 0011.2233.4455"] },
    ],
  },
  "mega-school-fix": {
    from: "mega-school-build",
    faults: [
      { device: "dsw2", find: "standby 10 ip 172.16.10.1", with: ["standby 11 ip 172.16.10.1"] },
      { device: "dsw2", find: "spanning-tree vlan 10 root secondary", with: ["spanning-tree vlan 10 priority 0"] },
      { device: "asw2", add: ["interface g0/2", "switchport trunk native vlan 99"] },
      { device: "edge", find: "network 172.16.20.0 255.255.255.0", with: ["network 172.16.21.0 255.255.255.0"] },
      { device: "edge", find: "network 10.0.2.0 0.0.0.3 area 0", with: ["network 10.0.2.0 0.0.0.3 area 0", "passive-interface g0/2"] },
      { device: "dsw2", find: "ip access-group STUDENTS-IN in", with: [] },
    ],
  },
  "mega-logistics-fix": {
    from: "mega-logistics-build",
    faults: [
      { device: "hq", after: "interface g0/2", find: "ip nat inside", with: [] },
      { device: "brsw", add: ["interface fa0/2", "switchport access vlan 20"] },
      { device: "core", find: "ip route 10.2.10.0 255.255.255.0 10.0.1.1", with: ["ip route 10.2.10.0 255.255.255.0 10.0.1.5"] },
      { device: "branch", find: "ip route 0.0.0.0 0.0.0.0 10.0.9.1 10", with: ["ip route 0.0.0.0 0.0.0.0 10.0.9.5 10"] },
      { device: "branch", find: "ntp server 10.0.0.1", with: ["ntp server 10.0.0.9"] },
      { device: "core", find: "logging host 10.1.10.10", with: ["logging host 10.1.10.100"] },
    ],
  },
  "mega-dmz-fix": {
    from: "mega-dmz-build",
    faults: [
      { device: "edge", find: "ip nat inside source static 172.20.0.10 198.51.100.2", with: ["ip nat inside source static 172.20.0.10 198.51.100.3"] },
      { device: "edge", find: "ip nat inside source static 172.20.0.20 198.51.100.3", with: ["ip nat inside source static 172.20.0.20 198.51.100.2"] },
      { device: "edge", find: "ip access-group OUTSIDE-IN in", with: ["ip access-group OUTSIDE-IN out"] },
      { device: "edge", find: "access-list 1 permit 192.168.1.0 0.0.0.255", with: ["access-list 1 permit 192.168.10.0 0.0.0.255"] },
      { device: "edge", find: "permit icmp any 198.51.100.0 0.0.0.7 echo-reply", with: [] },
      { device: "edge", after: "ip access-list extended DMZ-IN", find: "permit icmp 172.20.0.0 0.0.0.255 192.168.1.0 0.0.0.255 echo-reply", with: [] },
      { device: "edge", find: "permit ip any any", after: "ip access-list extended DMZ-IN", with: ["permit icmp 172.20.0.0 0.0.0.255 192.168.1.0 0.0.0.255 echo-reply", "permit ip any any"] },
    ],
  },
  "mega-dualstack-fix": {
    from: "mega-dualstack-build",
    faults: [
      { device: "r2", add: ["no ipv6 unicast-routing"] },
      { device: "r1", find: "ipv6 address 2001:db8:a::1/64", with: ["ipv6 address 2001:db8:a::1/63"] },
      { device: "r2", after: "interface g0/0", find: "ipv6 ospf 1 area 0", with: ["ipv6 ospf 1 area 1"] },
      { device: "r1", find: "ipv6 route ::/0 2001:db8:ffff::1", with: ["ipv6 route ::/0 2001:db8:fff::1"] },
      { device: "r2", find: "network 192.168.2.0 0.0.0.255 area 0", with: [] },
    ],
  },
  "mega-callcentre-fix": {
    from: "mega-callcentre-build",
    faults: [
      { device: "sw1", find: "no ip dhcp snooping information option", with: [] },
      { device: "sw2", after: "interface g0/1", find: "ip dhcp snooping trust", with: [] },
      { device: "sw2", after: "interface g0/1", find: "switchport trunk native vlan 998", with: [] },
      { device: "sw2", add: ["interface g0/1", "spanning-tree guard root"] },
      { device: "sw1", after: "interface g0/1", find: "ip arp inspection trust", with: [] },
      { device: "sw1", add: ["interface fa0/1", "switchport port-security maximum 1", "switchport port-security violation shutdown"] },
    ],
  },
  "mega-ospf-areas-fix": {
    from: "mega-ospf-areas-build",
    faults: [
      { device: "north", find: "network 10.0.1.0 0.0.0.3 area 0", with: ["network 10.0.1.0 0.0.0.3 area 1"] },
      { device: "south", find: "no passive-interface g0/0", with: [] },
      { device: "south", add: ["interface g0/0", "ip ospf hello-interval 5"] },
      { device: "north", find: "area 1 range 10.1.0.0 255.255.0.0", with: ["area 1 range 10.1.0.0 255.255.255.0"] },
      { device: "hq", find: "default-information originate", with: [] },
    ],
  },
  "mega-warehouse-fix": {
    from: "mega-warehouse-build",
    faults: [
      { device: "asw", find: "revision 1", with: ["revision 2"] },
      { device: "dswa", find: "channel-group 1 mode desirable", with: ["channel-group 1 mode auto"] },
      { device: "dswb", find: "channel-group 1 mode desirable", with: ["channel-group 1 mode auto"] },
      { device: "dswb", find: "spanning-tree mst 2 priority 24576", with: [] },
      { device: "asw", after: "interface fa0/4", find: "switchport access vlan 40", with: ["switchport access vlan 30"] },
      { device: "dswb", find: "network 10.10.40.0 0.0.0.255 area 0", with: [] },
    ],
  },
  "mega-services-fix": {
    from: "mega-services-build",
    faults: [
      { device: "edge", find: "ip helper-address 10.50.20.5", with: ["ip helper-address 10.50.20.50"] },
      { device: "srv", find: "ip route 0.0.0.0 0.0.0.0 10.50.20.1", with: [] },
      { device: "sw1", find: "ntp server 10.50.20.1", with: ["ntp server 10.50.20.11"] },
      { device: "edge", find: "logging host 10.50.20.10", with: ["logging host 10.50.21.10"] },
      { device: "sw1", find: "snmp-server community PP-MONITOR ro", with: ["snmp-server community PP-MONTOR ro"] },
      { device: "edge", find: "transport input ssh", with: ["transport input telnet"] },
    ],
  },
  "mega-cafe-wifi-fix": {
    from: "mega-cafe-wifi-build",
    faults: [
      { device: "wlc", find: "username admin privilege 15 secret Cafe-Admin-1", with: ["username admin secret Cafe-Admin-1"] },
      { device: "wlc", add: ["wlan STAFF", "shutdown", "security wpa psk set-key ascii 0 Staff-Wifi-2025", "exit"] },
      { device: "wlc", add: ["ap {mac:appatio}", "no policy-tag", "exit"] },
      { device: "wlc", after: "wireless profile policy GUEST-POLICY", find: "vlan 20", with: ["vlan 21"] },
      { device: "sw1", add: ["interface g0/2", "switchport trunk allowed vlan 10,99"] },
    ],
  },
  "mega-hospital-wifi-fix": {
    from: "mega-hospital-wifi-build",
    faults: [
      { device: "core", find: "option 43 hex f104.0a1e.3c0a", with: ["option 43 hex f104.0a1e.3c0b"] },
      { device: "wlc", add: ["wireless profile policy CLINICAL-POL", "shutdown", "exit"] },
      { device: "wlc", add: ["wlan PATIENT", "shutdown", "security wpa", "security wpa wpa2", "security wpa akm psk", "security wpa psk set-key ascii 0 Patient-2026", "no shutdown", "exit"] },
      { device: "core", add: ["interface g1/0/10", "switchport trunk allowed vlan 10,60"] },
      { device: "core", find: "ip access-group PATIENT-IN in", with: [] },
      { device: "core", add: ["interface vlan 10", "ip access-group PATIENT-IN in"] },
    ],
  },
  "mega-retail-fix": {
    from: "mega-retail-build",
    faults: [
      { device: "hq", find: "ip route 172.21.0.0 255.255.0.0 10.1.1.2", with: ["ip route 172.21.0.0 255.255.255.0 10.1.1.2"] },
      { device: "store2", find: "ip route 0.0.0.0 0.0.0.0 10.1.2.1", with: ["ip route 0.0.0.0 0.0.0.0 10.1.2.5"] },
      { device: "store1", find: "permit ip 172.21.1.0 0.0.0.255 host 172.20.20.10", with: ["permit ip 172.21.1.0 0.0.0.255 host 172.20.20.100"] },
      { device: "hq", find: "ip access-group PAY-SRV-ACCESS out", with: ["ip access-group PAY-SRV-ACCESS in"] },
      { device: "hqsw", add: ["interface fa0/2", "switchport access vlan 20"] },
    ],
  },
  "mega-ospf-dr-fix": {
    from: "mega-ospf-dr-build",
    faults: [
      { device: "r3", add: ["interface g0/0", "ip ospf hello-interval 15"] },
      { device: "r2", find: "ip ospf priority 200", with: ["ip ospf priority 0"] },
      { device: "r1", after: "interface g0/2", find: "ip ospf cost 50", with: [] },
      { device: "r2", find: "network 10.2.0.0 0.0.0.255 area 0", with: [] },
    ],
  },
};

const on = (id: string, ...lines: string[]): Step[] => lines.map((line) => [id, line] as Step);

export const MEGA_SOLUTIONS: Record<string, Step[][]> = {
  "mega-clinic-build": [
    ["answer no to the initial configuration dialog on each device", ...on("r1", "hostname R1", "enable secret PassPath1", "no ip domain-lookup"), ...on("sw1", "hostname SW1", "enable secret PassPath1", "no ip domain-lookup")],
    on("sw1", "vlan 10", "name STAFF", "vlan 20", "name IMAGING", "vlan 30", "name GUEST", "vlan 99", "name MGMT"),
    on(
      "sw1",
      "interface fa0/1",
      "switchport mode access",
      "switchport access vlan 10",
      "spanning-tree portfast",
      "spanning-tree bpduguard enable",
      "interface fa0/2",
      "switchport mode access",
      "switchport access vlan 30",
      "spanning-tree portfast",
      "spanning-tree bpduguard enable",
      "interface fa0/24",
      "switchport mode access",
      "switchport access vlan 20",
      "spanning-tree portfast",
      "spanning-tree bpduguard enable"
    ),
    on("sw1", "interface g0/1", "switchport mode trunk", "switchport trunk allowed vlan 10,20,30,99", "switchport nonegotiate"),
    on(
      "r1",
      "interface g0/1",
      "no shutdown",
      "interface g0/1.10",
      "encapsulation dot1q 10",
      "ip address 192.168.10.1 255.255.255.0",
      "interface g0/1.20",
      "encapsulation dot1q 20",
      "ip address 192.168.20.1 255.255.255.0",
      "interface g0/1.30",
      "encapsulation dot1q 30",
      "ip address 192.168.30.1 255.255.255.0",
      "interface g0/1.99",
      "encapsulation dot1q 99",
      "ip address 192.168.99.1 255.255.255.0"
    ),
    [...on("sw1", "interface vlan 99", "ip address 192.168.99.2 255.255.255.0", "no shutdown", "exit", "ip default-gateway 192.168.99.1"), ...on("r1", "ping 192.168.99.2")],
    [
      ...on(
        "r1",
        "ip dhcp excluded-address 192.168.10.1 192.168.10.20",
        "ip dhcp excluded-address 192.168.30.1 192.168.30.20",
        "ip dhcp pool STAFF",
        "network 192.168.10.0 255.255.255.0",
        "default-router 192.168.10.1",
        "dns-server 8.8.8.8",
        "ip dhcp pool GUEST",
        "network 192.168.30.0 255.255.255.0",
        "default-router 192.168.30.1",
        "dns-server 8.8.8.8"
      ),
      ...on("reception", "ipconfig /renew"),
      ...on("guest", "ipconfig /renew"),
    ],
    [
      ...on(
        "r1",
        "interface g0/0",
        "ip address 203.0.113.2 255.255.255.252",
        "ip nat outside",
        "no shutdown",
        "interface g0/1.10",
        "ip nat inside",
        "interface g0/1.20",
        "ip nat inside",
        "interface g0/1.30",
        "ip nat inside",
        "interface g0/1.99",
        "ip nat inside",
        "exit",
        "ip route 0.0.0.0 0.0.0.0 203.0.113.1",
        "access-list 1 permit 192.168.0.0 0.0.255.255",
        "ip nat inside source list 1 interface g0/0 overload"
      ),
      ...on("reception", "ping 8.8.8.8"),
    ],
    [
      "DHCP (UDP 67) and DNS to the gateway must still work, so permit those before the deny",
      ...on(
        "r1",
        "ip access-list extended GUEST-IN",
        "permit udp any any eq 67",
        "permit udp any host 192.168.30.1 eq 53",
        "deny ip any 192.168.0.0 0.0.255.255",
        "permit ip any any",
        "interface g0/1.30",
        "ip access-group GUEST-IN in"
      ),
      ...on("guest", "ping 192.168.20.10"),
    ],
    on(
      "sw1",
      "ip domain-name brightsmile.lab",
      "username itadmin secret Clinic-Admin1",
      "crypto key generate rsa modulus 2048",
      "ip ssh version 2",
      "line vty 0 15",
      "login local",
      "transport input ssh"
    ),
    [...on("reception", "ping 8.8.8.8", "ping 192.168.20.10"), ...on("guest", "ping 8.8.8.8"), ...on("r1", "copy running-config startup-config"), ...on("sw1", "copy running-config startup-config")],
  ],

  "mega-clinic-fix": [
    [...on("sw1", "show interfaces trunk"), ...on("r1", "show ip interface brief", "show ip nat statistics", "show ip dhcp pool"), ...on("reception", "ipconfig")],
    [
      "the STAFF pool hands out .254 as the gateway, and Gi0/1.10 isn't a NAT inside interface",
      ...on("r1", "ip dhcp pool STAFF", "default-router 192.168.10.1", "interface g0/1.10", "ip nat inside"),
      ...on("reception", "ipconfig /renew", "ping 8.8.8.8"),
    ],
    ["Gi0/1.20 tags with VLAN 21", ...on("r1", "interface g0/1.20", "encapsulation dot1q 20"), ...on("reception", "ping 192.168.20.10")],
    ["the trunk to R1 doesn't allow VLAN 30", ...on("sw1", "interface g0/1", "switchport trunk allowed vlan add 30"), ...on("guest", "ipconfig /renew")],
    ["outbound on Gi0/1.30 it drops everything going to the guests", ...on("r1", "interface g0/1.30", "no ip access-group GUEST-IN out", "ip access-group GUEST-IN in"), ...on("guest", "ping 8.8.8.8")],
    on("sw1", "line vty 0 15", "transport input ssh"),
    [...on("reception", "ping 8.8.8.8", "ping 192.168.20.10"), ...on("guest", "ping 8.8.8.8"), ...on("r1", "copy running-config startup-config"), ...on("sw1", "copy running-config startup-config")],
  ],

  "mega-hotel-build": [
    ["answer no to the initial configuration dialog on each device", ...on("edge", "hostname EDGE", "enable secret PassPath1", "no ip domain-lookup"), ...on("core", "hostname CORE", "enable secret PassPath1", "no ip domain-lookup"), ...on("access1", "hostname ACCESS1", "enable secret PassPath1", "no ip domain-lookup")],
    [...on("core", "vlan 10", "name STAFF", "vlan 20", "name ROOMS", "vlan 30", "name POS"), ...on("access1", "vlan 10", "name STAFF", "vlan 20", "name ROOMS", "vlan 30", "name POS")],
    [
      ...on("core", "interface range g1/0/1 - 2", "channel-group 1 mode active", "interface port-channel 1", "switchport mode trunk", "switchport trunk allowed vlan 10,20,30"),
      ...on("access1", "interface range g0/1 - 2", "channel-group 1 mode active", "interface port-channel 1", "switchport mode trunk", "switchport trunk allowed vlan 10,20,30"),
      ...on("access1", "show etherchannel summary"),
    ],
    [
      ...on(
        "access1",
        "interface range fa0/1 - 4",
        "switchport mode access",
        "spanning-tree portfast",
        "spanning-tree bpduguard enable",
        "interface fa0/1",
        "switchport access vlan 10",
        "interface fa0/2",
        "switchport access vlan 20",
        "interface fa0/3",
        "switchport access vlan 30",
        "interface fa0/4",
        "switchport access vlan 20"
      ),
      ...on("core", "spanning-tree vlan 10,20,30 root primary"),
    ],
    on("core", "ip routing", "interface vlan 10", "ip address 10.10.10.1 255.255.255.0", "no shutdown", "interface vlan 20", "ip address 10.10.20.1 255.255.255.0", "no shutdown", "interface vlan 30", "ip address 10.10.30.1 255.255.255.0", "no shutdown"),
    [
      ...on("core", "interface g1/0/24", "no switchport", "ip address 10.1.1.2 255.255.255.252", "no shutdown"),
      ...on("edge", "interface g0/0/1", "ip address 10.1.1.1 255.255.255.252", "no shutdown", "interface g0/0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown"),
      ...on("core", "ping 10.1.1.1"),
    ],
    [
      ...on("edge", "router ospf 1", "router-id 1.1.1.1", "network 10.1.1.0 0.0.0.3 area 0", "default-information originate", "exit", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"),
      ...on(
        "core",
        "router ospf 1",
        "router-id 2.2.2.2",
        "network 10.1.1.0 0.0.0.3 area 0",
        "network 10.10.10.0 0.0.0.255 area 0",
        "network 10.10.20.0 0.0.0.255 area 0",
        "network 10.10.30.0 0.0.0.255 area 0",
        "passive-interface vlan 10",
        "passive-interface vlan 20",
        "passive-interface vlan 30"
      ),
      ...on("core", "show ip route ospf"),
    ],
    [
      ...on(
        "core",
        "ip dhcp excluded-address 10.10.10.1 10.10.10.9",
        "ip dhcp excluded-address 10.10.20.1 10.10.20.9",
        "ip dhcp pool STAFF",
        "network 10.10.10.0 255.255.255.0",
        "default-router 10.10.10.1",
        "dns-server 8.8.8.8",
        "ip dhcp pool ROOMS",
        "network 10.10.20.0 255.255.255.0",
        "default-router 10.10.20.1",
        "dns-server 8.8.8.8"
      ),
      ...on("frontdesk", "ipconfig /renew"),
      ...on("room101", "ipconfig /renew"),
      ...on("kiosk", "ipconfig /renew"),
    ],
    [
      ...on("edge", "access-list 1 permit 10.10.0.0 0.0.255.255", "ip nat inside source list 1 interface g0/0/0 overload", "interface g0/0/1", "ip nat inside", "interface g0/0/0", "ip nat outside"),
      ...on("frontdesk", "ping 8.8.8.8"),
    ],
    on("core", "ip access-list extended ROOMS-IN", "permit udp any any eq 67", "deny ip any 10.0.0.0 0.255.255.255", "permit ip any any", "interface vlan 20", "ip access-group ROOMS-IN in"),
    on("core", "ip access-list extended POS-IN", "permit ip 10.10.30.0 0.0.0.255 host 198.51.100.50", "deny ip any any", "interface vlan 30", "ip access-group POS-IN in"),
    on(
      "access1",
      "interface fa0/4",
      "switchport port-security",
      "switchport port-security maximum 1",
      "switchport port-security mac-address sticky",
      "switchport port-security violation shutdown"
    ),
    [
      ...on("frontdesk", "ping 8.8.8.8"),
      ...on("room101", "ping 8.8.8.8"),
      ...on("pos", "ping 198.51.100.50"),
      ...on("core", "copy running-config startup-config"),
      ...on("access1", "copy running-config startup-config"),
      ...on("edge", "copy running-config startup-config"),
    ],
  ],
  "mega-hotel-fix": [
    [...on("access1", "show etherchannel summary", "show port-security"), ...on("core", "show ip ospf neighbor", "show ip route", "show access-lists")],
    ["both ends are LACP passive, so neither starts the negotiation", ...on("access1", "interface range g0/1 - 2", "channel-group 1 mode active"), ...on("access1", "show etherchannel summary"), ...on("frontdesk", "ipconfig /renew")],
    [
      "the 0.0.0.0 wildcard only matches 10.1.1.0 itself, not CORE's 10.1.1.2",
      ...on("core", "router ospf 1", "no network 10.1.1.0 0.0.0.0 area 0", "network 10.1.1.0 0.0.0.3 area 0"),
      ...on("core", "show ip ospf neighbor"),
    ],
    on("edge", "router ospf 1", "default-information originate"),
    [...on("core", "ip dhcp pool ROOMS", "dns-server 8.8.8.8"), ...on("room101", "ipconfig /renew", "ping 8.8.8.8")],
    [
      "the permit names 198.51.100.5, not .50",
      ...on("core", "ip access-list extended POS-IN", "no permit ip 10.10.30.0 0.0.0.255 host 198.51.100.5", "5 permit ip 10.10.30.0 0.0.0.255 host 198.51.100.50"),
      ...on("pos", "ping 198.51.100.50"),
    ],
    [
      "only a made-up static address was allowed, so the kiosk's first frame shut the port",
      ...on(
        "access1",
        "interface fa0/4",
        "no switchport port-security mac-address 0011.2233.4455",
        "switchport port-security mac-address sticky",
        "shutdown",
        "no shutdown"
      ),
      ...on("kiosk", "ipconfig /renew"),
    ],
    [
      ...on("frontdesk", "ping 8.8.8.8"),
      ...on("room101", "ping 8.8.8.8"),
      ...on("pos", "ping 198.51.100.50"),
      ...on("core", "copy running-config startup-config"),
      ...on("access1", "copy running-config startup-config"),
      ...on("edge", "copy running-config startup-config"),
    ],
  ],

  "mega-school-build": [
    ["answer no to the initial configuration dialog on each device", ...on("edge", "hostname EDGE", "enable secret PassPath1", "no ip domain-lookup"), ...on("dsw1", "hostname DSW1", "enable secret PassPath1", "no ip domain-lookup"), ...on("dsw2", "hostname DSW2", "enable secret PassPath1", "no ip domain-lookup"), ...on("asw1", "hostname ASW1", "enable secret PassPath1", "no ip domain-lookup"), ...on("asw2", "hostname ASW2", "enable secret PassPath1", "no ip domain-lookup")],
    [...on("dsw1", "vlan 10", "name TEACHERS", "vlan 20", "name STUDENTS", "exit", "spanning-tree mode rapid-pvst"), ...on("dsw2", "vlan 10", "name TEACHERS", "vlan 20", "name STUDENTS", "exit", "spanning-tree mode rapid-pvst"), ...on("asw1", "vlan 10", "name TEACHERS", "vlan 20", "name STUDENTS", "exit", "spanning-tree mode rapid-pvst"), ...on("asw2", "vlan 10", "name TEACHERS", "vlan 20", "name STUDENTS", "exit", "spanning-tree mode rapid-pvst")],
    [
      ...on("dsw1", "interface range g1/0/22 - 23", "channel-group 1 mode active", "interface port-channel 1", "switchport mode trunk"),
      ...on("dsw2", "interface range g1/0/22 - 23", "channel-group 1 mode active", "interface port-channel 1", "switchport mode trunk"),
      ...on("dsw1", "show etherchannel summary"),
    ],
    [
      ...on("dsw1", "interface range g1/0/1 - 2", "switchport mode trunk"),
      ...on("dsw2", "interface range g1/0/1 - 2", "switchport mode trunk"),
      ...on("asw1", "interface range g0/1 - 2", "switchport mode trunk", "interface range fa0/1 - 2", "switchport mode access", "spanning-tree portfast", "spanning-tree bpduguard enable", "interface fa0/1", "switchport access vlan 10", "interface fa0/2", "switchport access vlan 20"),
      ...on("asw2", "interface range g0/1 - 2", "switchport mode trunk", "interface range fa0/1 - 2", "switchport mode access", "spanning-tree portfast", "spanning-tree bpduguard enable", "interface fa0/1", "switchport access vlan 20", "interface fa0/2", "switchport access vlan 10"),
    ],
    [
      ...on("dsw1", "spanning-tree vlan 10 root primary", "spanning-tree vlan 20 root secondary"),
      ...on("dsw2", "spanning-tree vlan 20 root primary", "spanning-tree vlan 10 root secondary"),
      ...on("asw1", "show spanning-tree vlan 10"),
    ],
    [
      ...on("dsw1", "ip routing", "interface vlan 10", "ip address 172.16.10.2 255.255.255.0", "standby 10 ip 172.16.10.1", "standby 10 priority 110", "standby 10 preempt", "no shutdown", "interface vlan 20", "ip address 172.16.20.2 255.255.255.0", "standby 20 ip 172.16.20.1", "no shutdown"),
      ...on("dsw2", "ip routing", "interface vlan 10", "ip address 172.16.10.3 255.255.255.0", "standby 10 ip 172.16.10.1", "no shutdown", "interface vlan 20", "ip address 172.16.20.3 255.255.255.0", "standby 20 ip 172.16.20.1", "standby 20 priority 110", "standby 20 preempt", "no shutdown"),
      ...on("dsw1", "show standby brief"),
    ],
    [
      ...on("edge", "interface g0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 10.0.1.1 255.255.255.252", "no shutdown", "interface g0/2", "ip address 10.0.2.1 255.255.255.252", "no shutdown", "exit", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "router ospf 1", "router-id 1.1.1.1", "network 10.0.1.0 0.0.0.3 area 0", "network 10.0.2.0 0.0.0.3 area 0", "default-information originate"),
      ...on("dsw1", "interface g1/0/24", "no switchport", "ip address 10.0.1.2 255.255.255.252", "no shutdown", "router ospf 1", "router-id 2.2.2.2", "network 10.0.1.0 0.0.0.3 area 0", "network 172.16.10.0 0.0.0.255 area 0", "network 172.16.20.0 0.0.0.255 area 0", "passive-interface vlan 10", "passive-interface vlan 20"),
      ...on("dsw2", "interface g1/0/24", "no switchport", "ip address 10.0.2.2 255.255.255.252", "no shutdown", "router ospf 1", "router-id 3.3.3.3", "network 10.0.2.0 0.0.0.3 area 0", "network 172.16.10.0 0.0.0.255 area 0", "network 172.16.20.0 0.0.0.255 area 0", "passive-interface vlan 10", "passive-interface vlan 20"),
      ...on("edge", "show ip ospf neighbor"),
    ],
    [
      ...on("edge", "ip dhcp excluded-address 172.16.10.1 172.16.10.20", "ip dhcp excluded-address 172.16.20.1 172.16.20.20", "ip dhcp pool TEACHERS", "network 172.16.10.0 255.255.255.0", "default-router 172.16.10.1", "dns-server 8.8.8.8", "ip dhcp pool STUDENTS", "network 172.16.20.0 255.255.255.0", "default-router 172.16.20.1", "dns-server 8.8.8.8"),
      ...on("dsw1", "interface vlan 10", "ip helper-address 10.0.1.1", "interface vlan 20", "ip helper-address 10.0.1.1"),
      ...on("dsw2", "interface vlan 10", "ip helper-address 10.0.2.1", "interface vlan 20", "ip helper-address 10.0.2.1"),
      ...on("teacher", "ipconfig /renew"),
      ...on("student1", "ipconfig /renew"),
      ...on("student2", "ipconfig /renew"),
    ],
    [
      ...on("edge", "access-list 1 permit 172.16.0.0 0.0.255.255", "ip nat inside source list 1 interface g0/0 overload", "interface g0/0", "ip nat outside", "interface g0/1", "ip nat inside", "interface g0/2", "ip nat inside"),
      ...on("teacher", "ping 8.8.8.8"),
    ],
    [
      ...on("dsw1", "ip access-list extended STUDENTS-IN", "permit udp any any eq 67", "deny ip 172.16.20.0 0.0.0.255 172.16.10.0 0.0.0.255", "permit ip any any", "interface vlan 20", "ip access-group STUDENTS-IN in"),
      ...on("dsw2", "ip access-list extended STUDENTS-IN", "permit udp any any eq 67", "deny ip 172.16.20.0 0.0.0.255 172.16.10.0 0.0.0.255", "permit ip any any", "interface vlan 20", "ip access-group STUDENTS-IN in"),
    ],
    [...on("teacher", "ping 8.8.8.8", "ping 172.16.10.50"), ...on("student2", "ping 8.8.8.8"), ...on("edge", "copy running-config startup-config"), ...on("dsw1", "copy running-config startup-config"), ...on("dsw2", "copy running-config startup-config"), ...on("asw1", "copy running-config startup-config"), ...on("asw2", "copy running-config startup-config")],
  ],
  "mega-school-fix": [
    [...on("dsw1", "show standby brief"), ...on("dsw2", "show standby brief"), ...on("asw1", "show spanning-tree vlan 10"), ...on("asw2", "show interfaces trunk"), ...on("edge", "show ip ospf neighbor", "show ip dhcp pool")],
    ["DSW2 is in group 11, so each switch is alone in its group", ...on("dsw2", "interface vlan 10", "no standby 11 ip 172.16.10.1", "standby 10 ip 172.16.10.1"), ...on("dsw2", "show standby brief"), ...on("teacher", "ipconfig /renew")],
    ["DSW2 has priority 0 for VLAN 10", ...on("dsw2", "no spanning-tree vlan 10 priority 0", "spanning-tree vlan 10 root secondary"), ...on("asw1", "show spanning-tree vlan 10")],
    ["ASW2 Gi0/2 uses native VLAN 99, DSW2 Gi1/0/2 VLAN 1", ...on("asw2", "interface g0/2", "no switchport trunk native vlan 99")],
    ["the pool is for 172.16.21.0", ...on("edge", "ip dhcp pool STUDENTS", "no network 172.16.21.0 255.255.255.0", "network 172.16.20.0 255.255.255.0"), ...on("student1", "ipconfig /renew"), ...on("student2", "ipconfig /renew")],
    ["EDGE's link to DSW2 is passive, so there's no adjacency", ...on("edge", "router ospf 1", "no passive-interface g0/2"), ...on("dsw2", "show ip route ospf"), ...on("student2", "ping 8.8.8.8")],
    ["the ACL is on DSW1 only", ...on("dsw2", "interface vlan 20", "ip access-group STUDENTS-IN in"), ...on("student2", "ping 172.16.10.50")],
    [...on("teacher", "ping 8.8.8.8", "ping 172.16.10.50"), ...on("student2", "ping 8.8.8.8"), ...on("edge", "copy running-config startup-config"), ...on("dsw1", "copy running-config startup-config"), ...on("dsw2", "copy running-config startup-config"), ...on("asw1", "copy running-config startup-config"), ...on("asw2", "copy running-config startup-config")],
  ],

  "mega-logistics-build": [
    ["answer no to the initial configuration dialog on each device", ...on("hq", "hostname HQ", "enable secret PassPath1", "no ip domain-lookup"), ...on("core", "hostname HQ-CORE", "enable secret PassPath1", "no ip domain-lookup"), ...on("branch", "hostname BRANCH", "enable secret PassPath1", "no ip domain-lookup"), ...on("brsw", "hostname BR-SW", "enable secret PassPath1", "no ip domain-lookup")],
    on("core", "vlan 10", "name OFFICE", "interface range g1/0/1 - 2", "switchport mode access", "switchport access vlan 10", "spanning-tree portfast", "exit", "ip routing", "interface vlan 10", "ip address 10.1.10.1 255.255.255.0", "no shutdown"),
    [
      ...on("hq", "interface g0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 10.0.1.1 255.255.255.252", "no shutdown", "interface g0/2", "ip address 10.0.0.1 255.255.255.252", "no shutdown"),
      ...on("core", "interface g1/0/24", "no switchport", "ip address 10.0.1.2 255.255.255.252", "no shutdown", "interface g1/0/23", "no switchport", "ip address 10.0.9.1 255.255.255.252", "no shutdown"),
      ...on("branch", "interface g0/0", "ip address 10.0.0.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 10.2.10.1 255.255.255.0", "no shutdown", "interface g0/2", "ip address 10.0.9.2 255.255.255.252", "no shutdown"),
      ...on("hq", "ping 10.0.0.2"),
      ...on("core", "ping 10.0.9.2", "ping 10.0.1.1"),
    ],
    [
      ...on("hq", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "ip route 10.1.10.0 255.255.255.0 10.0.1.2", "ip route 10.2.10.0 255.255.255.0 10.0.0.2"),
      ...on("core", "ip route 0.0.0.0 0.0.0.0 10.0.1.1", "ip route 10.2.10.0 255.255.255.0 10.0.1.1"),
      ...on("branch", "ip route 0.0.0.0 0.0.0.0 10.0.0.1"),
      ...on("branch", "ping 10.1.10.1"),
    ],
    [
      "the 10 at the end is the administrative distance: higher than the primary route's 1, so it stays out of the table until the primary goes",
      ...on("branch", "ip route 0.0.0.0 0.0.0.0 10.0.9.1 10"),
      ...on("core", "ip route 10.2.10.0 255.255.255.0 10.0.9.2 10"),
      ...on("hq", "ip route 10.2.10.0 255.255.255.0 10.0.1.2 10"),
    ],
    [
      ...on("core", "ip dhcp excluded-address 10.1.10.1 10.1.10.20", "ip dhcp pool HQ", "network 10.1.10.0 255.255.255.0", "default-router 10.1.10.1", "dns-server 8.8.8.8"),
      ...on("branch", "ip dhcp excluded-address 10.2.10.1 10.2.10.20", "ip dhcp pool BRANCH", "network 10.2.10.0 255.255.255.0", "default-router 10.2.10.1", "dns-server 8.8.8.8"),
      ...on("hqpc", "ipconfig /renew"),
      ...on("brpc1", "ipconfig /renew"),
      ...on("brpc2", "ipconfig /renew"),
    ],
    [
      ...on("hq", "access-list 1 permit 10.0.0.0 0.255.255.255", "ip nat inside source list 1 interface g0/0 overload", "interface g0/0", "ip nat outside", "interface g0/1", "ip nat inside", "interface g0/2", "ip nat inside"),
      ...on("brpc1", "ping 8.8.8.8"),
    ],
    [
      ...on("branch", "interface g0/0", "shutdown"),
      ...on("branch", "show ip route static"),
      ...on("brpc1", "ping 8.8.8.8", "ping 10.1.10.1"),
      ...on("branch", "interface g0/0", "no shutdown"),
      ...on("branch", "show ip route static"),
    ],
    [
      ...on("hq", "ntp master 3", "logging host 10.1.10.10", "logging trap warnings", "service timestamps log datetime msec"),
      ...on("core", "ntp server 10.0.1.1", "logging host 10.1.10.10", "logging trap warnings", "service timestamps log datetime msec"),
      ...on("branch", "ntp server 10.0.0.1", "logging host 10.1.10.10", "logging trap warnings", "service timestamps log datetime msec"),
      ...on("branch", "show ntp associations"),
    ],
    [...on("brpc1", "ping 8.8.8.8", "ping 10.1.10.1"), ...on("hqpc", "ping 8.8.8.8"), ...on("hq", "copy running-config startup-config"), ...on("core", "copy running-config startup-config"), ...on("branch", "copy running-config startup-config"), ...on("brsw", "copy running-config startup-config")],
  ],
  "mega-logistics-fix": [
    [...on("core", "show ip route", "show logging"), ...on("branch", "show ip route", "show ntp associations"), ...on("hq", "show ip nat statistics")],
    ["Gi0/2 isn't a NAT inside interface", ...on("hq", "interface g0/2", "ip nat inside"), ...on("brpc1", "ping 8.8.8.8")],
    ["Fa0/2 was moved to VLAN 20", ...on("brsw", "interface fa0/2", "switchport access vlan 1"), ...on("brpc2", "ipconfig /renew")],
    ["the next hop 10.0.1.5 isn't on the link", ...on("core", "no ip route 10.2.10.0 255.255.255.0 10.0.1.5", "ip route 10.2.10.0 255.255.255.0 10.0.1.1"), ...on("hqpc", "ping 10.2.10.1")],
    [
      ...on("branch", "no ip route 0.0.0.0 0.0.0.0 10.0.9.5 10", "ip route 0.0.0.0 0.0.0.0 10.0.9.1 10", "interface g0/0", "shutdown"),
      ...on("brpc1", "ping 8.8.8.8"),
      ...on("branch", "interface g0/0", "no shutdown"),
    ],
    [...on("branch", "no ntp server 10.0.0.9", "ntp server 10.0.0.1"), ...on("core", "no logging host 10.1.10.100", "logging host 10.1.10.10")],
    [...on("brpc1", "ping 8.8.8.8"), ...on("brpc2", "ping 8.8.8.8"), ...on("hqpc", "ping 8.8.8.8"), ...on("hq", "copy running-config startup-config"), ...on("core", "copy running-config startup-config"), ...on("branch", "copy running-config startup-config"), ...on("brsw", "copy running-config startup-config")],
  ],

  "mega-dmz-build": [
    ["answer no to the initial configuration dialog on each device", ...on("edge", "hostname EDGE", "enable secret PassPath1", "no ip domain-lookup"), ...on("lansw", "hostname LAN-SW", "enable secret PassPath1", "no ip domain-lookup"), ...on("dmzsw", "hostname DMZ-SW", "enable secret PassPath1", "no ip domain-lookup")],
    [
      ...on("edge", "interface g0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 192.168.1.1 255.255.255.0", "no shutdown", "interface g0/2", "ip address 172.20.0.1 255.255.255.0", "no shutdown", "exit", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"),
      ...on("web", "ping 172.20.0.1"),
    ],
    [...on("edge", "ip dhcp excluded-address 192.168.1.1 192.168.1.20", "ip dhcp pool STAFF", "network 192.168.1.0 255.255.255.0", "default-router 192.168.1.1", "dns-server 8.8.8.8"), ...on("staff", "ipconfig /renew")],
    [
      ...on("edge", "ip nat inside source static 172.20.0.10 198.51.100.2", "ip nat inside source static 172.20.0.20 198.51.100.3", "interface g0/0", "ip nat outside", "interface g0/1", "ip nat inside", "interface g0/2", "ip nat inside"),
      ...on("isp", "ping 198.51.100.2"),
    ],
    [...on("edge", "ip nat pool STAFF-POOL 198.51.100.4 198.51.100.6 netmask 255.255.255.248", "access-list 1 permit 192.168.1.0 0.0.0.255", "ip nat inside source list 1 pool STAFF-POOL overload"), ...on("staff", "ping 8.8.8.8")],
    [
      "inbound on the outside interface, ACLs see the packet before NAT: use the public addresses",
      ...on(
        "edge",
        "ip access-list extended OUTSIDE-IN",
        "permit tcp any host 198.51.100.2 eq www",
        "permit tcp any host 198.51.100.2 eq 443",
        "permit icmp any host 198.51.100.2 echo",
        "permit tcp any host 198.51.100.3 eq smtp",
        "permit icmp any 198.51.100.0 0.0.0.7 echo-reply",
        "deny ip any any",
        "interface g0/0",
        "ip access-group OUTSIDE-IN in"
      ),
      ...on("isp", "ping 198.51.100.3"),
    ],
    [
      ...on("edge", "ip access-list extended DMZ-IN", "permit icmp 172.20.0.0 0.0.0.255 192.168.1.0 0.0.0.255 echo-reply", "deny ip 172.20.0.0 0.0.0.255 192.168.1.0 0.0.0.255", "permit ip any any", "interface g0/2", "ip access-group DMZ-IN in"),
      ...on("staff", "ping 172.20.0.10"),
      ...on("web", "ping 192.168.1.1"),
    ],
    [
      ...on("lansw", "interface fa0/1", "switchport mode access", "spanning-tree portfast", "spanning-tree bpduguard enable", "interface range fa0/2 - 24", "shutdown"),
      ...on("dmzsw", "interface range fa0/1 - 2", "switchport mode access", "spanning-tree portfast", "spanning-tree bpduguard enable", "interface range fa0/3 - 24", "shutdown"),
    ],
    [...on("staff", "ping 8.8.8.8", "ping 172.20.0.10"), ...on("isp", "ping 198.51.100.2"), ...on("edge", "copy running-config startup-config"), ...on("lansw", "copy running-config startup-config"), ...on("dmzsw", "copy running-config startup-config")],
  ],
  "mega-dmz-fix": [
    on("edge", "show ip nat translations", "show ip nat statistics", "show access-lists", "show ip interface g0/0"),
    ["the two static mappings are swapped", ...on("edge", "no ip nat inside source static 172.20.0.10 198.51.100.3", "no ip nat inside source static 172.20.0.20 198.51.100.2", "ip nat inside source static 172.20.0.10 198.51.100.2", "ip nat inside source static 172.20.0.20 198.51.100.3")],
    ["it's applied outbound", ...on("edge", "interface g0/0", "no ip access-group OUTSIDE-IN out", "ip access-group OUTSIDE-IN in"), ...on("isp", "ping 198.51.100.2", "ping 198.51.100.3")],
    [
      "access list 1 matches 192.168.10.0, and OUTSIDE-IN has no echo-reply line",
      ...on("edge", "no access-list 1", "access-list 1 permit 192.168.1.0 0.0.0.255", "ip access-list extended OUTSIDE-IN", "45 permit icmp any 198.51.100.0 0.0.0.7 echo-reply"),
      ...on("staff", "ping 8.8.8.8"),
    ],
    ["the deny comes before the echo-reply permit", ...on("edge", "ip access-list extended DMZ-IN", "no 20", "5 permit icmp 172.20.0.0 0.0.0.255 192.168.1.0 0.0.0.255 echo-reply"), ...on("edge", "show access-lists DMZ-IN"), ...on("staff", "ping 172.20.0.10")],
    [...on("staff", "ping 8.8.8.8", "ping 172.20.0.10"), ...on("isp", "ping 198.51.100.2"), ...on("edge", "copy running-config startup-config")],
  ],

  "mega-dualstack-build": [
    ["answer no to the initial configuration dialog on each device", ...on("r1", "hostname R1", "enable secret PassPath1", "no ip domain-lookup"), ...on("r2", "hostname R2", "enable secret PassPath1", "no ip domain-lookup"), ...on("swa", "hostname SW-A", "enable secret PassPath1", "no ip domain-lookup"), ...on("swb", "hostname SW-B", "enable secret PassPath1", "no ip domain-lookup")],
    [
      ...on("r1", "interface g0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 10.0.12.1 255.255.255.252", "no shutdown", "interface g0/2", "ip address 192.168.1.1 255.255.255.0", "no shutdown"),
      ...on("r2", "interface g0/0", "ip address 10.0.12.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 192.168.2.1 255.255.255.0", "no shutdown"),
      ...on("r1", "ping 10.0.12.2"),
    ],
    [
      ...on("r1", "router ospf 1", "router-id 1.1.1.1", "network 10.0.12.0 0.0.0.3 area 0", "network 192.168.1.0 0.0.0.255 area 0", "passive-interface g0/2", "default-information originate", "exit", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "access-list 1 permit 192.168.0.0 0.0.255.255", "ip nat inside source list 1 interface g0/0 overload", "interface g0/0", "ip nat outside", "interface g0/1", "ip nat inside", "interface g0/2", "ip nat inside"),
      ...on("r2", "router ospf 1", "router-id 2.2.2.2", "network 10.0.12.0 0.0.0.3 area 0", "network 192.168.2.0 0.0.0.255 area 0", "passive-interface g0/1"),
      ...on("r2", "show ip route ospf"),
    ],
    [
      ...on("r1", "ip dhcp excluded-address 192.168.1.1 192.168.1.10", "ip dhcp pool CAMPUS-A", "network 192.168.1.0 255.255.255.0", "default-router 192.168.1.1", "dns-server 8.8.8.8"),
      ...on("r2", "ip dhcp excluded-address 192.168.2.1 192.168.2.10", "ip dhcp pool CAMPUS-B", "network 192.168.2.0 255.255.255.0", "default-router 192.168.2.1", "dns-server 8.8.8.8"),
      ...on("pca", "ipconfig /renew", "ping 8.8.8.8"),
      ...on("pcb", "ipconfig /renew", "ping 192.168.1.1"),
    ],
    [
      ...on("r1", "ipv6 unicast-routing", "interface g0/0", "ipv6 address 2001:db8:ffff::2/64", "interface g0/1", "ipv6 address 2001:db8:12::1/64", "interface g0/2", "ipv6 address 2001:db8:a::1/64"),
      ...on("r2", "ipv6 unicast-routing", "interface g0/0", "ipv6 address 2001:db8:12::2/64", "interface g0/1", "ipv6 address 2001:db8:b::1/64"),
    ],
    [
      ...on("r1", "interface range g0/0 - 2", "ipv6 address fe80::1 link-local"),
      ...on("r2", "interface range g0/0 - 1", "ipv6 address fe80::2 link-local"),
      ...on("r1", "show ipv6 interface brief"),
    ],
    [
      ...on("r1", "ipv6 router ospf 1", "router-id 1.1.1.1", "passive-interface g0/2", "interface g0/1", "ipv6 ospf 1 area 0", "interface g0/2", "ipv6 ospf 1 area 0"),
      ...on("r2", "ipv6 router ospf 1", "router-id 2.2.2.2", "passive-interface g0/1", "interface g0/0", "ipv6 ospf 1 area 0", "interface g0/1", "ipv6 ospf 1 area 0"),
      ...on("r1", "show ipv6 ospf neighbor"),
    ],
    [...on("r1", "ipv6 route ::/0 2001:db8:ffff::1"), ...on("r2", "ipv6 route ::/0 2001:db8:12::1"), ...on("pca", "ipconfig")],
    [...on("pca", "ping 8.8.8.8"), "ping PC-B's IPv6 address (ipconfig on PC-B shows it)", ...on("pca", "ping {ipv6:pcb}"), ...on("pcb", "ping 2001:db8:ffff::1"), ...on("r1", "copy running-config startup-config"), ...on("r2", "copy running-config startup-config"), ...on("swa", "copy running-config startup-config"), ...on("swb", "copy running-config startup-config")],
  ],
  "mega-dualstack-fix": [
    [...on("r1", "show ipv6 interface brief", "show ipv6 route", "show ipv6 ospf neighbor", "show ip route"), ...on("r2", "show ipv6 interface brief")],
    ["IPv6 routing is off on R2", ...on("r2", "ipv6 unicast-routing"), ...on("pcb", "ipconfig")],
    ["SLAAC needs a /64; R1 has a /63", ...on("r1", "interface g0/2", "no ipv6 address 2001:db8:a::1/63", "ipv6 address 2001:db8:a::1/64"), ...on("pca", "ipconfig")],
    ["R2 Gi0/0 is in area 1", ...on("r2", "interface g0/0", "ipv6 ospf 1 area 0"), ...on("r1", "show ipv6 ospf neighbor")],
    ["2001:db8:fff::1 isn't the ISP", ...on("r1", "no ipv6 route ::/0 2001:db8:fff::1", "ipv6 route ::/0 2001:db8:ffff::1"), ...on("pcb", "ping 2001:db8:ffff::1")],
    ["R2 no longer advertises 192.168.2.0", ...on("r2", "router ospf 1", "network 192.168.2.0 0.0.0.255 area 0"), ...on("pca", "ping 192.168.2.1")],
    [...on("pca", "ping 8.8.8.8", "ping {ipv6:pcb}"), ...on("pcb", "ping 2001:db8:ffff::1"), ...on("r1", "copy running-config startup-config"), ...on("r2", "copy running-config startup-config")],
  ],

  "mega-callcentre-build": [
    ["answer no to the initial configuration dialog on each device", ...on("r1", "hostname R1", "enable secret PassPath1", "no ip domain-lookup"), ...on("sw1", "hostname SW1", "enable secret PassPath1", "no ip domain-lookup"), ...on("sw2", "hostname SW2", "enable secret PassPath1", "no ip domain-lookup")],
    [
      ...on("sw1", "vlan 50", "name AGENTS", "vlan 60", "name VOICE", "vlan 998", "name NATIVE", "vlan 999", "name PARKED"),
      ...on("sw2", "vlan 50", "name AGENTS", "vlan 60", "name VOICE", "vlan 998", "name NATIVE", "vlan 999", "name PARKED"),
      ...on("sw1", "interface g0/1", "switchport mode trunk", "switchport trunk allowed vlan 50,60", "interface g0/2", "switchport mode trunk", "switchport trunk allowed vlan 50,60", "switchport trunk native vlan 998"),
      ...on("sw2", "interface g0/1", "switchport mode trunk", "switchport trunk allowed vlan 50,60", "switchport trunk native vlan 998"),
    ],
    on("r1", "interface g0/1", "no shutdown", "interface g0/1.50", "encapsulation dot1q 50", "ip address 192.168.50.1 255.255.255.0", "interface g0/1.60", "encapsulation dot1q 60", "ip address 192.168.60.1 255.255.255.0"),
    [
      ...on("sw1", "interface fa0/1", "switchport mode access", "switchport access vlan 50", "switchport voice vlan 60", "spanning-tree portfast", "spanning-tree bpduguard enable"),
      ...on("sw2", "interface range fa0/1 - 2", "switchport mode access", "switchport access vlan 50", "switchport voice vlan 60", "spanning-tree portfast", "spanning-tree bpduguard enable"),
    ],
    on("r1", "ip dhcp excluded-address 192.168.50.1 192.168.50.20", "ip dhcp excluded-address 192.168.60.1 192.168.60.20", "ip dhcp pool AGENTS", "network 192.168.50.0 255.255.255.0", "default-router 192.168.50.1", "dns-server 8.8.8.8", "ip dhcp pool VOICE", "network 192.168.60.0 255.255.255.0", "default-router 192.168.60.1"),
    [
      ...on("sw1", "ip dhcp snooping", "ip dhcp snooping vlan 50,60", "no ip dhcp snooping information option", "interface g0/1", "ip dhcp snooping trust"),
      ...on("sw2", "ip dhcp snooping", "ip dhcp snooping vlan 50,60", "no ip dhcp snooping information option", "interface g0/1", "ip dhcp snooping trust"),
      ...on("agent1", "ipconfig /renew"),
      ...on("agent2", "ipconfig /renew"),
      ...on("agent3", "ipconfig /renew"),
      ...on("sw2", "show ip dhcp snooping binding"),
    ],
    [
      ...on("sw1", "ip arp inspection vlan 50", "interface g0/1", "ip arp inspection trust"),
      ...on("sw2", "ip arp inspection vlan 50", "interface g0/1", "ip arp inspection trust"),
      ...on("agent2", "ping 192.168.50.1"),
    ],
    [
      ...on("sw1", "interface fa0/1", "switchport port-security", "switchport port-security maximum 2", "switchport port-security mac-address sticky", "switchport port-security violation restrict"),
      ...on("sw2", "interface range fa0/1 - 2", "switchport port-security", "switchport port-security maximum 2", "switchport port-security mac-address sticky", "switchport port-security violation restrict"),
    ],
    [...on("sw1", "spanning-tree vlan 50,60 root primary", "interface g0/2", "spanning-tree guard root"), ...on("sw2", "show spanning-tree vlan 50")],
    [
      ...on("sw1", "interface range fa0/2 - 24", "switchport mode access", "switchport access vlan 999", "shutdown"),
      ...on("sw2", "interface range fa0/3 - 23", "switchport mode access", "switchport access vlan 999", "shutdown"),
    ],
    [...on("agent1", "ping 192.168.50.1"), ...on("agent2", "ping 192.168.50.1"), ...on("agent3", "ping 192.168.50.1"), ...on("r1", "copy running-config startup-config"), ...on("sw1", "copy running-config startup-config"), ...on("sw2", "copy running-config startup-config")],
  ],
  "mega-callcentre-fix": [
    [...on("sw1", "show ip dhcp snooping", "show ip arp inspection", "show spanning-tree inconsistentports", "show port-security"), ...on("sw2", "show ip dhcp snooping", "show ip arp inspection")],
    ["root guard on a root port blocks it", ...on("sw2", "interface g0/1", "no spanning-tree guard root"), ...on("sw2", "show spanning-tree vlan 50")],
    ["SW2's end uses VLAN 1", ...on("sw2", "interface g0/1", "switchport trunk native vlan 998")],
    [
      "SW1 inserts option 82 (R1 drops those requests), and SW2 doesn't trust its uplink",
      ...on("sw1", "no ip dhcp snooping information option"),
      ...on("sw2", "interface g0/1", "ip dhcp snooping trust"),
      ...on("agent2", "ipconfig /renew"),
      ...on("agent3", "ipconfig /renew"),
    ],
    ["SW1's uplink isn't DAI-trusted", ...on("sw1", "interface g0/1", "ip arp inspection trust")],
    [
      ...on("sw1", "interface fa0/1", "switchport port-security maximum 2", "switchport port-security violation restrict", "shutdown", "no shutdown"),
      ...on("agent1", "ipconfig /renew", "ping 192.168.50.1"),
    ],
    [...on("agent1", "ping 192.168.50.1"), ...on("agent2", "ping 192.168.50.1"), ...on("agent3", "ping 192.168.50.1"), ...on("sw1", "copy running-config startup-config"), ...on("sw2", "copy running-config startup-config")],
  ],

  "mega-ospf-areas-build": [
    ["answer no to the initial configuration dialog on each device", ...on("hq", "hostname HQ", "enable secret PassPath1", "no ip domain-lookup"), ...on("north", "hostname NORTH", "enable secret PassPath1", "no ip domain-lookup"), ...on("south", "hostname SOUTH", "enable secret PassPath1", "no ip domain-lookup")],
    [
      ...on("hq", "interface loopback 0", "ip address 1.1.1.1 255.255.255.255", "interface g0/0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown", "interface g0/0/1", "ip address 10.0.1.1 255.255.255.252", "no shutdown", "interface g0/0/2", "ip address 10.0.2.1 255.255.255.252", "no shutdown"),
      ...on("north", "interface loopback 0", "ip address 2.2.2.2 255.255.255.255", "interface loopback 1", "ip address 10.1.2.1 255.255.255.0", "interface loopback 2", "ip address 10.1.3.1 255.255.255.0", "interface g0/0", "ip address 10.0.1.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 10.1.1.1 255.255.255.0", "no shutdown"),
      ...on("south", "interface loopback 0", "ip address 3.3.3.3 255.255.255.255", "interface loopback 1", "ip address 10.2.2.1 255.255.255.0", "interface loopback 2", "ip address 10.2.3.1 255.255.255.0", "interface g0/0", "ip address 10.0.2.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 10.2.1.1 255.255.255.0", "no shutdown"),
      ...on("hq", "ping 10.0.1.2", "ping 10.0.2.2"),
      ...on("pcn", "ping 10.1.1.1"),
    ],
    [
      ...on("hq", "router ospf 1", "router-id 1.1.1.1", "network 1.1.1.1 0.0.0.0 area 0", "network 10.0.1.0 0.0.0.3 area 0", "network 10.0.2.0 0.0.0.3 area 0", "interface range g0/0/1 - 2", "ip ospf network point-to-point"),
      ...on("north", "router ospf 1", "router-id 2.2.2.2", "network 2.2.2.2 0.0.0.0 area 0", "network 10.0.1.0 0.0.0.3 area 0", "interface g0/0", "ip ospf network point-to-point"),
      ...on("south", "router ospf 1", "router-id 3.3.3.3", "network 3.3.3.3 0.0.0.0 area 0", "network 10.0.2.0 0.0.0.3 area 0", "interface g0/0", "ip ospf network point-to-point"),
      ...on("hq", "show ip ospf neighbor"),
    ],
    [
      ...on("north", "router ospf 1", "network 10.1.1.0 0.0.0.255 area 1", "network 10.1.2.0 0.0.0.255 area 1", "network 10.1.3.0 0.0.0.255 area 1", "interface range loopback 1 - 2", "ip ospf network point-to-point"),
      ...on("south", "router ospf 1", "network 10.2.1.0 0.0.0.255 area 2", "network 10.2.2.0 0.0.0.255 area 2", "network 10.2.3.0 0.0.0.255 area 2", "interface range loopback 1 - 2", "ip ospf network point-to-point"),
      ...on("hq", "show ip route ospf"),
    ],
    [
      ...on("north", "router ospf 1", "passive-interface default", "no passive-interface g0/0"),
      ...on("south", "router ospf 1", "passive-interface default", "no passive-interface g0/0"),
      ...on("north", "show ip ospf interface brief"),
    ],
    [...on("north", "router ospf 1", "area 1 range 10.1.0.0 255.255.0.0"), ...on("south", "router ospf 1", "area 2 range 10.2.0.0 255.255.0.0"), ...on("hq", "show ip route ospf")],
    [
      ...on("hq", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "router ospf 1", "default-information originate", "exit", "access-list 1 permit 10.0.0.0 0.255.255.255", "ip nat inside source list 1 interface g0/0/0 overload", "interface g0/0/0", "ip nat outside", "interface range g0/0/1 - 2", "ip nat inside"),
      ...on("pcn", "ping 8.8.8.8"),
    ],
    [...on("pcn", "ping 10.2.1.10", "ping 8.8.8.8"), ...on("pcs", "ping 8.8.8.8"), ...on("hq", "copy running-config startup-config"), ...on("north", "copy running-config startup-config"), ...on("south", "copy running-config startup-config")],
  ],
  "mega-ospf-areas-fix": [
    [...on("hq", "show ip ospf neighbor", "show ip route ospf", "show ip protocols"), ...on("north", "show ip ospf interface brief"), ...on("south", "show ip ospf interface brief")],
    ["NORTH puts the link in area 1, HQ in area 0", ...on("north", "router ospf 1", "no network 10.0.1.0 0.0.0.3 area 1", "network 10.0.1.0 0.0.0.3 area 0"), ...on("hq", "show ip ospf neighbor")],
    ["passive by default, and hello 5 against HQ's 10", ...on("south", "router ospf 1", "no passive-interface g0/0", "interface g0/0", "no ip ospf hello-interval"), ...on("hq", "show ip ospf neighbor")],
    ["a /24 mask can't summarize area 1", ...on("north", "router ospf 1", "no area 1 range 10.1.0.0 255.255.255.0", "area 1 range 10.1.0.0 255.255.0.0"), ...on("hq", "show ip route ospf")],
    [...on("hq", "router ospf 1", "default-information originate"), ...on("pcn", "ping 8.8.8.8")],
    [...on("pcn", "ping 10.2.1.10", "ping 8.8.8.8"), ...on("hq", "copy running-config startup-config"), ...on("north", "copy running-config startup-config"), ...on("south", "copy running-config startup-config")],
  ],

  "mega-warehouse-build": [
    ["answer no to the initial configuration dialog on each device", ...on("dswa", "hostname DSW-A", "enable secret PassPath1", "no ip domain-lookup"), ...on("dswb", "hostname DSW-B", "enable secret PassPath1", "no ip domain-lookup"), ...on("asw", "hostname ASW", "enable secret PassPath1", "no ip domain-lookup")],
    [...on("dswa", "vlan 10", "name PICKING", "vlan 20", "name PACKING", "vlan 30", "name OFFICE", "vlan 40", "name CCTV", "vlan 99", "name TRANSIT"), ...on("dswb", "vlan 10", "name PICKING", "vlan 20", "name PACKING", "vlan 30", "name OFFICE", "vlan 40", "name CCTV", "vlan 99", "name TRANSIT"), ...on("asw", "vlan 10", "name PICKING", "vlan 20", "name PACKING", "vlan 30", "name OFFICE", "vlan 40", "name CCTV", "vlan 99", "name TRANSIT")],
    [
      ...on("dswa", "interface range g1/0/23 - 24", "channel-group 1 mode desirable", "interface port-channel 1", "switchport mode trunk", "exit", "port-channel load-balance src-dst-ip"),
      ...on("dswb", "interface range g1/0/23 - 24", "channel-group 1 mode desirable", "interface port-channel 1", "switchport mode trunk", "exit", "port-channel load-balance src-dst-ip"),
      ...on("dswa", "show etherchannel summary"),
    ],
    [
      ...on("dswa", "interface g1/0/1", "switchport mode trunk"),
      ...on("dswb", "interface g1/0/1", "switchport mode trunk"),
      ...on("asw", "interface range g0/1 - 2", "switchport mode trunk", "interface range fa0/1 - 4", "switchport mode access", "spanning-tree portfast", "interface fa0/1", "switchport access vlan 10", "interface fa0/2", "switchport access vlan 20", "interface fa0/3", "switchport access vlan 30", "interface fa0/4", "switchport access vlan 40"),
    ],
    [...on("dswa", "spanning-tree mode mst", "spanning-tree mst configuration", "name WAREHOUSE", "revision 1", "instance 1 vlan 10,20", "instance 2 vlan 30,40", "exit"), ...on("dswb", "spanning-tree mode mst", "spanning-tree mst configuration", "name WAREHOUSE", "revision 1", "instance 1 vlan 10,20", "instance 2 vlan 30,40", "exit"), ...on("asw", "spanning-tree mode mst", "spanning-tree mst configuration", "name WAREHOUSE", "revision 1", "instance 1 vlan 10,20", "instance 2 vlan 30,40", "exit"), ...on("asw", "show spanning-tree mst configuration")],
    [
      ...on("dswa", "spanning-tree mst 1 priority 24576", "spanning-tree mst 2 priority 28672"),
      ...on("dswb", "spanning-tree mst 2 priority 24576", "spanning-tree mst 1 priority 28672"),
      ...on("asw", "show spanning-tree mst 2"),
    ],
    [
      ...on("dswa", "ip routing", "interface vlan 10", "ip address 10.10.10.1 255.255.255.0", "no shutdown", "interface vlan 20", "ip address 10.10.20.1 255.255.255.0", "no shutdown", "interface vlan 99", "ip address 10.10.99.1 255.255.255.0", "no shutdown"),
      ...on("dswb", "ip routing", "interface vlan 30", "ip address 10.10.30.1 255.255.255.0", "no shutdown", "interface vlan 40", "ip address 10.10.40.1 255.255.255.0", "no shutdown", "interface vlan 99", "ip address 10.10.99.2 255.255.255.0", "no shutdown"),
      ...on("dswa", "ping 10.10.99.2"),
      ...on("pick", "ping 10.10.10.1"),
    ],
    [
      ...on("dswa", "router ospf 1", "router-id 1.1.1.1", "passive-interface default", "no passive-interface vlan 99", "network 10.10.10.0 0.0.0.255 area 0", "network 10.10.20.0 0.0.0.255 area 0", "network 10.10.99.0 0.0.0.255 area 0"),
      ...on("dswb", "router ospf 1", "router-id 2.2.2.2", "passive-interface default", "no passive-interface vlan 99", "network 10.10.30.0 0.0.0.255 area 0", "network 10.10.40.0 0.0.0.255 area 0", "network 10.10.99.0 0.0.0.255 area 0"),
      ...on("dswa", "show ip ospf neighbor"),
    ],
    [...on("pick", "ping 10.10.40.10", "ping 10.10.30.10"), ...on("pack", "ping 10.10.40.10"), ...on("dswa", "copy running-config startup-config"), ...on("dswb", "copy running-config startup-config"), ...on("asw", "copy running-config startup-config")],
  ],
  "mega-warehouse-fix": [
    [...on("asw", "show spanning-tree mst configuration", "show spanning-tree mst 2"), ...on("dswa", "show etherchannel summary", "show ip route")],
    ["ASW has revision 2", ...on("asw", "spanning-tree mst configuration", "revision 1", "exit"), ...on("asw", "show spanning-tree mst configuration")],
    ["auto + auto never starts PAgP", ...on("dswa", "interface range g1/0/23 - 24", "channel-group 1 mode desirable"), ...on("dswa", "show etherchannel summary")],
    on("dswb", "spanning-tree mst 2 priority 24576"),
    [...on("asw", "interface fa0/4", "switchport access vlan 40"), ...on("cam", "ping 10.10.40.1")],
    [...on("dswb", "router ospf 1", "network 10.10.40.0 0.0.0.255 area 0"), ...on("pick", "ping 10.10.40.10")],
    [...on("pick", "ping 10.10.40.10", "ping 10.10.30.10"), ...on("dswa", "copy running-config startup-config"), ...on("dswb", "copy running-config startup-config"), ...on("asw", "copy running-config startup-config")],
  ],

  "mega-services-build": [
    ["answer no to the initial configuration dialog on each device", ...on("edge", "hostname EDGE", "enable secret PassPath1", "no ip domain-lookup"), ...on("sw1", "hostname SW1", "enable secret PassPath1", "no ip domain-lookup"), ...on("srv", "hostname SRV-R", "enable secret PassPath1", "no ip domain-lookup")],
    on("sw1", "vlan 10", "name USERS", "vlan 20", "name SERVERS", "interface g0/1", "switchport mode trunk", "interface range fa0/1 - 2", "switchport mode access", "switchport access vlan 10", "spanning-tree portfast", "interface range fa0/20 - 21", "switchport mode access", "switchport access vlan 20", "spanning-tree portfast", "interface vlan 20", "ip address 10.50.20.2 255.255.255.0", "no shutdown", "exit", "ip default-gateway 10.50.20.1"),
    [
      ...on("edge", "interface g0/0", "ip address 203.0.113.2 255.255.255.252", "ip nat outside", "no shutdown", "interface g0/1", "no shutdown", "interface g0/1.10", "encapsulation dot1q 10", "ip address 10.50.10.1 255.255.255.0", "ip nat inside", "interface g0/1.20", "encapsulation dot1q 20", "ip address 10.50.20.1 255.255.255.0", "ip nat inside", "exit", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "access-list 1 permit 10.50.0.0 0.0.255.255", "ip nat inside source list 1 interface g0/0 overload"),
      ...on("nms", "ping 8.8.8.8"),
      ...on("edge", "ping 10.50.20.2"),
    ],
    [
      ...on("srv", "interface g0/0", "ip address 10.50.20.5 255.255.255.0", "no shutdown", "exit", "ip route 0.0.0.0 0.0.0.0 10.50.20.1", "ip dhcp excluded-address 10.50.10.1 10.50.10.20", "ip dhcp pool USERS", "network 10.50.10.0 255.255.255.0", "default-router 10.50.10.1", "dns-server 8.8.8.8"),
      ...on("edge", "interface g0/1.10", "ip helper-address 10.50.20.5"),
      ...on("user1", "ipconfig /renew", "ping 8.8.8.8"),
      ...on("user2", "ipconfig /renew"),
    ],
    [...on("edge", "ntp server 203.0.113.1"), ...on("sw1", "ntp server 10.50.20.1"), ...on("srv", "ntp server 10.50.20.1"), ...on("sw1", "show ntp associations")],
    [...on("edge", "logging host 10.50.20.10", "logging trap notifications", "service timestamps log datetime msec"), ...on("sw1", "logging host 10.50.20.10", "logging trap notifications", "service timestamps log datetime msec"), ...on("srv", "logging host 10.50.20.10", "logging trap notifications", "service timestamps log datetime msec")],
    [
      ...on("edge", "snmp-server community PP-MONITOR ro", "snmp-server community PP-ADMIN rw", "snmp-server location 12 Harbour Road"),
      ...on("sw1", "snmp-server community PP-MONITOR ro", "snmp-server community PP-ADMIN rw", "snmp-server location 12 Harbour Road"),
    ],
    [...on("edge", "lldp run", "interface g0/0", "no cdp enable"), ...on("sw1", "lldp run")],
    [...on("edge", "ip domain-name msp.lab", "username netops secret Net-Ops-1", "crypto key generate rsa modulus 2048", "ip ssh version 2", "line vty 0 15", "login local", "transport input ssh"), ...on("sw1", "ip domain-name msp.lab", "username netops secret Net-Ops-1", "crypto key generate rsa modulus 2048", "ip ssh version 2", "line vty 0 15", "login local", "transport input ssh"), ...on("srv", "ip domain-name msp.lab", "username netops secret Net-Ops-1", "crypto key generate rsa modulus 2048", "ip ssh version 2", "line vty 0 15", "login local", "transport input ssh")],
    [...on("user1", "ping 8.8.8.8"), ...on("user2", "ping 8.8.8.8"), ...on("edge", "copy running-config startup-config"), ...on("sw1", "copy running-config startup-config"), ...on("srv", "copy running-config startup-config")],
  ],
  "mega-services-fix": [
    [...on("srv", "show ip dhcp binding", "show ip route"), ...on("sw1", "show ntp associations", "show snmp community"), ...on("edge", "show logging")],
    [
      "the helper points at .50, and SRV-R has no route back to 10.50.10.0",
      ...on("edge", "interface g0/1.10", "no ip helper-address 10.50.20.50", "ip helper-address 10.50.20.5"),
      ...on("srv", "ip route 0.0.0.0 0.0.0.0 10.50.20.1"),
      ...on("user1", "ipconfig /renew"),
      ...on("user2", "ipconfig /renew"),
    ],
    on("sw1", "no ntp server 10.50.20.11", "ntp server 10.50.20.1"),
    on("edge", "no logging host 10.50.21.10", "logging host 10.50.20.10"),
    ["the community is misspelled", ...on("sw1", "no snmp-server community PP-MONTOR", "snmp-server community PP-MONITOR ro")],
    on("edge", "line vty 0 15", "transport input ssh"),
    [...on("user1", "ping 8.8.8.8"), ...on("user2", "ping 8.8.8.8"), ...on("edge", "copy running-config startup-config"), ...on("sw1", "copy running-config startup-config"), ...on("srv", "copy running-config startup-config")],
  ],

  "mega-cafe-wifi-build": [
    ["answer no to the initial configuration dialog on each device", ...on("r1", "hostname R1", "enable secret PassPath1", "no ip domain-lookup"), ...on("sw1", "hostname SW1", "enable secret PassPath1", "no ip domain-lookup"), ...on("wlc", "hostname WLC", "enable secret PassPath1", "no ip domain-lookup")],
    on("sw1", "vlan 10", "name STAFF", "vlan 20", "name GUEST", "vlan 99", "name WIRELESS", "interface range g0/1 - 2", "switchport mode trunk", "switchport trunk allowed vlan 10,20,99", "interface range fa0/1 - 2", "switchport mode access", "switchport access vlan 99", "spanning-tree portfast"),
    [
      ...on("r1", "interface g0/0", "ip address 203.0.113.2 255.255.255.252", "ip nat outside", "no shutdown", "interface g0/1", "no shutdown"),
      ...on("r1", "interface g0/1.10", "encapsulation dot1q 10", "ip address 10.20.10.1 255.255.255.0", "ip nat inside", "interface g0/1.20", "encapsulation dot1q 20", "ip address 10.20.20.1 255.255.255.0", "ip nat inside", "interface g0/1.99", "encapsulation dot1q 99", "ip address 10.20.99.1 255.255.255.0", "ip nat inside", "exit"),
      ...on("r1", "ip dhcp excluded-address 10.20.10.1 10.20.10.20", "ip dhcp excluded-address 10.20.20.1 10.20.20.20", "ip dhcp excluded-address 10.20.99.1 10.20.99.20"),
      ...on("r1", "ip dhcp pool STAFF", "network 10.20.10.0 255.255.255.0", "default-router 10.20.10.1", "dns-server 8.8.8.8", "ip dhcp pool GUEST", "network 10.20.20.0 255.255.255.0", "default-router 10.20.20.1", "dns-server 8.8.8.8", "ip dhcp pool APS", "network 10.20.99.0 255.255.255.0", "default-router 10.20.99.1", "dns-server 8.8.8.8", "exit"),
      ...on("r1", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "access-list 1 permit 10.20.0.0 0.0.255.255", "ip nat inside source list 1 interface g0/0 overload"),
      ...on("r1", "ping 8.8.8.8"),
    ],
    [
      ...on("wlc", "vlan 10", "name STAFF", "vlan 20", "name GUEST", "vlan 99", "name WIRELESS", "interface tw0/0/0", "switchport mode trunk", "switchport trunk allowed vlan 10,20,99", "interface vlan 99", "ip address 10.20.99.5 255.255.255.0", "no shutdown", "exit"),
      ...on("wlc", "ip route 0.0.0.0 0.0.0.0 10.20.99.1", "wireless management interface vlan 99", "username admin privilege 15 secret Cafe-Admin-1"),
      ...on("wlc", "ping 10.20.99.1"),
    ],
    on("wlc", "show ap summary"),
    on("wlc", "wireless profile policy STAFF-POLICY", "vlan 10", "no shutdown", "wireless profile policy GUEST-POLICY", "vlan 20", "no shutdown"),
    [
      "a new WLAN starts disabled with WPA2 and 802.1X: change its security first, then enable it",
      ...on("wlc", "wlan STAFF 1 STAFF", "no security wpa akm dot1x", "no security wpa wpa2", "security wpa wpa3", "security wpa akm sae", "security pmf mandatory", "security wpa psk set-key ascii 0 Staff-Wifi-2026", "no shutdown"),
      ...on("wlc", "wlan GUEST 2 GUEST", "no security wpa akm dot1x", "security wpa akm psk", "security wpa psk set-key ascii 0 Welcome2026", "no shutdown"),
      ...on("wlc", "show wlan summary"),
    ],
    [
      ...on("wlc", "wireless tag policy CAFE-TAG", "wlan STAFF policy STAFF-POLICY", "wlan GUEST policy GUEST-POLICY", "exit"),
      "use each AP's Ethernet MAC from show ap summary",
      ...on("wlc", "ap {mac:apbar}", "policy-tag CAFE-TAG", "ap {mac:appatio}", "policy-tag CAFE-TAG"),
      ...on("wlc", "show ap tag summary"),
    ],
    [...on("laptop", "netsh wlan show interfaces", "ipconfig"), ...on("phone", "ipconfig"), ...on("wlc", "show wireless client summary")],
    [...on("r1", "ip access-list extended GUEST-IN", "permit udp any any eq 67", "deny ip any 10.20.0.0 0.0.255.255", "permit ip any any", "interface g0/1.20", "ip access-group GUEST-IN in"), ...on("phone", "ping 10.20.10.1")],
    [...on("laptop", "ping 8.8.8.8"), ...on("phone", "ping 8.8.8.8"), ...on("r1", "copy running-config startup-config"), ...on("sw1", "copy running-config startup-config"), ...on("wlc", "copy running-config startup-config")],
  ],
  "mega-cafe-wifi-fix": [
    [...on("wlc", "show ap summary", "show wlan summary", "show ap tag summary", "show wireless client summary"), ...on("laptop", "netsh wlan show interfaces")],
    ["the account has no privilege 15", ...on("wlc", "username admin privilege 15 secret Cafe-Admin-1")],
    ["the WLAN is shut down", ...on("wlc", "wlan STAFF", "no shutdown"), ...on("laptop", "netsh wlan show interfaces")],
    ["the key on the WLAN is 2025, not 2026", ...on("wlc", "wlan STAFF", "shutdown", "security wpa psk set-key ascii 0 Staff-Wifi-2026", "no shutdown"), ...on("laptop", "netsh wlan show interfaces", "ipconfig")],
    [
      "AP-PATIO has no tag (so it uses default-policy-tag: VLAN 1), GUEST-POLICY uses VLAN 21, and SW1's trunk to WLC doesn't carry VLAN 20",
      ...on("wlc", "ap {mac:appatio}", "policy-tag CAFE-TAG", "wireless profile policy GUEST-POLICY", "vlan 20"),
      ...on("sw1", "interface g0/2", "switchport trunk allowed vlan add 20"),
      ...on("phone", "ipconfig /renew"),
    ],
    [...on("laptop", "ping 8.8.8.8"), ...on("phone", "ping 8.8.8.8"), ...on("sw1", "copy running-config startup-config"), ...on("wlc", "copy running-config startup-config")],
  ],

  "mega-hospital-wifi-build": [
    ["answer no to the initial configuration dialog on each device", ...on("edge", "hostname EDGE", "enable secret PassPath1", "no ip domain-lookup"), ...on("core", "hostname CORE", "enable secret PassPath1", "no ip domain-lookup"), ...on("acc1", "hostname ACC1", "enable secret PassPath1", "no ip domain-lookup"), ...on("wlc", "hostname WLC", "enable secret PassPath1", "no ip domain-lookup")],
    [
      ...on("core", "vlan 10", "name CLINICAL", "vlan 20", "name PATIENT", "vlan 50", "name APS", "vlan 60", "name WLC"),
      ...on("acc1", "vlan 10", "name CLINICAL", "vlan 20", "name PATIENT", "vlan 50", "name APS", "vlan 60", "name WLC"),
      ...on("wlc", "vlan 10", "name CLINICAL", "vlan 20", "name PATIENT", "vlan 50", "name APS", "vlan 60", "name WLC"),
      ...on("core", "interface g1/0/1", "switchport mode trunk", "switchport trunk allowed vlan 10,20,50", "interface g1/0/10", "switchport mode trunk", "switchport trunk allowed vlan 10,20,60"),
      ...on("acc1", "interface g0/1", "switchport mode trunk", "switchport trunk allowed vlan 10,20,50", "interface range fa0/1 - 2", "switchport mode access", "switchport access vlan 50", "spanning-tree portfast"),
      ...on("wlc", "interface tw0/0/0", "switchport mode trunk", "switchport trunk allowed vlan 10,20,60"),
    ],
    [
      ...on("core", "ip routing", "interface vlan 10", "ip address 10.30.10.1 255.255.255.0", "no shutdown", "interface vlan 20", "ip address 10.30.20.1 255.255.255.0", "no shutdown", "interface vlan 50", "ip address 10.30.50.1 255.255.255.0", "no shutdown", "interface vlan 60", "ip address 10.30.60.1 255.255.255.0", "no shutdown"),
      ...on("core", "interface g1/0/24", "no switchport", "ip address 10.0.0.2 255.255.255.252", "no shutdown", "exit", "ip route 0.0.0.0 0.0.0.0 10.0.0.1"),
      ...on("edge", "interface g0/0", "ip address 203.0.113.2 255.255.255.252", "ip nat outside", "no shutdown", "interface g0/1", "ip address 10.0.0.1 255.255.255.252", "ip nat inside", "no shutdown", "exit", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "ip route 10.30.0.0 255.255.0.0 10.0.0.2", "access-list 1 permit 10.30.0.0 0.0.255.255", "ip nat inside source list 1 interface g0/0 overload"),
      ...on("core", "ping 10.0.0.1"),
      ...on("edge", "ping 8.8.8.8"),
    ],
    [...on("wlc", "interface vlan 60", "ip address 10.30.60.10 255.255.255.0", "no shutdown", "exit", "ip route 0.0.0.0 0.0.0.0 10.30.60.1", "wireless management interface vlan 60", "username admin privilege 15 secret Ward-Admin-1"), ...on("wlc", "ping 10.30.50.1")],
    [
      ...on("core", "ip dhcp excluded-address 10.30.10.1 10.30.10.20", "ip dhcp excluded-address 10.30.20.1 10.30.20.20", "ip dhcp excluded-address 10.30.50.1 10.30.50.20"),
      ...on("core", "ip dhcp pool CLINICAL", "network 10.30.10.0 255.255.255.0", "default-router 10.30.10.1", "dns-server 8.8.8.8", "ip dhcp pool PATIENT", "network 10.30.20.0 255.255.255.0", "default-router 10.30.20.1", "dns-server 8.8.8.8"),
      "option 43 is type f1, length 04 (one controller), then 10.30.60.10 in hex: 0a.1e.3c.0a",
      ...on("core", "ip dhcp pool APS", "network 10.30.50.0 255.255.255.0", "default-router 10.30.50.1", "dns-server 8.8.8.8", "option 43 hex f104.0a1e.3c0a"),
      ...on("wlc", "show ap summary"),
    ],
    [
      ...on("wlc", "wireless profile policy CLINICAL-POL", "vlan 10", "no shutdown", "wireless profile policy PATIENT-POL", "vlan 20", "no shutdown"),
      ...on("wlc", "wlan CLINICAL 1 CLINICAL", "no security wpa akm dot1x", "security wpa akm psk", "security wpa psk set-key ascii 0 Clinical-2026", "no shutdown"),
      ...on("wlc", "wlan PATIENT 2 PATIENT-WIFI", "no security wpa akm dot1x", "no security wpa wpa2", "no security wpa", "no shutdown"),
      ...on("wlc", "show wlan summary"),
    ],
    [...on("wlc", "wireless tag policy WARD-TAG", "wlan CLINICAL policy CLINICAL-POL", "wlan PATIENT policy PATIENT-POL", "ap {mac:ap1}", "policy-tag WARD-TAG", "ap {mac:ap2}", "policy-tag WARD-TAG"), ...on("wlc", "show ap tag summary")],
    [...on("tablet", "netsh wlan show interfaces", "ipconfig"), ...on("phone", "ipconfig"), ...on("wlc", "show wireless client summary")],
    [...on("core", "ip access-list extended PATIENT-IN", "permit udp any any eq 67", "deny ip any 10.30.0.0 0.0.255.255", "permit ip any any", "interface vlan 20", "ip access-group PATIENT-IN in"), ...on("phone", "ping 10.30.10.1")],
    [...on("tablet", "ping 8.8.8.8"), ...on("phone", "ping 8.8.8.8"), ...on("edge", "copy running-config startup-config"), ...on("core", "copy running-config startup-config"), ...on("acc1", "copy running-config startup-config"), ...on("wlc", "copy running-config startup-config")],
  ],
  "mega-hospital-wifi-fix": [
    [...on("wlc", "show ap summary", "show wlan summary"), ...on("core", "show running-config | section dhcp", "show interfaces trunk"), ...on("ap1", "show capwap client rcb")],
    ["option 43 says 10.30.60.11 (…3c0b)", ...on("core", "ip dhcp pool APS", "option 43 hex f104.0a1e.3c0a"), ...on("wlc", "show ap summary")],
    ["CLINICAL-POL is shut down, so every map using it is ignored", ...on("wlc", "wireless profile policy CLINICAL-POL", "no shutdown"), ...on("tablet", "netsh wlan show interfaces")],
    [...on("wlc", "wlan PATIENT", "shutdown", "no security wpa akm psk", "no security wpa wpa2", "no security wpa", "no shutdown"), ...on("phone", "netsh wlan show interfaces")],
    ["CORE's trunk to the controller doesn't carry VLAN 20", ...on("core", "interface g1/0/10", "switchport trunk allowed vlan add 20"), ...on("phone", "ipconfig /renew")],
    [...on("core", "interface vlan 10", "no ip access-group PATIENT-IN in", "interface vlan 20", "ip access-group PATIENT-IN in"), ...on("phone", "ping 10.30.10.1")],
    [...on("tablet", "ping 8.8.8.8"), ...on("phone", "ping 8.8.8.8"), ...on("core", "copy running-config startup-config"), ...on("wlc", "copy running-config startup-config")],
  ],

  "mega-retail-build": [
    ["answer no to the initial configuration dialog on each device", ...on("hq", "hostname HQ", "enable secret PassPath1", "no ip domain-lookup"), ...on("store1", "hostname STORE1", "enable secret PassPath1", "no ip domain-lookup"), ...on("store2", "hostname STORE2", "enable secret PassPath1", "no ip domain-lookup"), ...on("hqsw", "hostname HQ-SW", "enable secret PassPath1", "no ip domain-lookup")],
    [
      ...on("hqsw", "vlan 10", "name OFFICE", "vlan 20", "name SERVERS", "interface g0/1", "switchport mode trunk", "interface range fa0/1 - 2", "switchport mode access", "switchport access vlan 10", "spanning-tree portfast", "interface fa0/3", "switchport mode access", "switchport access vlan 20", "spanning-tree portfast"),
      ...on("hq", "interface g0/1", "no shutdown", "interface g0/1.10", "encapsulation dot1q 10", "ip address 172.20.10.1 255.255.255.0", "interface g0/1.20", "encapsulation dot1q 20", "ip address 172.20.20.1 255.255.255.0", "exit"),
      ...on("hq", "ip dhcp excluded-address 172.20.10.1 172.20.10.99", "ip dhcp pool OFFICE", "network 172.20.10.0 255.255.255.0", "default-router 172.20.10.1", "dns-server 8.8.8.8"),
      ...on("office", "ipconfig /renew"),
      ...on("admin", "ping 172.20.20.10"),
    ],
    [
      ...on("hq", "interface g0/0", "ip address 203.0.113.2 255.255.255.252", "no shutdown", "interface g0/2", "ip address 10.1.1.1 255.255.255.252", "no shutdown"),
      ...on("store1", "interface g0/0", "ip address 10.1.1.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 172.21.1.1 255.255.255.0", "no shutdown", "interface g0/2", "ip address 10.1.2.1 255.255.255.252", "no shutdown"),
      ...on("store2", "interface g0/0", "ip address 10.1.2.2 255.255.255.252", "no shutdown", "interface g0/1", "ip address 172.21.2.1 255.255.255.0", "no shutdown"),
      ...on("hq", "ping 10.1.1.2"),
      ...on("store1", "ping 10.1.2.2"),
    ],
    [
      ...on("store2", "ip route 0.0.0.0 0.0.0.0 10.1.2.1"),
      ...on("store1", "ip route 0.0.0.0 0.0.0.0 10.1.1.1", "ip route 172.21.2.0 255.255.255.0 10.1.2.2"),
      "one /16 covers 172.21.1.0/24 and 172.21.2.0/24 (and any store added later)",
      ...on("hq", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "ip route 172.21.0.0 255.255.0.0 10.1.1.2"),
      ...on("pos2", "ping 172.20.20.10"),
    ],
    [...on("hq", "access-list 1 permit 172.20.10.0 0.0.0.255", "ip nat inside source list 1 interface g0/0 overload", "interface g0/0", "ip nat outside", "interface g0/1.10", "ip nat inside"), ...on("office", "ping 8.8.8.8")],
    [
      ...on("hq", "ip access-list standard PAY-SRV-ACCESS", "permit 172.21.0.0 0.0.255.255", "permit host 172.20.10.50", "interface g0/1.20", "ip access-group PAY-SRV-ACCESS out"),
      ...on("office", "ping 172.20.20.10"),
    ],
    [
      ...on("store1", "ip access-list extended POS-ONLY", "permit ip 172.21.1.0 0.0.0.255 host 172.20.20.10", "deny ip any any", "interface g0/1", "ip access-group POS-ONLY in"),
      ...on("store2", "ip access-list extended POS-ONLY", "permit ip 172.21.2.0 0.0.0.255 host 172.20.20.10", "deny ip any any", "interface g0/1", "ip access-group POS-ONLY in"),
      ...on("pos1", "ping 172.20.10.50"),
    ],
    [...on("pos1", "ping 172.20.20.10"), ...on("pos2", "ping 172.20.20.10"), ...on("admin", "ping 172.20.20.10"), ...on("office", "ping 8.8.8.8"), ...on("hq", "copy running-config startup-config"), ...on("store1", "copy running-config startup-config"), ...on("store2", "copy running-config startup-config"), ...on("hqsw", "copy running-config startup-config")],
  ],
  "mega-retail-fix": [
    [...on("hq", "show ip route static", "show access-lists", "show ip interface g0/1.20"), ...on("store2", "show ip route static"), ...on("hqsw", "show vlan brief")],
    ["a /24 mask only covers 172.21.0.x", ...on("hq", "no ip route 172.21.0.0 255.255.255.0 10.1.1.2", "ip route 172.21.0.0 255.255.0.0 10.1.1.2")],
    ["10.1.2.5 isn't on the link", ...on("store2", "no ip route 0.0.0.0 0.0.0.0 10.1.2.5", "ip route 0.0.0.0 0.0.0.0 10.1.2.1"), ...on("store2", "show ip route static")],
    ["the permit names .100", ...on("store1", "ip access-list extended POS-ONLY", "no 10", "10 permit ip 172.21.1.0 0.0.0.255 host 172.20.20.10"), ...on("pos1", "ping 172.20.20.10")],
    ["inbound it filters the server's replies (source 172.20.20.10)", ...on("hq", "interface g0/1.20", "no ip access-group PAY-SRV-ACCESS in", "ip access-group PAY-SRV-ACCESS out"), ...on("pos2", "ping 172.20.20.10")],
    [...on("hqsw", "interface fa0/2", "switchport access vlan 10"), ...on("admin", "ping 172.20.20.10")],
    [...on("pos1", "ping 172.20.20.10"), ...on("pos2", "ping 172.20.20.10"), ...on("admin", "ping 172.20.20.10"), ...on("office", "ping 8.8.8.8"), ...on("hq", "copy running-config startup-config"), ...on("store1", "copy running-config startup-config"), ...on("store2", "copy running-config startup-config"), ...on("hqsw", "copy running-config startup-config")],
  ],

  "mega-ospf-dr-build": [
    ["answer no to the initial configuration dialog on each device", ...on("r1", "hostname R1", "enable secret PassPath1", "no ip domain-lookup"), ...on("r2", "hostname R2", "enable secret PassPath1", "no ip domain-lookup"), ...on("r3", "hostname R3", "enable secret PassPath1", "no ip domain-lookup"), ...on("sw", "hostname SW", "enable secret PassPath1", "no ip domain-lookup")],
    [
      ...on("r1", "interface g0/0", "ip address 10.0.0.1 255.255.255.0", "no shutdown", "interface g0/1", "ip address 10.1.0.1 255.255.255.0", "no shutdown", "interface g0/2", "ip address 10.13.0.1 255.255.255.252", "no shutdown"),
      ...on("r2", "interface g0/0", "ip address 10.0.0.2 255.255.255.0", "no shutdown", "interface g0/1", "ip address 10.2.0.1 255.255.255.0", "no shutdown"),
      ...on("r3", "interface g0/0", "ip address 10.0.0.3 255.255.255.0", "no shutdown", "interface g0/1", "ip address 10.3.0.1 255.255.255.0", "no shutdown", "interface g0/2", "ip address 10.13.0.2 255.255.255.252", "no shutdown"),
      ...on("r1", "ping 10.0.0.3", "ping 10.13.0.2"),
      ...on("pc2", "ping 10.2.0.1"),
    ],
    [
      ...on("r1", "router ospf 1", "router-id 1.1.1.1", "network 10.0.0.0 0.0.0.255 area 0", "network 10.1.0.0 0.0.0.255 area 0", "network 10.13.0.0 0.0.0.3 area 0", "passive-interface g0/1"),
      ...on("r2", "router ospf 1", "router-id 2.2.2.2", "network 10.0.0.0 0.0.0.255 area 0", "network 10.2.0.0 0.0.0.255 area 0", "passive-interface g0/1"),
      ...on("r3", "router ospf 1", "router-id 3.3.3.3", "network 10.0.0.0 0.0.0.255 area 0", "network 10.3.0.0 0.0.0.255 area 0", "network 10.13.0.0 0.0.0.3 area 0", "passive-interface g0/1"),
      ...on("r1", "show ip route ospf"),
    ],
    [
      ...on("r2", "interface g0/0", "ip ospf priority 200"),
      ...on("r1", "interface g0/0", "ip ospf priority 100"),
      ...on("r3", "interface g0/0", "ip ospf priority 0"),
      "the election doesn't pre-empt: restart OSPF on every router, the new DR candidates first",
      ...on("r2", "clear ip ospf process", "yes"),
      ...on("r1", "clear ip ospf process", "yes"),
      ...on("r3", "clear ip ospf process", "yes"),
      ...on("r2", "show ip ospf neighbor"),
    ],
    [...on("r1", "interface g0/2", "ip ospf cost 50"), ...on("r3", "interface g0/2", "ip ospf cost 50"), ...on("pc3", "tracert 10.1.0.10")],
    [...on("r3", "interface g0/0", "shutdown"), ...on("r3", "show ip route ospf"), ...on("pc3", "ping 10.1.0.10"), ...on("r3", "interface g0/0", "no shutdown")],
    [...on("pc3", "ping 10.1.0.10", "ping 10.2.0.10"), ...on("r1", "copy running-config startup-config"), ...on("r2", "copy running-config startup-config"), ...on("r3", "copy running-config startup-config")],
  ],
  "mega-ospf-dr-fix": [
    [...on("r1", "show ip ospf neighbor"), ...on("r2", "show ip ospf neighbor", "show ip ospf interface brief"), ...on("r3", "show ip ospf neighbor")],
    ["R3 says hello every 15 s, the others every 10 s", ...on("r3", "interface g0/0", "no ip ospf hello-interval"), ...on("r2", "show ip ospf neighbor")],
    ["priority 0 can never be DR", ...on("r2", "interface g0/0", "ip ospf priority 200"), ...on("r2", "clear ip ospf process", "yes"), ...on("r1", "clear ip ospf process", "yes"), ...on("r3", "clear ip ospf process", "yes"), ...on("r2", "show ip ospf neighbor")],
    [...on("r1", "interface g0/2", "ip ospf cost 50"), ...on("pc1", "tracert 10.3.0.10")],
    [...on("r2", "router ospf 1", "network 10.2.0.0 0.0.0.255 area 0"), ...on("pc1", "ping 10.2.0.10")],
    [...on("pc1", "ping 10.2.0.10", "ping 10.3.0.10"), ...on("r1", "copy running-config startup-config"), ...on("r2", "copy running-config startup-config"), ...on("r3", "copy running-config startup-config")],
  ],
};

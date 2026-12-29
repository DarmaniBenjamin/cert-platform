/**
 * The review for each exam lab task, shown after the exam is submitted: what the task needed
 * and why, a model answer, and which show commands prove it. The model answers are replayed
 * in a fresh copy of the lab to print the real prompts (scripts/check-exam-reviews.ts runs
 * every model answer and fails if a task doesn't pass), and the show commands are run on
 * the student's own network so they can see what was wrong.
 */

/** Commands typed on one device, in order. A line starting with "!" is a note, not a command. */
export type ReviewBlock = { on: string; lines: string[] };

export type TaskReview = {
  /** What the task needed, why, and the usual mistakes. */
  explain: string;
  /** A model answer that completes the task. */
  answer: ReviewBlock[];
  /** Show commands run on the student's network at submission: [device id, command]. */
  verify: [string, string][];
};

/** Commands in global configuration mode on a router or switch. */
const conf = (on: string, ...lines: string[]): ReviewBlock => ({ on, lines: ["enable", "configure terminal", ...lines, "end"] });
/** Commands at a PC's prompt. */
const pc = (on: string, ...lines: string[]): ReviewBlock => ({ on, lines });

export const EXAM_LAB_REVIEWS: Record<string, TaskReview[]> = {
  "exam-access-layer": [
    {
      explain:
        "Both switches need VLAN 10 named SALES and VLAN 20 named HR. VLANs are local to each switch (there is no VTP here), so creating them on SW1 does not create them on SW2. The names must match exactly, and they are checked in capitals.",
      answer: [conf("sw1", "vlan 10", "name SALES", "vlan 20", "name HR"), conf("sw2", "vlan 10", "name SALES", "vlan 20", "name HR")],
      verify: [["sw1", "show vlan brief"], ["sw2", "show vlan brief"]],
    },
    {
      explain:
        "A static access port needs two commands: switchport mode access (so the port never negotiates a trunk with DTP) and switchport access vlan. Setting only the VLAN leaves the port in its default dynamic mode, so it does not count as a static access port.",
      answer: [
        conf("sw1", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10", "interface fastethernet0/2", "switchport mode access", "switchport access vlan 20"),
        conf("sw2", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10", "interface fastethernet0/2", "switchport mode access", "switchport access vlan 20"),
      ],
      verify: [["sw1", "show interfaces status"], ["sw2", "show interfaces status"]],
    },
    {
      explain:
        "Each end of Gi0/1 needs switchport mode trunk, the native VLAN changed to 99 and the allowed list set to exactly 10,20,99. The native VLAN must match on both ends, otherwise CDP reports a native VLAN mismatch and untagged traffic leaks between VLANs. 'switchport trunk allowed vlan add' adds to the default list of all VLANs, so set the list with 'allowed vlan 10,20,99'. VLAN 99 does not have to exist for the trunk to pass this task, but creating it is good practice.",
      answer: [
        conf("sw1", "interface gigabitethernet0/1", "switchport mode trunk", "switchport trunk native vlan 99", "switchport trunk allowed vlan 10,20,99"),
        conf("sw2", "interface gigabitethernet0/1", "switchport mode trunk", "switchport trunk native vlan 99", "switchport trunk allowed vlan 10,20,99"),
      ],
      verify: [["sw1", "show interfaces trunk"], ["sw2", "show interfaces trunk"]],
    },
    {
      explain:
        "Port security only works on a static access port, so switchport mode access comes first, then switchport port-security to turn it on. The maximum, sticky learning and violation mode are separate commands. Shutdown is the default violation mode, so typing it is optional but makes the intent clear.",
      answer: [
        conf(
          "sw1",
          "interface fastethernet0/1",
          "switchport mode access",
          "switchport port-security",
          "switchport port-security maximum 2",
          "switchport port-security mac-address sticky",
          "switchport port-security violation shutdown"
        ),
      ],
      verify: [["sw1", "show port-security interface fastethernet0/1"]],
    },
    {
      explain:
        "The PCs only reach each other once the access ports are in the right VLANs and the trunk carries VLANs 10 and 20 between the switches. At the start every port is in VLAN 1, so the pings already work, but that doesn't count: the task needs them to work through VLANs 10 and 20 and the trunk. If this failed, check tasks 2 and 3 first: a VLAN missing from the allowed list, or a port left in VLAN 1, breaks the path.",
      answer: [pc("pc1", "ping 192.168.10.12"), pc("pc2", "ping 192.168.20.12")],
      verify: [["pc1", "ping 192.168.10.12"], ["pc2", "ping 192.168.20.12"]],
    },
  ],

  "exam-etherchannel-stp": [
    {
      explain:
        "spanning-tree mode rapid-pvst is a global command and must be entered on both switches. A switch running Rapid PVST+ still works with one running PVST+, but it falls back to the slower timers on that link, and the task asks for both.",
      answer: [conf("sw1", "spanning-tree mode rapid-pvst"), conf("sw2", "spanning-tree mode rapid-pvst")],
      verify: [["sw1", "show spanning-tree vlan 10"], ["sw2", "show spanning-tree vlan 10"]],
    },
    {
      explain:
        "LACP is chosen with channel-group 1 mode active (or passive). At least one side must be active: passive on both ends never forms the bundle. Mode 'on' is static EtherChannel with no LACP, and desirable/auto are PAgP, so neither counts here. Both ports on each switch must be in the group.",
      answer: [
        conf("sw1", "interface range fastethernet0/23 - 24", "channel-group 1 mode active"),
        conf("sw2", "interface range fastethernet0/23 - 24", "channel-group 1 mode active"),
      ],
      verify: [["sw1", "show etherchannel summary"], ["sw2", "show etherchannel summary"]],
    },
    {
      explain:
        "Once the bundle exists, configure the trunk on interface port-channel 1. Settings on the port-channel are copied to its member ports. Configuring the trunk on only the physical ports, or on only one switch, leaves a mismatch.",
      answer: [conf("sw1", "interface port-channel 1", "switchport mode trunk"), conf("sw2", "interface port-channel 1", "switchport mode trunk")],
      verify: [["sw1", "show interfaces trunk"], ["sw2", "show interfaces trunk"]],
    },
    {
      explain:
        "The lowest bridge ID wins the root election. SW2 was set up with priority 4096 for VLAN 10, so SW1 needs a lower value: priority 0, or 'spanning-tree vlan 10 root primary', which picks a value below the current root. Priorities go in steps of 4096. Setting it for VLAN 1 or globally does not affect VLAN 10.",
      answer: [conf("sw1", "spanning-tree vlan 10 priority 0")],
      verify: [["sw1", "show spanning-tree vlan 10"], ["sw2", "show spanning-tree vlan 10"]],
    },
    {
      explain:
        "Fa0/1 on SW2 goes to a PC, so it is an edge port: PortFast lets it forward straight away, and BPDU Guard err-disables it if a switch is ever plugged in. Both are interface commands: spanning-tree portfast and spanning-tree bpduguard enable. IOS's reminder that PortFast 'will only have effect when the interface is in a non-trunking mode' is normal and is not an error.",
      answer: [conf("sw2", "interface fastethernet0/1", "spanning-tree portfast", "spanning-tree bpduguard enable")],
      verify: [["sw2", "show running-config interface fastethernet0/1"]],
    },
    {
      explain:
        "PC1 and PC2 are both in VLAN 10, so they only need a working Layer 2 path: the bundle up and trunking VLAN 10. If this failed, the usual cause is the port-channel not forming (check for (SU) and (P) in show etherchannel summary) or not trunking.",
      answer: [pc("pc1", "ping 192.168.10.12")],
      verify: [["pc1", "ping 192.168.10.12"]],
    },
  ],

  "exam-ospf": [
    {
      explain:
        "Start OSPF with router ospf 1 and set the ID with router-id inside it. The process number is local to each router and does not have to match between neighbours; the router ID must be unique. If the process already ran with another ID, the new one only takes effect after clear ip ospf process.",
      answer: [conf("r1", "router ospf 1", "router-id 1.1.1.1"), conf("r2", "router ospf 1", "router-id 2.2.2.2"), conf("r3", "router ospf 1", "router-id 3.3.3.3")],
      verify: [["r1", "show ip protocols"], ["r2", "show ip protocols"], ["r3", "show ip protocols"]],
    },
    {
      explain:
        "network statements use wildcard masks (the inverse of the subnet mask): 0.0.0.3 for a /30 and 0.0.0.255 for a /24. Every statement must say area 0. R2 needs both of its links advertised to form two adjacencies. The ISP link on R3 (203.0.113.0/30) must stay out of OSPF. A neighbour stuck in INIT or EXSTART usually means a missing network statement on one side or mismatched hello settings.",
      answer: [
        conf("r1", "router ospf 1", "network 192.168.1.0 0.0.0.255 area 0", "network 10.0.12.0 0.0.0.3 area 0"),
        conf("r2", "router ospf 1", "network 10.0.12.0 0.0.0.3 area 0", "network 10.0.23.0 0.0.0.3 area 0"),
        conf("r3", "router ospf 1", "network 10.0.23.0 0.0.0.3 area 0"),
      ],
      verify: [["r2", "show ip ospf neighbor"], ["r1", "show ip ospf interface brief"]],
    },
    {
      explain:
        "passive-interface stops hellos on an interface (nobody on a LAN of PCs should become a neighbour) but still advertises its network. It goes under router ospf 1, not under the interface. The network statement for 192.168.1.0 must stay, or the LAN stops being advertised.",
      answer: [conf("r1", "router ospf 1", "passive-interface gigabitethernet0/0")],
      verify: [["r1", "show ip protocols"]],
    },
    {
      explain:
        "ip ospf network point-to-point is an interface command, needed on R1 Gi0/1 and R2 Gi0/0. It skips the DR/BDR election on a link that only ever has two routers. Set on one end only, the network types don't match, and the routers won't exchange routes properly.",
      answer: [
        conf("r1", "interface gigabitethernet0/1", "ip ospf network point-to-point"),
        conf("r2", "interface gigabitethernet0/0", "ip ospf network point-to-point"),
      ],
      verify: [["r1", "show ip ospf interface gigabitethernet0/1"], ["r2", "show ip ospf interface gigabitethernet0/0"]],
    },
    {
      explain:
        "R3 needs a static default route (ip route 0.0.0.0 0.0.0.0 203.0.113.1), and then default-information originate under router ospf 1 to advertise it. Without its own default route, R3 has nothing to originate (unless 'always' is added). R1 then sees it as O*E2 in show ip route.",
      answer: [conf("r3", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "router ospf 1", "default-information originate")],
      verify: [["r1", "show ip route"]],
    },
    {
      explain:
        "PC1's traffic follows R1's default route (from OSPF) to R3, then R3's static default route to the ISP. The ISP already routes 192.168.0.0/16 back to R3, so no NAT is needed. If this failed, check that R1 has the O*E2 route and that every adjacency is FULL.",
      answer: [pc("pc1", "ping 8.8.8.8")],
      verify: [["pc1", "tracert 8.8.8.8"]],
    },
  ],

  "exam-static-routing": [
    {
      explain:
        "A static route names the destination network, its mask, and the next hop: ip route 192.168.2.0 255.255.255.0 10.1.1.2. The next hop must be R2's address on the link (not R1's own), and the mask must be the network's mask (255.255.255.0 for a /24).",
      answer: [conf("r1", "ip route 192.168.2.0 255.255.255.0 10.1.1.2")],
      verify: [["r1", "show ip route static"]],
    },
    {
      explain:
        "A floating static route is the same route with a higher administrative distance, added at the end of the command. A static route's default AD is 1, so the backup with AD 5 stays out of the routing table while the primary works, and appears only if the primary fails. That's why show ip route only lists it after the primary is gone; show running-config shows it is configured.",
      answer: [conf("r1", "ip route 192.168.2.0 255.255.255.0 10.2.2.2 5")],
      verify: [["r1", "show running-config | include ip route"]],
    },
    {
      explain:
        "A default route matches every destination: network 0.0.0.0 with mask 0.0.0.0. On R2 it points to R1's primary address 10.1.1.1, so return traffic to PC1's LAN goes back over the primary link.",
      answer: [conf("r2", "ip route 0.0.0.0 0.0.0.0 10.1.1.1")],
      verify: [["r2", "show ip route static"]],
    },
    {
      explain:
        "Routers don't forward IPv6 until ipv6 unicast-routing is turned on globally. The IPv6 static route uses prefix notation: ipv6 route 2001:db8:2::/64 2001:db8:12::2. Forgetting ipv6 unicast-routing is the most common reason an IPv6 route doesn't count.",
      answer: [conf("r1", "ipv6 unicast-routing", "ipv6 route 2001:db8:2::/64 2001:db8:12::2")],
      verify: [["r1", "show ipv6 route static"]],
    },
    {
      explain:
        "Traffic needs a route in both directions: R1 to 192.168.2.0/24 (task 1) and R2 back to 192.168.1.0/24 (task 3's default route). With only one of them, the ping leaves PC1 but the replies have no way back.",
      answer: [pc("pc1", "ping 192.168.2.10")],
      verify: [["pc1", "tracert 192.168.2.10"]],
    },
  ],

  "exam-ip-services": [
    {
      explain:
        "Exclusions are global commands entered before (or outside) the pool: ip dhcp excluded-address 192.168.10.1 192.168.10.10. The pool needs a network statement with the mask, default-router (the gateway the PCs get) and dns-server. A pool without default-router gives the PCs addresses but no way off their subnet.",
      answer: [
        conf(
          "r1",
          "ip dhcp excluded-address 192.168.10.1 192.168.10.10",
          "ip dhcp pool LAN",
          "network 192.168.10.0 255.255.255.0",
          "default-router 192.168.10.1",
          "dns-server 8.8.8.8"
        ),
      ],
      verify: [["r1", "show running-config | section dhcp"]],
    },
    {
      explain:
        "The PCs only ask for an address when told to: run ipconfig /renew on each one after the pool exists. If a PC has an address starting 169.254, it got no reply: check the pool's network statement and that R1 Gi0/0 is up.",
      answer: [pc("pc1", "ipconfig /renew"), pc("pc2", "ipconfig /renew")],
      verify: [["r1", "show ip dhcp binding"]],
    },
    {
      explain:
        "PAT needs three parts: an ACL matching the inside addresses (access-list 1 permit 192.168.10.0 0.0.0.255, with a wildcard mask), the translation rule (ip nat inside source list 1 interface gigabitethernet0/1 overload), and the inside/outside roles on the interfaces. Forgetting 'overload' only allows one PC at a time; swapping inside and outside translates nothing.",
      answer: [
        conf(
          "r1",
          "access-list 1 permit 192.168.10.0 0.0.0.255",
          "ip nat inside source list 1 interface gigabitethernet0/1 overload",
          "interface gigabitethernet0/0",
          "ip nat inside",
          "interface gigabitethernet0/1",
          "ip nat outside"
        ),
      ],
      verify: [["r1", "show ip nat statistics"]],
    },
    {
      explain:
        "ntp server 203.0.113.1 makes R1 a client. Synchronisation takes a moment on real routers; show ntp status says 'Clock is synchronized' once it has. The server must be reachable, which it is through R1's default route.",
      answer: [conf("r1", "ntp server 203.0.113.1")],
      verify: [["r1", "show ntp status"]],
    },
    {
      explain:
        "logging host 192.168.10.50 (or just 'logging 192.168.10.50') sends log messages to the syslog server. The level sent is set separately with logging trap; the default (informational) is fine for this task.",
      answer: [conf("r1", "logging host 192.168.10.50")],
      verify: [["r1", "show logging"]],
    },
    {
      explain:
        "The ISP only routes public addresses, so the PCs reach 8.8.8.8 only through PAT: they need DHCP addresses (tasks 1 and 2) and the NAT rule with inside/outside set (task 3). If the ping fails, show ip nat translations shows whether anything was translated.",
      answer: [pc("pc1", "ping 8.8.8.8"), pc("pc2", "ping 8.8.8.8")],
      verify: [["pc1", "ping 8.8.8.8"], ["pc2", "ping 8.8.8.8"]],
    },
  ],

  "exam-device-security": [
    {
      explain:
        "enable secret stores the privileged-mode password as a one-way hash, and username admin secret does the same for the local user. Using 'password' instead of 'secret' stores it in clear text (or weakly encrypted type 7) and does not count.",
      answer: [conf("r1", "enable secret Cisco123!", "username admin secret Admin123!")],
      verify: [["r1", "show running-config | include secret"]],
    },
    {
      explain:
        "SSH needs a hostname (already set) and a domain name before the RSA keys can be generated. Any modulus of 1024 bits or more is accepted (2048 in the answer below is just a common choice), and keys that size allow SSH version 2. On the VTY lines, login local uses the local usernames, and transport input ssh blocks Telnet. Missing login local is a common mistake: the lines then ask for a line password that isn't set.",
      answer: [
        conf(
          "r1",
          "ip domain-name passpath.lab",
          "crypto key generate rsa modulus 2048",
          "ip ssh version 2",
          "line vty 0 4",
          "login local",
          "transport input ssh"
        ),
      ],
      verify: [["r1", "show ip ssh"], ["r1", "show running-config | section line vty"]],
    },
    {
      explain:
        "A named extended ACL lists protocol, source and destination: deny ip host 192.168.1.12 192.168.2.0 0.0.0.255, then permit ip any any. Every ACL ends with an invisible 'deny any', so without the permit line it blocks everyone. Extended ACLs go close to the source, so it's applied inbound on Gi0/0 with ip access-group BLOCK-PC2 in.",
      answer: [
        conf(
          "r1",
          "ip access-list extended BLOCK-PC2",
          "deny ip host 192.168.1.12 192.168.2.0 0.0.0.255",
          "permit ip any any",
          "interface gigabitethernet0/0",
          "ip access-group BLOCK-PC2 in"
        ),
      ],
      verify: [["r1", "show access-lists"], ["r1", "show ip interface gigabitethernet0/0"]],
    },
    {
      explain:
        "Both ports need switchport mode access first (port security is refused on a port in dynamic mode), then switchport port-security to enable it, plus maximum 1, sticky and violation restrict. Restrict drops frames from extra addresses and logs them, without shutting the port down. interface range lets you do both ports at once.",
      answer: [
        conf(
          "s1",
          "interface range fastethernet0/1 - 2",
          "switchport mode access",
          "switchport port-security",
          "switchport port-security maximum 1",
          "switchport port-security mac-address sticky",
          "switchport port-security violation restrict"
        ),
      ],
      verify: [["s1", "show port-security"]],
    },
    {
      explain:
        "DHCP snooping needs both the global ip dhcp snooping and ip dhcp snooping vlan 1: either alone does nothing. Every port is untrusted by default, so only the uplink towards the real DHCP server (Gi0/1 to R1) gets ip dhcp snooping trust. Trusting the PC ports would defeat the point.",
      answer: [conf("s1", "ip dhcp snooping", "ip dhcp snooping vlan 1", "interface gigabitethernet0/1", "ip dhcp snooping trust")],
      verify: [["s1", "show ip dhcp snooping"]],
    },
  ],

  "exam-addressing": [
    {
      explain:
        "100 hosts need 7 host bits (2^7 − 2 = 126), so LAN A is a /25: 172.16.10.0/25, mask 255.255.255.128. The first usable address is 172.16.10.1. Interfaces on a router are shut down by default, so no shutdown is needed too.",
      answer: [conf("r1", "interface gigabitethernet0/0", "ip address 172.16.10.1 255.255.255.128", "no shutdown")],
      verify: [["r1", "show ip interface brief"]],
    },
    {
      explain:
        "50 hosts need 6 host bits (2^6 − 2 = 62), so LAN B is a /26. It starts right after LAN A at 172.16.10.128, mask 255.255.255.192, so R1 takes 172.16.10.129. A common mistake is starting LAN B at .64, which overlaps LAN A.",
      answer: [conf("r1", "interface gigabitethernet0/1", "ip address 172.16.10.129 255.255.255.192", "no shutdown")],
      verify: [["r1", "show ip interface brief"]],
    },
    {
      explain:
        "The last /30 of 172.16.10.0/24 is 172.16.10.252/30 (.252 network, .253 and .254 usable, .255 broadcast). R1 takes the first usable, 172.16.10.253, mask 255.255.255.252, and R2 already has .254.",
      answer: [conf("r1", "interface gigabitethernet0/2", "ip address 172.16.10.253 255.255.255.252", "no shutdown")],
      verify: [["r1", "ping 172.16.10.254"]],
    },
    {
      explain:
        "ipv6 unicast-routing turns on IPv6 forwarding and router advertisements (which SLAAC needs). Gi0/0 gets a fixed address: ipv6 address 2001:db8:a::1/64. For Gi0/1, 'ipv6 address 2001:db8:b::/64 eui-64' builds the host part from the interface's MAC address (the MAC split with FFFE inserted and the 7th bit flipped).",
      answer: [
        conf(
          "r1",
          "ipv6 unicast-routing",
          "interface gigabitethernet0/0",
          "ipv6 address 2001:db8:a::1/64",
          "interface gigabitethernet0/1",
          "ipv6 address 2001:db8:b::/64 eui-64"
        ),
      ],
      verify: [["r1", "show ipv6 interface brief"]],
    },
    {
      explain:
        "Over IPv4, PC-A reaches PC-B once both LAN interfaces are addressed correctly, because R1 routes between its directly connected networks. Over IPv6, the PCs make their own addresses with SLAAC from R1's router advertisements, which only happen with ipv6 unicast-routing on. Check a PC's address with ipconfig.",
      answer: [pc("pca", "ping 172.16.10.140"), pc("pcb", "ipconfig")],
      verify: [["pca", "ping 172.16.10.140"], ["pcb", "ipconfig"]],
    },
  ],

  "exam-hard-campus": [
    {
      explain:
        "All three switches need VLANs 10, 20 and 99 with those names, because a trunk only carries VLANs that exist on the switch. The access ports need switchport mode access as well as the VLAN. Forgetting VLAN 20 on ASW1 or VLAN 10 on ASW2 is easy, since no PC there uses it, but the task asks for all three VLANs everywhere.",
      answer: [
        conf("dsw1", "vlan 10", "name USERS", "vlan 20", "name VOICE", "vlan 99", "name NATIVE"),
        conf("asw1", "vlan 10", "name USERS", "vlan 20", "name VOICE", "vlan 99", "name NATIVE", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 10"),
        conf("asw2", "vlan 10", "name USERS", "vlan 20", "name VOICE", "vlan 99", "name NATIVE", "interface fastethernet0/1", "switchport mode access", "switchport access vlan 20"),
      ],
      verify: [["dsw1", "show vlan brief"], ["asw1", "show vlan brief"], ["asw2", "show vlan brief"]],
    },
    {
      explain:
        "LACP is mode active or passive; at least one end must be active. On DSW1 the ports are Gi1/0/1–2, on ASW1 Gi0/1–2. Use interface range so both ports get the same channel-group command; a member with different settings is suspended (s) instead of bundled (P).",
      answer: [
        conf("dsw1", "interface range gigabitethernet1/0/1 - 2", "channel-group 1 mode active"),
        conf("asw1", "interface range gigabitethernet0/1 - 2", "channel-group 1 mode active"),
      ],
      verify: [["dsw1", "show etherchannel summary"], ["asw1", "show etherchannel summary"]],
    },
    {
      explain:
        "On the 3650 core, a trunk port may need switchport trunk encapsulation dot1q before switchport mode trunk (some models also support ISL). Then set native VLAN 99 and the allowed list on Port-channel 1 at both ends and on the DSW1 Gi1/0/3 – ASW2 Gi0/1 link. The native VLAN and allowed list must match on both ends of each trunk.",
      answer: [
        conf(
          "dsw1",
          "interface port-channel 1",
          "switchport trunk encapsulation dot1q",
          "switchport mode trunk",
          "switchport trunk native vlan 99",
          "switchport trunk allowed vlan 10,20,99",
          "interface gigabitethernet1/0/3",
          "switchport trunk encapsulation dot1q",
          "switchport mode trunk",
          "switchport trunk native vlan 99",
          "switchport trunk allowed vlan 10,20,99"
        ),
        conf("asw1", "interface port-channel 1", "switchport mode trunk", "switchport trunk native vlan 99", "switchport trunk allowed vlan 10,20,99"),
        conf("asw2", "interface gigabitethernet0/1", "switchport mode trunk", "switchport trunk native vlan 99", "switchport trunk allowed vlan 10,20,99"),
      ],
      verify: [["dsw1", "show interfaces trunk"], ["asw2", "show interfaces trunk"]],
    },
    {
      explain:
        "Set DSW1's priority for both VLANs (spanning-tree vlan 10,20 priority 0, or root primary). Setting it for VLAN 10 only leaves VLAN 20's root to the lowest MAC address, which may be an access switch. Both access switches must then show DSW1's bridge ID as the root.",
      answer: [conf("dsw1", "spanning-tree vlan 10,20 priority 0")],
      verify: [["asw1", "show spanning-tree vlan 10"], ["asw2", "show spanning-tree vlan 20"]],
    },
    {
      explain:
        "A multilayer switch only routes once ip routing is turned on globally. Each SVI (interface vlan 10, interface vlan 20) needs its address and no shutdown. An SVI only comes up when its VLAN exists and at least one port in that VLAN (access or trunk) is up.",
      answer: [
        conf(
          "dsw1",
          "ip routing",
          "interface vlan 10",
          "ip address 192.168.10.1 255.255.255.0",
          "no shutdown",
          "interface vlan 20",
          "ip address 192.168.20.1 255.255.255.0",
          "no shutdown"
        ),
      ],
      verify: [["dsw1", "show ip interface brief"], ["dsw1", "show ip route"]],
    },
    {
      explain:
        "Port security needs a static access port, then switchport port-security, maximum 1, sticky and violation protect. Protect silently drops frames from extra addresses: no log, no counter, the port stays up. That's the difference from restrict, which logs and counts them.",
      answer: [
        conf(
          "asw2",
          "interface fastethernet0/1",
          "switchport mode access",
          "switchport port-security",
          "switchport port-security maximum 1",
          "switchport port-security mac-address sticky",
          "switchport port-security violation protect"
        ),
      ],
      verify: [["asw2", "show port-security interface fastethernet0/1"]],
    },
    {
      explain:
        "PC1 (VLAN 10) and PC2 (VLAN 20) are in different subnets, so the traffic goes up to DSW1's SVIs and is routed. It needs every piece: the VLANs, the bundle and trunks carrying 10 and 20, ip routing and both SVIs up. tracert from PC1 shows where it stops.",
      answer: [pc("pc1", "ping 192.168.20.10")],
      verify: [["pc1", "tracert 192.168.20.10"]],
    },
  ],

  "exam-hard-routing": [
    {
      explain:
        "Each router runs router ospf 1 with its router-id and a network statement in area 0 for each 10.0.x.x link it has (wildcard 0.0.0.3 for /30s), plus R1's LAN with 0.0.0.255. Not the ISP link. In a triangle, every router has two neighbours, so a missing statement on one router drops two adjacencies.",
      answer: [
        conf("r1", "router ospf 1", "router-id 1.1.1.1", "network 192.168.1.0 0.0.0.255 area 0", "network 10.0.12.0 0.0.0.3 area 0", "network 10.0.13.0 0.0.0.3 area 0"),
        conf("r2", "router ospf 1", "router-id 2.2.2.2", "network 10.0.12.0 0.0.0.3 area 0", "network 10.0.23.0 0.0.0.3 area 0"),
        conf("r3", "router ospf 1", "router-id 3.3.3.3", "network 10.0.13.0 0.0.0.3 area 0", "network 10.0.23.0 0.0.0.3 area 0"),
      ],
      verify: [["r1", "show ip ospf neighbor"], ["r2", "show ip ospf neighbor"], ["r3", "show ip ospf neighbor"]],
    },
    {
      explain:
        "passive-interface gigabitethernet0/0 under R1's router ospf 1 silences hellos to the PCs while still advertising the LAN. ip ospf network point-to-point goes on the interfaces at both ends of the R1–R3 link: R1 Gi0/2 and R3 Gi0/0. Mismatched network types on one link stop routes from being exchanged properly.",
      answer: [
        conf("r1", "router ospf 1", "passive-interface gigabitethernet0/0", "interface gigabitethernet0/2", "ip ospf network point-to-point"),
        conf("r3", "interface gigabitethernet0/0", "ip ospf network point-to-point"),
      ],
      verify: [["r1", "show ip ospf interface brief"], ["r3", "show ip ospf interface gigabitethernet0/0"]],
    },
    {
      explain:
        "R3 needs its own static default route to the ISP, then default-information originate under router ospf 1. The other routers learn it as O*E2: external type 2, with a cost that doesn't grow across the network.",
      answer: [conf("r3", "ip route 0.0.0.0 0.0.0.0 203.0.113.1", "router ospf 1", "default-information originate")],
      verify: [["r1", "show ip route"]],
    },
    {
      explain:
        "OSPF routes have administrative distance 110. A static default with AD 250 is worse, so it stays out of the routing table while OSPF provides the default, and takes over only if the OSPF route disappears. Without the AD, the static route (AD 1) would win and always send traffic through R2.",
      answer: [conf("r1", "ip route 0.0.0.0 0.0.0.0 10.0.12.2 250")],
      verify: [["r1", "show running-config | include ip route"], ["r1", "show ip route"]],
    },
    {
      explain:
        "Both routers need ipv6 unicast-routing. R1 reaches R2's loopback with a /128 host route; R2 reaches R1's LAN with a /64 route. The next hops are each other's addresses on the R1–R2 link. Without the route on R2, IPv6 traffic arrives but the replies have no way back.",
      answer: [
        conf("r1", "ipv6 unicast-routing", "ipv6 route 2001:db8:22::22/128 2001:db8:12::2"),
        conf("r2", "ipv6 unicast-routing", "ipv6 route 2001:db8:1::/64 2001:db8:12::1"),
      ],
      verify: [["r1", "show ipv6 route static"], ["r2", "show ipv6 route static"]],
    },
    {
      explain:
        "PC1 → R1 (default route from OSPF) → R3 → ISP. The ISP routes 192.168.0.0/16 back to R3, and OSPF gets the replies back to R1. If this failed, check the O*E2 route on R1 and the adjacencies; the floating static only matters if OSPF's default is missing.",
      answer: [pc("pc1", "ping 8.8.8.8")],
      verify: [["pc1", "tracert 8.8.8.8"]],
    },
  ],

  "exam-hard-edge": [
    {
      explain:
        "S1 needs VLANs 10 and 20, the PC ports as static access ports in their VLANs, and Gi0/1 as a static trunk (switchport mode trunk), because R1's subinterfaces send tagged frames for both VLANs on that one link.",
      answer: [
        conf(
          "s1",
          "vlan 10",
          "vlan 20",
          "interface fastethernet0/1",
          "switchport mode access",
          "switchport access vlan 10",
          "interface fastethernet0/2",
          "switchport mode access",
          "switchport access vlan 20",
          "interface gigabitethernet0/1",
          "switchport mode trunk"
        ),
      ],
      verify: [["s1", "show vlan brief"], ["s1", "show interfaces trunk"]],
    },
    {
      explain:
        "Each subinterface needs encapsulation dot1Q <vlan> before it accepts an IP address, then the .1 address of its VLAN. The physical Gi0/0 has no address but must be brought up with no shutdown: the subinterfaces stay down while their parent is down.",
      answer: [
        conf(
          "r1",
          "interface gigabitethernet0/0",
          "no shutdown",
          "interface gigabitethernet0/0.10",
          "encapsulation dot1q 10",
          "ip address 192.168.10.1 255.255.255.0",
          "interface gigabitethernet0/0.20",
          "encapsulation dot1q 20",
          "ip address 192.168.20.1 255.255.255.0"
        ),
      ],
      verify: [["r1", "show ip interface brief"]],
    },
    {
      explain:
        "One pool per VLAN, each with its network, default-router (.1 of that VLAN) and dns-server 8.8.8.8, plus an exclusion per VLAN for .1 to .20. R1 knows which pool to use from the subinterface the request arrives on. Then run ipconfig /renew on both PCs.",
      answer: [
        conf(
          "r1",
          "ip dhcp excluded-address 192.168.10.1 192.168.10.20",
          "ip dhcp excluded-address 192.168.20.1 192.168.20.20",
          "ip dhcp pool VLAN10",
          "network 192.168.10.0 255.255.255.0",
          "default-router 192.168.10.1",
          "dns-server 8.8.8.8",
          "ip dhcp pool VLAN20",
          "network 192.168.20.0 255.255.255.0",
          "default-router 192.168.20.1",
          "dns-server 8.8.8.8"
        ),
        pc("pc1", "ipconfig /renew"),
        pc("pc2", "ipconfig /renew"),
      ],
      verify: [["r1", "show ip dhcp binding"]],
    },
    {
      explain:
        "Address Gi0/1, add ip route 0.0.0.0 0.0.0.0 203.0.113.1, and build PAT: an ACL matching both VLANs, ip nat inside source list … interface gigabitethernet0/1 overload, ip nat outside on Gi0/1 and ip nat inside on both subinterfaces (not the physical Gi0/0, which carries no addresses).",
      answer: [
        conf(
          "r1",
          "interface gigabitethernet0/1",
          "ip address 203.0.113.2 255.255.255.252",
          "no shutdown",
          "ip nat outside",
          "interface gigabitethernet0/0.10",
          "ip nat inside",
          "interface gigabitethernet0/0.20",
          "ip nat inside",
          "exit",
          "ip route 0.0.0.0 0.0.0.0 203.0.113.1",
          "access-list 1 permit 192.168.10.0 0.0.0.255",
          "access-list 1 permit 192.168.20.0 0.0.0.255",
          "ip nat inside source list 1 interface gigabitethernet0/1 overload"
        ),
      ],
      verify: [["r1", "show ip nat statistics"], ["r1", "show ip route"]],
    },
    {
      explain:
        "ntp server 203.0.113.1 makes R1 an NTP client; it only synchronises once the ISP is reachable, so Gi0/1 and the default route (task 4) come first. logging host 192.168.10.50 sends the logs to the syslog server.",
      answer: [conf("r1", "ntp server 203.0.113.1", "logging host 192.168.10.50")],
      verify: [["r1", "show ntp status"], ["r1", "show logging"]],
    },
    {
      explain:
        "Each PC needs a DHCP address with R1 as its gateway, R1 needs the default route, and the traffic must be translated to 203.0.113.2, because the ISP drops private addresses. If one VLAN works and the other doesn't, check that its subinterface has ip nat inside and that its network is in the NAT ACL.",
      answer: [pc("pc1", "ping 8.8.8.8"), pc("pc2", "ping 8.8.8.8")],
      verify: [["pc1", "ping 8.8.8.8"], ["pc2", "ping 8.8.8.8"]],
    },
  ],
  "exam-acl-dns-ftp": [
    {
      explain:
        "Two faults stop names working. DNS queries travel over UDP port 53, but BRANCH-IN entry 10 permitted TCP 53, so every lookup from the branch was dropped by the implicit deny. Replace that entry in place (no 10, then 10 permit udp …) so the sequence number stays the same. The second fault is on R1: its domain name was bluewater.local, so it only answered for www and www.bluewater.local, never www.bluewater.lab. A host entry answers for its FQDN only in the router's own domain.",
      answer: [
        conf("r1", "ip domain-name bluewater.lab"),
        conf("r2", "ip access-list extended BRANCH-IN", "no 10", "10 permit udp 172.20.10.0 0.0.0.255 host 172.20.50.1 eq domain"),
        pc("sales1", "nslookup www.bluewater.lab"),
      ],
      verify: [["r2", "show access-lists"], ["r1", "show running-config | include domain|ip host"]],
    },
    {
      explain:
        "ping sends ICMP echo requests from the PC and gets echo replies back. Entry 20 permitted echo-reply from the branch, which the branch never sends towards the server, so the requests hit the implicit deny. Change it to echo. The replies coming back from WWW enter R2 on Gi0/1, where no ACL is applied, so they need no entry.",
      answer: [conf("r2", "ip access-list extended BRANCH-IN", "no 20", "20 permit icmp 172.20.10.0 0.0.0.255 host 172.20.50.10 echo"), pc("acct1", "ping www")],
      verify: [["r2", "show access-lists"]],
    },
    {
      explain:
        "HTTP is TCP port 80 (www). Entry 30 permitted port 8080, which the web server doesn't listen on, so the PCs' connections to port 80 were denied. Replace it with eq www (or eq 80).",
      answer: [conf("r2", "ip access-list extended BRANCH-IN", "no 30", "30 permit tcp 172.20.10.0 0.0.0.255 host 172.20.50.10 eq www"), pc("sales1", "curl http://www")],
      verify: [["r2", "show access-lists"]],
    },
    {
      explain:
        "Passive FTP needs two connections from the client: the control connection to TCP 21 (eq ftp) and a data connection to a high port the server picks (gt 1023). Both entries 40 and 50 allowed the whole branch subnet, so Sales and Accounts could use the file server too. Narrow both to host 172.20.10.10 (DESIGN-1). Narrowing only one is enough to block the others, but leaves an entry wider than the policy.",
      answer: [
        conf(
          "r2",
          "ip access-list extended BRANCH-IN",
          "no 40",
          "40 permit tcp host 172.20.10.10 host 172.20.50.21 eq ftp",
          "no 50",
          "50 permit tcp host 172.20.10.10 host 172.20.50.21 gt 1023"
        ),
        pc("dev1", "ftp 172.20.50.21"),
        pc("sales1", "ftp 172.20.50.21"),
      ],
      verify: [["r2", "show access-lists"]],
    },
    {
      explain:
        "The rules mattered as much as the fixes: every change replaced an existing entry under its own sequence number (no 20, then 20 permit …), so BRANCH-IN still has exactly entries 10 to 50 and is still applied inbound on R2 Gi0/0. Adding a permit ip any any line, renumbering with ip access-list resequence, or rebuilding the ACL under a new name would all have made the symptoms go away and still failed the task.",
      answer: [pc("dev1", "! Nothing more to type: the fixes above kept the ACL's five entries and their numbers.")],
      verify: [["r2", "show access-lists"], ["r2", "show running-config | include access-group"]],
    },
  ],
};

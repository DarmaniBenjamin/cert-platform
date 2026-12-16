/**
 * Worked solutions for the mega labs, one list of steps per task. Only scripts/mega-labs.ts
 * reads this file: it types each step into the simulator to prove the lab can be solved,
 * and turns the steps into the hints students see. A step is [device id, command]; a plain
 * string is a note shown between commands. Config commands don't need "configure terminal"
 * and show commands don't need "end": the script switches modes itself.
 */
export type Step = [string, string] | string;

const on = (id: string, ...lines: string[]): Step[] => lines.map((line) => [id, line] as Step);

export const MEGA_SOLUTIONS: Record<string, Step[][]> = {
  "mega-clinic-build": [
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
};

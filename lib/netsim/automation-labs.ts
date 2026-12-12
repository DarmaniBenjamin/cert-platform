import type { LabSpec } from "./labs";

/**
 * Networks that Python examples in the automation courses connect to. They aren't in the lab
 * catalogue (they have no tasks of their own): a ```python block names one with "#! lab: <id>",
 * and the student's script reaches the devices by name or management address, like real
 * devices from an engineer's laptop.
 */

const login = ["username netadmin privilege 15 secret Passpath123!", "ip domain name passpath.lab", "line vty 0 4", "login local", "transport input ssh"];

export const AUTOMATION_LABS: LabSpec[] = [
  {
    id: "auto-branch",
    title: "Branch network for automation",
    level: "CCNA",
    topic: "Fundamentals",
    difficulty: "Easy",
    minutes: 0,
    summary: "Two routers and two switches with SSH and RESTCONF-style access for Python scripts.",
    scenario:
      "The branch has two routers, R1 and R2, and two access switches, SW1 and SW2, all managed on 10.0.0.0/24. Every device accepts SSH logins as netadmin with the password Passpath123!.",
    flagWord: "automation",
    tasks: [],
    devices: [
      {
        id: "r1",
        label: "R1",
        model: "4331",
        preset: [
          "hostname R1",
          ...login,
          "interface gigabitethernet0/0/0",
          "description MGMT-LAN",
          "ip address 10.0.0.1 255.255.255.0",
          "no shutdown",
          "interface gigabitethernet0/0/1",
          "description WAN-TO-R2",
          "ip address 10.1.12.1 255.255.255.252",
          "no shutdown",
          "interface loopback0",
          "ip address 1.1.1.1 255.255.255.255",
          "router ospf 1",
          "router-id 1.1.1.1",
          "network 10.0.0.0 0.0.0.255 area 0",
          "network 10.1.12.0 0.0.0.3 area 0",
          "network 1.1.1.1 0.0.0.0 area 0",
        ],
      },
      {
        id: "r2",
        label: "R2",
        model: "4331",
        preset: [
          "hostname R2",
          ...login,
          "interface gigabitethernet0/0/0",
          "ip address 10.0.0.2 255.255.255.0",
          "no shutdown",
          "interface gigabitethernet0/0/1",
          "description WAN-TO-R1",
          "ip address 10.1.12.2 255.255.255.252",
          "no shutdown",
          "interface loopback0",
          "ip address 2.2.2.2 255.255.255.255",
          "router ospf 1",
          "router-id 2.2.2.2",
          "network 10.0.0.0 0.0.0.255 area 0",
          "network 10.1.12.0 0.0.0.3 area 0",
          "network 2.2.2.2 0.0.0.0 area 0",
        ],
      },
      {
        id: "sw1",
        label: "SW1",
        model: "2960",
        preset: [
          "hostname SW1",
          ...login,
          "vlan 10",
          "name USERS",
          "vlan 20",
          "name VOICE",
          "interface vlan 1",
          "ip address 10.0.0.11 255.255.255.0",
          "no shutdown",
          "ip default-gateway 10.0.0.1",
          "interface fastethernet0/1",
          "switchport mode access",
          "switchport access vlan 10",
          "interface gigabitethernet0/1",
          "description UPLINK-R1",
          "interface gigabitethernet0/2",
          "description UPLINK-R2",
          "interface fastethernet0/24",
          "switchport mode trunk",
        ],
      },
      {
        id: "sw2",
        label: "SW2",
        model: "2960",
        preset: [
          "hostname SW2",
          ...login,
          "vlan 10",
          "name USERS",
          "interface vlan 1",
          "ip address 10.0.0.12 255.255.255.0",
          "no shutdown",
          "ip default-gateway 10.0.0.1",
          "interface fastethernet0/1",
          "switchport mode access",
          "switchport access vlan 10",
          "interface fastethernet0/5",
          "shutdown",
          "interface fastethernet0/24",
          "switchport mode trunk",
        ],
      },
    ],
    links: [
      ["r1", "GigabitEthernet0/0/0", "sw1", "GigabitEthernet0/1"],
      ["r2", "GigabitEthernet0/0/0", "sw1", "GigabitEthernet0/2"],
      ["r1", "GigabitEthernet0/0/1", "r2", "GigabitEthernet0/0/1"],
      ["sw1", "FastEthernet0/24", "sw2", "FastEthernet0/24"],
    ],
    start: "r1",
  },
];

export const findAutomationLab = (id: string) => AUTOMATION_LABS.find((lab) => lab.id === id);

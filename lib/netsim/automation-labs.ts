import type { LabSpec } from "./labs";
import { all, ifaceDescription, ifaceEnabled, saved, vlanNamed } from "./checks";

/**
 * Networks that Python examples in the automation courses connect to. They aren't in the lab
 * catalogue: a ```python block names one with "#! lab: <id>", and the student's script reaches
 * the devices by name or management address, like real devices from an engineer's laptop.
 * Their tasks are for the remote lab (dashboard/remote-lab), where students run the scripts
 * from their own computer.
 */

const login = ["username netadmin privilege 15 secret Passpath123!", "ip domain name passpath.lab", "line vty 0 4", "login local", "transport input ssh"];

export const AUTOMATION_LABS: LabSpec[] = [
  {
    id: "auto-branch",
    title: "Branch network for automation",
    level: "CCNA",
    topic: "Fundamentals",
    difficulty: "Easy",
    summary: "Two routers and two switches with SSH and RESTCONF-style access for Python scripts.",
    scenario:
      "The branch has two routers, R1 and R2, and two access switches, SW1 and SW2, all managed on 10.0.0.0/24. Every device accepts SSH logins as netadmin with the password Passpath123!.",
    flagWord: "automation",
    minutes: 45,
    tasks: [
      {
        title: "Configure one device with Netmiko",
        detail: "Connect to R2 with a Python script and give GigabitEthernet0/0/0 the description MGMT-LAN, then print show interfaces description to check it.",
        hint: [
          ["R2#", "configure terminal"],
          ["R2(config)#", "interface gigabitethernet0/0/0"],
          ["R2(config-if)#", "description MGMT-LAN"],
          ["", "— by hand, for comparison; do it with the script —"],
        ],
        script: {
          language: "python",
          code: `from netmiko import ConnectHandler

device = {"device_type": "cisco_ios", "host": "{{host}}", "port": {{ssh:r2}},
          "username": "netadmin", "password": "{{password}}"}

with ConnectHandler(**device) as conn:
    print(conn.send_config_set(["interface GigabitEthernet0/0/0", "description MGMT-LAN"]))
    print(conn.send_command("show interfaces description"))`,
        },
        check: ifaceDescription("r2", "GigabitEthernet0/0/0", "MGMT-LAN"),
      },
      {
        title: "Find and fix shut ports on every device",
        detail: "Loop over all four devices and list every port that is administratively down. Two of them should be in service: R1 GigabitEthernet0/0/2 and SW2 FastEthernet0/5. Bring those two up from your script with no shutdown.",
        hint: [
          ["R1(config)#", "interface gigabitethernet0/0/2"],
          ["R1(config-if)#", "no shutdown"],
          ["SW2(config)#", "interface fastethernet0/5"],
          ["SW2(config-if)#", "no shutdown"],
        ],
        script: {
          language: "python",
          code: `from netmiko import ConnectHandler

ports = {"R1": {{ssh:r1}}, "R2": {{ssh:r2}}, "SW1": {{ssh:sw1}}, "SW2": {{ssh:sw2}}}

for name, port in ports.items():
    device = {"device_type": "cisco_ios", "host": "{{host}}", "port": port,
              "username": "netadmin", "password": "{{password}}"}
    with ConnectHandler(**device) as conn:
        for line in conn.send_command("show ip interface brief").splitlines():
            if "administratively down" in line:
                print(name, line.split()[0])

# Then send ["interface ...", "no shutdown"] to R1 and SW2 with send_config_set.`,
        },
        check: all(ifaceEnabled("r1", "GigabitEthernet0/0/2"), ifaceEnabled("sw2", "FastEthernet0/5")),
      },
      {
        title: "Make the switches match",
        detail: "SW1 has VLAN 20 named VOICE but SW2 doesn't. Compare show vlan brief on both switches from a script, then add VLAN 20 named VOICE to SW2.",
        hint: [
          ["SW2(config)#", "vlan 20"],
          ["SW2(config-vlan)#", "name VOICE"],
        ],
        script: {
          language: "python",
          code: `from netmiko import ConnectHandler

device = {"device_type": "cisco_ios", "host": "{{host}}", "port": {{ssh:sw2}},
          "username": "netadmin", "password": "{{password}}"}

with ConnectHandler(**device) as conn:
    if "VOICE" not in conn.send_command("show vlan brief"):
        print(conn.send_config_set(["vlan 20", "name VOICE"]))
    print(conn.send_command("show vlan brief"))`,
        },
        check: vlanNamed("sw2", 20, "VOICE"),
      },
      {
        title: "Change a setting with RESTCONF",
        detail: "Without SSH, send a RESTCONF PATCH to R1 that sets the description of Loopback0 to ROUTER-ID. A 204 reply means it worked; read it back with a GET.",
        hint: [
          ["R1(config)#", "interface loopback0"],
          ["R1(config-if)#", "description ROUTER-ID"],
          ["", "— by hand, for comparison; do it with RESTCONF —"],
        ],
        script: {
          language: "python",
          code: `import requests, urllib3
urllib3.disable_warnings()  # lab devices use self-signed certificates

url = "https://{{host}}:{{https:r1}}/restconf/data/ietf-interfaces:interfaces/interface=Loopback0"
headers = {"Content-Type": "application/yang-data+json", "Accept": "application/yang-data+json"}
body = {"ietf-interfaces:interface": {"name": "Loopback0", "description": "ROUTER-ID"}}

r = requests.patch(url, json=body, headers=headers, auth=("netadmin", "{{password}}"), verify=False)
print(r.status_code)  # 204 = changed
print(requests.get(url, headers=headers, auth=("netadmin", "{{password}}"), verify=False).json())`,
        },
        check: ifaceDescription("r1", "Loopback0", "ROUTER-ID"),
      },
      {
        title: "Save every device",
        detail: "Changes are lost on a reload until they are saved. Save the running configuration on all four devices from one script.",
        hint: [["R1#", "copy running-config startup-config"], ["", "— on every device —"]],
        script: {
          language: "python",
          code: `from netmiko import ConnectHandler

for port in [{{ssh:r1}}, {{ssh:r2}}, {{ssh:sw1}}, {{ssh:sw2}}]:
    device = {"device_type": "cisco_ios", "host": "{{host}}", "port": port,
              "username": "netadmin", "password": "{{password}}"}
    with ConnectHandler(**device) as conn:
        print(conn.find_prompt(), conn.save_config())`,
        },
        check: all(saved("r1"), saved("r2"), saved("sw1"), saved("sw2")),
      },
    ],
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

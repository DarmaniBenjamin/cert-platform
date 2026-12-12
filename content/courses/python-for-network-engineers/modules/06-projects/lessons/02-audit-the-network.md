---
key: 6.2
title: Project: Audit the Network Against a Standard
description: Write a compliance audit - define the standard as data, collect facts over SSH and RESTCONF, compare each device against the standard, report every finding, and optionally fix what's safe to fix.
objectives: 6.2
---

## The Standard

### Rules as data

Every network team has standards, written down or not: every interface in use has a description, every switch has the user VLANs, nothing unused is left enabled. An **audit** script checks each device against the standard and lists what doesn't match.

Write the standard as **data**, so changing a rule means changing a dictionary, not the code:

```text
STANDARD = {
    "required_vlans": {10: "USERS", 20: "VOICE"},
    "interfaces_need_description": True,
    "allowed_shutdown_prefixes": ["Fa0/", "GigabitEthernet0/0/2"],
}
```

## The Audit Script

### Collect, compare, report

```python Audit the branch
#! lab: auto-branch
#! expect: SW2: VLAN 20 VOICE is missing
from netmiko import ConnectHandler
import requests

USER, PASSWORD = "netadmin", "Passpath123!"
STANDARD = {"required_vlans": {10: "USERS", 20: "VOICE"}}
switches = {"SW1": "10.0.0.11", "SW2": "10.0.0.12"}
routers = {"R1": "10.0.0.1", "R2": "10.0.0.2"}
findings = []


def switch_vlans(host):
    """Return {vlan_id: name} from show vlan brief."""
    device = {"device_type": "cisco_ios", "host": host, "username": USER, "password": PASSWORD}
    with ConnectHandler(**device) as conn:
        output = conn.send_command("show vlan brief")
    vlans = {}
    for line in output.splitlines():
        fields = line.split()
        if fields and fields[0].isdigit():
            vlans[int(fields[0])] = fields[1]
    return vlans


def router_interfaces(host):
    """Return the interface list from RESTCONF."""
    url = f"https://{host}/restconf/data/ietf-interfaces:interfaces"
    response = requests.get(url, auth=(USER, PASSWORD), headers={"Accept": "application/yang-data+json"}, verify=False)
    response.raise_for_status()
    return response.json()["ietf-interfaces:interfaces"]["interface"]


for name, host in switches.items():
    have = switch_vlans(host)
    for vlan_id, vlan_name in STANDARD["required_vlans"].items():
        if vlan_id not in have:
            findings.append(f"{name}: VLAN {vlan_id} {vlan_name} is missing")
        elif have[vlan_id] != vlan_name:
            findings.append(f"{name}: VLAN {vlan_id} is named {have[vlan_id]}, should be {vlan_name}")

for name, host in routers.items():
    for intf in router_interfaces(host):
        if intf["enabled"] and not intf["description"] and not intf["name"].startswith("Loopback"):
            findings.append(f"{name}: {intf['name']} is enabled but has no description")

print(f"Audit complete: {len(findings)} finding(s)")
for finding in findings:
    print(" -", finding)
```

It uses both tools from this course: **SSH** for the switches' VLAN table and the **API** for the routers' interfaces. Each check adds a plain-English line to `findings`, which is what an engineer (or a ticket) needs.

`str.isdigit()` is `True` only for text made of digits, which skips the header and separator lines of `show vlan brief`.

? [p62-why-data] Why is the standard written as a dictionary rather than as if statements scattered through the code?
(x) So rules can be changed or added without rewriting the logic
( ) Because if statements can't compare strings
( ) Dictionaries run faster than if statements
( ) Netmiko requires it

## Fix What's Safe

### From audit to remediation

Some findings are safe to fix automatically, such as a missing VLAN. Others need a person, such as a router interface without a description (what *is* it?). Add a remediation step only for the safe ones, and keep a record:

```python Fix the missing VLANs, then re-audit
#! lab: auto-branch
#! expect: SW2 now has VOICE
from netmiko import ConnectHandler

USER, PASSWORD = "netadmin", "Passpath123!"
required = {10: "USERS", 20: "VOICE"}

device = {"device_type": "cisco_ios", "host": "10.0.0.12", "username": USER, "password": PASSWORD}
with ConnectHandler(**device) as conn:
    commands = []
    for vlan_id, name in required.items():
        commands += [f"vlan {vlan_id}", f"name {name}"]
    conn.send_config_set(commands)
    vlans = conn.send_command("show vlan brief")

if "VOICE" in vlans:
    print("SW2 now has VOICE")
```

Run the audit block again afterwards: the VLAN finding is gone, and the description findings remain for a person to decide.

## Where Next

### You can automate a network

You can now read and write Python, parse device output and JSON, drive devices over SSH and RESTCONF, handle failures, and build complete tools. Next steps:

- Keep your scripts in **Git**, so every change is tracked and reviewable.
- Learn **Ansible** for configuration management across hundreds of devices.
- Take the **CCNA Automation** course, which builds on everything here for Cisco's automation certification.

? [p62-safe] Which audit finding is the safest to fix automatically?
( ) A router interface without a description
(x) A standard VLAN missing from an access switch
( ) An unexpected OSPF neighbour
( ) A port in err-disabled state

## Lesson Summary

### What to remember

- Write the **standard as data**; the code compares each device against it.
- Collect facts with SSH (show commands) and APIs (JSON), turn each mismatch into a clear **finding**.
- Fix only what's **safe to fix** automatically, then **re-audit**; leave judgement calls to people.
- Next: Git, Ansible and the CCNA Automation course.

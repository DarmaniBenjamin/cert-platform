---
key: 4.2
title: Pushing Configuration Changes
description: Send configuration with send_config_set, generate the commands from data, verify the change with a show command, and save it - then roll a change out to every switch.
objectives: 4.2
---

## send_config_set

### Configuration mode, handled for you

`send_config_set()` takes a **list** of configuration commands. Netmiko enters configuration mode, sends each line, leaves configuration mode, and returns everything the device printed, so you can check for errors:

```python Add a loopback to R1
#! lab: auto-branch
#! expect: description MANAGED-BY-PYTHON
from netmiko import ConnectHandler

r1 = {"device_type": "cisco_ios", "host": "10.0.0.1", "username": "netadmin", "password": "Passpath123!"}

commands = [
    "interface loopback 100",
    "description MANAGED-BY-PYTHON",
    "ip address 100.100.100.1 255.255.255.255",
]

with ConnectHandler(**r1) as conn:
    output = conn.send_config_set(commands)
    print(output)
    print("--- verify ---")
    print(conn.send_command("show running-config interface loopback 100"))
```

Always **verify** with a show command afterwards: the configuration output tells you what you sent, the show command tells you what the device actually has.

? [p42-type] What does send_config_set() expect as its argument? = a list of commands | list | a list | list of commands | a list of configuration commands

### Spotting errors

IOS doesn't stop when it rejects a line; it prints `% Invalid input` and carries on. Check the output:

```python Catch a rejected command
#! lab: auto-branch
from netmiko import ConnectHandler

r2 = {"device_type": "cisco_ios", "host": "10.0.0.2", "username": "netadmin", "password": "Passpath123!"}

with ConnectHandler(**r2) as conn:
    output = conn.send_config_set(["interface loopback 5", "ip adress 5.5.5.5 255.255.255.255"])

if "% Invalid" in output or "% Incomplete" in output:
    print("The device rejected a command:")
    print(output)
else:
    print("Change applied")
```

Fix the typo (`adress`) and run it again.

## Changes from Data

### Generate, then push

The real power comes from generating the commands from data, so the same script applies a standard to any number of devices:

```python Standard VLANs on every switch
#! lab: auto-branch
#! expect: 30   PRINTERS
from netmiko import ConnectHandler

standard_vlans = {10: "USERS", 20: "VOICE", 30: "PRINTERS"}
switches = ["10.0.0.11", "10.0.0.12"]

commands = []
for vlan_id, name in standard_vlans.items():
    commands += [f"vlan {vlan_id}", f"name {name}"]

for host in switches:
    device = {"device_type": "cisco_ios", "host": host, "username": "netadmin", "password": "Passpath123!"}
    with ConnectHandler(**device) as conn:
        conn.send_config_set(commands)
        vlans = conn.send_command("show vlan brief")
        print(f"===== {conn.find_prompt()}")
        for line in vlans.splitlines():
            if line[:4].strip() in ("10", "20", "30"):
                print(line[:40])
```

Run it twice. The second time nothing changes on the switches, because the VLANs already exist with those names. A change you can safely run again and again is called **idempotent**, and it's what lets automation fix drift without breaking what's already right.

? [p42-idempotent] What is a change called that leaves a device the same however many times you run it? = idempotent

### Saving

`send_config_set()` changes the **running** configuration. Save it, or a reload loses the change:

```python Save the configuration
#! lab: auto-branch
#! expect: OK
from netmiko import ConnectHandler

sw1 = {"device_type": "cisco_ios", "host": "10.0.0.11", "username": "netadmin", "password": "Passpath123!"}
with ConnectHandler(**sw1) as conn:
    print(conn.save_config())
```

`save_config()` runs `write memory` (or `copy running-config startup-config`) for you.

## Your Turn

### Describe the uplinks

SW2's uplink to SW1 is FastEthernet0/24. Give it the description `UPLINK-SW1`, then print the line for Fa0/24 from `show interfaces description`.

```python Describe SW2's uplink
#! lab: auto-branch
#! expect: UPLINK-SW1
from netmiko import ConnectHandler

sw2 = {"device_type": "cisco_ios", "host": "10.0.0.12", "username": "netadmin", "password": "Passpath123!"}

# Connect, push the description, then print the Fa0/24 line

```

## Lesson Summary

### What to remember

- `send_config_set([...])` enters config mode, sends each command, exits, and returns the output.
- Check the output for `% Invalid` and `% Incomplete`, then **verify** with a show command.
- Generate commands from data (dictionaries of VLANs, lists of hosts) to apply a standard everywhere.
- Good changes are **idempotent**: running them again changes nothing.
- `save_config()` saves the running configuration.

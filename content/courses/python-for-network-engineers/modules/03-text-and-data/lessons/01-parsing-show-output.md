---
key: 3.1
title: Parsing Show Command Output
description: Turn the text a router prints into data a script can use - split it into lines and columns, skip headers, pick out fields, and build a list of dictionaries from show ip interface brief.
objectives: 3.1
---

## Output Is Just Text

### Lines and columns

`send_command()` gives you one long string. To use it, you break it into **lines**, then each line into **fields**:

```python Lines, then fields
output = """Interface              IP-Address      OK? Method Status                Protocol
GigabitEthernet0/0/0   10.0.0.1        YES manual up                    up
GigabitEthernet0/0/1   10.1.12.1       YES manual up                    up
GigabitEthernet0/0/2   unassigned      YES unset  administratively down down
Loopback0              1.1.1.1         YES manual up                    up"""

lines = output.splitlines()
print(len(lines), "lines")
print(lines[1])
fields = lines[1].split()
print(fields)
print("Interface:", fields[0], " Address:", fields[1])
```

- Triple quotes `"""` let a string span several lines.
- `splitlines()` breaks text into a list of lines.
- `split()` with no argument splits on **any run of spaces**, which is exactly what column output needs.

? [p31-split] What does "Gi0/1   10.0.0.1   up".split() return?
(x) ['Gi0/1', '10.0.0.1', 'up']
( ) ['Gi0/1   10.0.0.1   up']
( ) ['G', 'i', '0', '/', '1']
( ) An error, because of the extra spaces

## From Text to Data

### A list of dictionaries

Skip the header with a slice (`lines[1:]`), then build a dictionary per interface. Watch out for **"administratively down"**: it's two words, so a plain `split()` gives that line one extra field. Taking the **last** field for the protocol (`fields[-1]`) and joining the middle ones for the status handles it:

```python Parse show ip interface brief
#! expect: GigabitEthernet0/0/2 is administratively down
output = """Interface              IP-Address      OK? Method Status                Protocol
GigabitEthernet0/0/0   10.0.0.1        YES manual up                    up
GigabitEthernet0/0/1   10.1.12.1       YES manual up                    up
GigabitEthernet0/0/2   unassigned      YES unset  administratively down down
Loopback0              1.1.1.1         YES manual up                    up"""

interfaces = []
for line in output.splitlines()[1:]:
    fields = line.split()
    interfaces.append({
        "name": fields[0],
        "ip": fields[1],
        "status": " ".join(fields[4:-1]),
        "protocol": fields[-1],
    })

for intf in interfaces:
    if intf["status"] != "up":
        print(f"{intf['name']} is {intf['status']}")
print(interfaces[0])
```

Once the output is a list of dictionaries, every question becomes a simple loop: which interfaces have no address, which are down, how many are up.

### Finding a line

Often you only need one value. Loop over the lines and test with `in` or `startswith()`:

```python Pull one value out of show version
version = """Cisco IOS XE Software, Version 16.09.04
R1 uptime is 3 weeks, 2 days, 4 hours, 11 minutes
System image file is "bootflash:isr4300-universalk9.16.09.04.SPA.bin"
cisco ISR4331/K9 (1RU) processor with 1795979K/6147K bytes of memory."""

for line in version.splitlines():
    if line.startswith("Cisco IOS"):
        print("Version:", line.split("Version")[-1].strip())
    if "uptime is" in line:
        print("Uptime:", line.split("uptime is")[1].strip())
```

Splitting on a word (`line.split("Version")`) is a quick way to grab whatever comes after it.

? [p31-skip] Which slice skips the header line of a list of lines called lines? = lines[1:]

## Live Output

### Parse a real device

Now do it against a device. This connects to SW2, runs `show interfaces description` and lists the ports that are **admin down**:

```python Find shut-down ports on SW2
#! lab: auto-branch
#! expect: Fa0/5
from netmiko import ConnectHandler

sw2 = {"device_type": "cisco_ios", "host": "10.0.0.12", "username": "netadmin", "password": "Passpath123!"}
with ConnectHandler(**sw2) as conn:
    output = conn.send_command("show interfaces description")

for line in output.splitlines()[1:]:
    if "admin down" in line:
        print(line.split()[0], "is shut down")
```

> Note: Real Netmiko can also parse output for you with `send_command(..., use_textfsm=True)`, which uses ready-made templates (TextFSM) to return a list of dictionaries. Knowing how to parse by hand means you can handle any command, template or not.

## Lesson Summary

### What to remember

- `splitlines()` breaks output into lines; `split()` breaks a line into fields on runs of spaces.
- Skip headers with a slice (`lines[1:]`); use `fields[-1]` for the last column when a middle column can contain spaces.
- Build a **list of dictionaries** from the output, then answer questions with simple loops.
- `in`, `startswith()` and `split("word")` pick out single values.
- TextFSM templates (`use_textfsm=True`) can parse common commands for you.

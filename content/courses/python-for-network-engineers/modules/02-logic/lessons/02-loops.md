---
key: 2.2
title: Repeating Work with Loops
description: Use for loops to work through lists of devices, VLANs and interfaces, loop over dictionaries, generate configuration with range, and count and collect results as you go.
objectives: 2.2
---

## The for Loop

### Once for each item

A `for` loop runs its indented block once for **each item** in a list, with a variable holding the current item:

```python Loop over a list
switches = ["SW1", "SW2", "SW3"]
for switch in switches:
    print(f"Backing up {switch}...")
print("All done")
```

The last line isn't indented, so it runs once, after the loop. The variable name (`switch`) is your choice; pick one that says what each item is.

### Generating configuration

`range(start, stop)` gives the numbers from `start` up to, but **not including**, `stop`. That makes it easy to generate repetitive configuration:

```python Interface configuration from a loop
#! expect: interface FastEthernet0/24
for port in range(1, 25):
    print(f"interface FastEthernet0/{port}")
    print(" switchport mode access")
    print(" spanning-tree portfast")
```

24 interfaces, 72 lines, no typos. Change it to ports 1 to 48 and run it again.

? [p22-range] Which numbers does range(1, 5) produce? = 1, 2, 3, 4 | 1 2 3 4 | 1,2,3,4

## Loops with Decisions

### Count, collect, report

Most real loops check each item and keep a **count** or **collect** the interesting ones into a new list:

```python Find the problem ports
#! expect: Fa0/3
ports = [
    {"name": "Fa0/1", "status": "up"},
    {"name": "Fa0/2", "status": "up"},
    {"name": "Fa0/3", "status": "err-disabled"},
    {"name": "Fa0/4", "status": "down"},
    {"name": "Fa0/5", "status": "err-disabled"},
]

up = 0
problems = []
for port in ports:
    if port["status"] == "up":
        up += 1
    elif port["status"] == "err-disabled":
        problems.append(port["name"])

print(f"{up} ports up")
print("err-disabled:", ", ".join(problems))
```

`up += 1` is short for `up = up + 1`. Start counters at 0 and lists empty **before** the loop, or they'd be reset on every pass.

### Loops over dictionaries

`.items()` gives each key and value together:

```python Loop over a dictionary
vlans = {10: "USERS", 20: "VOICE", 99: "NATIVE"}
for vlan_id, name in vlans.items():
    print(f"vlan {vlan_id}")
    print(f" name {name}")
```

### break and continue

`break` leaves the loop early; `continue` skips to the next item:

```python Stop at the first match
neighbours = ["SW2", "R1", "AP-LOBBY", "R2"]
for name in neighbours:
    if name.startswith("AP"):
        continue          # skip access points
    if name == "R1":
        print("Found the router")
        break
    print("Checked", name)
```

? [p22-counter] Why is the counter up set to 0 before the loop, not inside it?
( ) Python requires all variables to be created at the top of a script
(x) Inside the loop it would be reset to 0 on every pass
( ) Counters only work outside loops
( ) It makes the loop run faster

## Your Turn

### Trunk allowed list

Loop over the VLAN dictionary and collect every VLAN number **except** the native VLAN 99 into a list, then print `switchport trunk allowed vlan 10,20,30`.

```python Build the allowed list
#! expect: switchport trunk allowed vlan 10,20,30
vlans = {10: "USERS", 20: "VOICE", 30: "PRINTERS", 99: "NATIVE"}
allowed = []

# Your loop here

print("switchport trunk allowed vlan " + ",".join(str(v) for v in allowed))
```

## Lesson Summary

### What to remember

- `for item in items:` runs the indented block once per item; unindented code after it runs once.
- `range(a, b)` counts from `a` to `b - 1`: ideal for generating interface or VLAN configuration.
- Set counters and result lists **before** the loop; update them inside (`count += 1`, `found.append(x)`).
- `dict.items()` loops over keys and values together; `break` ends a loop, `continue` skips an item.

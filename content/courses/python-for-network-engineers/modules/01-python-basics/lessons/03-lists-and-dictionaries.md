---
key: 1.3
title: Lists and Dictionaries
description: Keep many values together - a list of switches, a list of VLANs - and describe a device with a dictionary of named settings, then combine the two into the inventory every automation script starts from.
objectives: 1.3
---

## Lists

### Many values in order

A **list** holds several values in order, inside square brackets:

```python Lists
switches = ["SW1", "SW2", "SW3"]
vlans = [10, 20, 30, 99]

print(switches)
print(switches[0])        # the first item: counting starts at 0
print(switches[-1])       # the last item
print(len(vlans))         # how many items
print(20 in vlans)        # is 20 in the list?
```

Lists can change: add with `append()`, remove with `remove()`, and sort with `sort()`:

```python Changing a list
vlans = [10, 30]
vlans.append(20)
vlans.append(99)
vlans.remove(30)
vlans.sort()
print(vlans)
print(vlans[1:3])          # a slice: items 1 and 2
print(",".join(str(v) for v in vlans))
```

That last line builds the text `10,20,99`, exactly what `switchport trunk allowed vlan` expects. `join()` puts the separator between strings, so the numbers are turned into strings first.

? [p13-index] For switches = ["SW1", "SW2", "SW3"], what is switches[1]? = sw2 | "sw2" | 'sw2'

? [p13-last] Which index always gives the last item of a list? = -1

## Dictionaries

### Values by name

A list is good for "many of the same thing". To describe **one** thing with several properties, use a **dictionary**: pairs of **key** and **value** in curly braces:

```python Describing a device
r1 = {
    "hostname": "R1",
    "host": "10.0.0.1",
    "model": "ISR4331",
    "vlans": [10, 20],
}

print(r1["hostname"])
print(r1["host"])
r1["location"] = "Brooklyn"      # add a key
r1["model"] = "ISR4451"          # change a value
print(r1)
print(r1.get("serial", "unknown"))  # a key that might be missing
```

Asking for a key that doesn't exist with `r1["serial"]` stops the script with a `KeyError`. `get()` returns a default instead, which is safer for data you didn't write yourself.

This shape, keys like `"host"`, `"username"` and `"device_type"`, is exactly what Netmiko expects in Module 4.

? [p13-keyerror] What happens with r1["serial"] if r1 has no "serial" key?
( ) It returns None
(x) The script stops with a KeyError
( ) It returns an empty string
( ) It adds the key automatically

## Lists of Dictionaries

### The inventory

Put the two together and you have an **inventory**: a list of devices, each a dictionary. Nearly every automation script starts with one.

```python A small inventory
#! expect: SW2 10.0.0.12
devices = [
    {"name": "R1", "host": "10.0.0.1", "role": "router"},
    {"name": "R2", "host": "10.0.0.2", "role": "router"},
    {"name": "SW1", "host": "10.0.0.11", "role": "switch"},
    {"name": "SW2", "host": "10.0.0.12", "role": "switch"},
]

print(len(devices), "devices")
print(devices[3]["name"], devices[3]["host"])
print(devices[0])
```

`devices[3]` is the fourth dictionary, and `["name"]` picks its name. In the next module you'll **loop** over the list instead of picking each one by hand.

? [p13-inventory] In the inventory above, what does devices[1]["host"] return? = 10.0.0.2 | "10.0.0.2"

## Your Turn

### Add a device

Add a fifth device, SW3 at 10.0.0.13 with the role switch, to the end of the list with `append()`, then print how many devices there are and SW3's address.

```python Grow the inventory
#! expect: 5 devices
#! expect: 10.0.0.13
devices = [
    {"name": "R1", "host": "10.0.0.1", "role": "router"},
    {"name": "R2", "host": "10.0.0.2", "role": "router"},
    {"name": "SW1", "host": "10.0.0.11", "role": "switch"},
    {"name": "SW2", "host": "10.0.0.12", "role": "switch"},
]

# Add SW3 here

print(len(devices), "devices")
```

## Lesson Summary

### What to remember

- A **list** `[ ]` holds values in order; index from **0**; `-1` is the last; `append()`, `remove()`, `sort()`, `len()`, `in`.
- `",".join(...)` turns a list of strings into one string.
- A **dictionary** `{ }` holds **key: value** pairs; read with `d["key"]` (KeyError if missing) or `d.get("key", default)`.
- A **list of dictionaries** is an **inventory**, the starting point of most automation scripts.

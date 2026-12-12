---
key: 1.2
title: Variables, Strings and Numbers
description: Store hostnames, addresses and counts in variables, join and format strings with f-strings, do arithmetic with numbers, and convert between the two.
objectives: 1.2
---

## Variables

### Names for values

A **variable** is a name that holds a value, so you can use it later. You create one with `=`:

```python Variables hold values
hostname = "R1"
mgmt_ip = "10.0.0.1"
interfaces_up = 3

print(hostname)
print(mgmt_ip)
print(interfaces_up)
```

`=` means "store the value on the right under the name on the left". It isn't "equals" as in maths: `interfaces_up = interfaces_up + 1` is perfectly sensible, and adds one to the count.

Naming rules:

- Letters, digits and `_`, not starting with a digit. `mgmt_ip` is fine; `2nd_router` and `mgmt-ip` aren't.
- **Case matters**: `Hostname` and `hostname` are different variables.
- Python style uses **lower_case_with_underscores**, and names that say what they hold: `uplink_count`, not `x`.

? [p12-assign] After count = 5 and then count = count + 2, what is the value of count? = 7

## Strings

### Text

A **string** is text in quotes, single or double: `'R1'` and `"R1"` are the same. Strings can be joined with `+`, but the easiest way to build text is an **f-string**: put `f` before the quotes, and any `{name}` inside is replaced with the variable's value:

```python Building text with f-strings
hostname = "R1"
mgmt_ip = "10.0.0.1"
vlan = 10

print("Device " + hostname + " is at " + mgmt_ip)
print(f"Device {hostname} is at {mgmt_ip}")
print(f"interface vlan {vlan}")
print(f"ip address 192.168.{vlan}.1 255.255.255.0")
```

That last line shows why f-strings matter for networking: you can **generate configuration lines** from variables.

### Useful string methods

A **method** is an action a value can do, written after a dot:

```python String methods
name = "  GigabitEthernet0/1  "
print(name.strip())                       # remove spaces at the ends
print(name.strip().upper())               # GIGABITETHERNET0/1
print("gi0/1".startswith("gi"))           # True
print("Gi0/1".replace("Gi", "GigabitEthernet"))
print("10.0.0.1".split("."))              # ['10', '0', '0', '1']
print(len("GigabitEthernet0/1"))          # how many characters
```

You'll use `strip()`, `split()`, `startswith()` and `in` constantly when you read show command output in Module 3.

? [p12-fstring] What does print(f"vlan {vlan}") show when vlan = 20? = vlan 20

## Numbers

### Integers and decimals

Python has **integers** (`24`, `-1`) and **floats** (decimals, such as `99.5`). The usual arithmetic works, plus two operators you'll use for subnetting:

```python Numbers
ports = 48
used = 37
print(ports - used)          # free ports
print(used / ports * 100)    # percentage used, a float
print(round(used / ports * 100, 1))
print(2 ** 8)                # 2 to the power 8: addresses in a /24
print(2 ** (32 - 26) - 2)    # usable hosts in a /26
print(17 // 5, 17 % 5)       # whole division and remainder
```

### Converting between types

Output from devices is always **text**, even when it looks like a number. `"24" + 1` is an error, because Python won't add text and a number. Convert first with `int()`, or turn a number into text with `str()`:

```python Text that looks like a number
#! expect: 25
port_count = "24"
print(int(port_count) + 1)
print("Port count: " + str(int(port_count) + 1))
print(type(port_count), type(int(port_count)))
```

`type()` tells you what kind of value something is: `str` for strings, `int` for integers, `float` for decimals.

? [p12-type] A switch's show command output gives you "48" as text. Which function turns it into a number you can do maths with? = int | int()

? [p12-error] What happens when you run print("Port " + 5)?
( ) It prints Port 5
(x) A TypeError, because a string and an integer can't be added
( ) It prints Port5
( ) It prints 5

## Your Turn

### Generate a configuration

Change the variables below so the script prints the configuration for VLAN 30, named VOICE, with the gateway 192.168.30.1. Run it to check.

```python Generate a VLAN's configuration
#! expect: name VOICE
#! expect: 192.168.30.1
vlan_id = 20
vlan_name = "GUESTS"

print(f"vlan {vlan_id}")
print(f" name {vlan_name}")
print(f"interface vlan {vlan_id}")
print(f" ip address 192.168.{vlan_id}.1 255.255.255.0")
```

## Lesson Summary

### What to remember

- `name = value` stores a value in a **variable**; names use `lower_case_with_underscores` and are case-sensitive.
- **Strings** are text in quotes; **f-strings** (`f"vlan {vlan}"`) build text from variables, perfect for generating configuration.
- String methods: `strip()`, `upper()`, `lower()`, `split()`, `replace()`, `startswith()`; `len()` counts characters.
- **int** and **float** numbers; `**` is a power, `//` whole division, `%` remainder.
- Device output is **text**: convert with `int()`, and back with `str()`. `type()` shows a value's type.

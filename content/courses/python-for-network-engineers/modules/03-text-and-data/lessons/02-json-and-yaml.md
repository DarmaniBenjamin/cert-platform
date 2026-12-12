---
key: 3.2
title: JSON and YAML
description: The two data formats of network automation - JSON for APIs and YAML for Ansible and inventories - how they map to Python dictionaries and lists, and how to convert between JSON text and Python with the json module.
objectives: 3.2
---

## Why Structured Data

### Text for machines

Show command output is written for **people**: columns, headers, spacing. APIs and automation tools exchange **structured data** instead, where every value has a name and a type, so programs never have to guess. The two formats you'll meet everywhere are **JSON** and **YAML**, and both map directly onto the Python dictionaries and lists you already know.

## JSON

### JavaScript Object Notation

```text
{
  "hostname": "R1",
  "uptime_days": 23,
  "managed": true,
  "interfaces": [
    {"name": "GigabitEthernet0/0/0", "ip": "10.0.0.1", "enabled": true},
    {"name": "GigabitEthernet0/0/2", "ip": null, "enabled": false}
  ]
}
```

- **Objects** `{ }` hold `"key": value` pairs: Python **dictionaries**. Keys are always strings in double quotes.
- **Arrays** `[ ]`: Python **lists**.
- Values: strings in **double** quotes, numbers, `true`/`false` (Python `True`/`False`) and `null` (Python `None`).

? [p32-null] What does JSON's null become in Python? = none

### The json module

`json.loads()` turns JSON **text** into Python objects; `json.dumps()` turns Python objects into JSON text:

```python From JSON text to Python and back
#! expect: GigabitEthernet0/0/2 is disabled
import json

text = """{
  "hostname": "R1",
  "interfaces": [
    {"name": "GigabitEthernet0/0/0", "ip": "10.0.0.1", "enabled": true},
    {"name": "GigabitEthernet0/0/2", "ip": null, "enabled": false}
  ]
}"""

data = json.loads(text)
print(type(data), data["hostname"])
for intf in data["interfaces"]:
    if not intf["enabled"]:
        print(intf["name"], "is disabled")

data["interfaces"][1]["enabled"] = True
print(json.dumps(data, indent=2))
```

`import json` loads Python's built-in JSON module; `indent=2` makes the output readable. Remember the **s**: `loads` and `dumps` work on **s**trings; `load` and `dump` (without the s) read and write **files**.

? [p32-loads] Which function turns a JSON string into a Python dictionary? = json.loads | loads | json.loads()

### Navigating nested data

API responses are often several levels deep. Work down one level at a time, and print as you go when you're not sure what's inside:

```python Dig into a nested response
response = {"ietf-interfaces:interfaces": {"interface": [
    {"name": "GigabitEthernet1", "description": "WAN", "enabled": True},
    {"name": "Loopback0", "description": "", "enabled": True},
]}}

interfaces = response["ietf-interfaces:interfaces"]["interface"]
print(len(interfaces), "interfaces")
for intf in interfaces:
    print(intf["name"], "-", intf["description"] or "(no description)")
```

`a or b` gives `b` when `a` is empty: a handy way to show a placeholder.

## YAML

### For people who edit files

**YAML** describes the same structures with indentation instead of brackets, which makes it easier to read and edit by hand. Ansible playbooks, inventories and many tool configurations are YAML:

```text
hostname: R1
managed: true
vlans:
  - 10
  - 20
interfaces:
  - name: GigabitEthernet0/0/0
    ip: 10.0.0.1
  - name: Loopback0
    ip: 1.1.1.1
```

- `key: value` pairs are dictionaries; `- item` lines are list items.
- **Indentation** (spaces, never tabs) shows nesting.
- Quotes are usually optional; comments start with `#`.

In Python you'd read it with the PyYAML library (`pip install pyyaml`, then `yaml.safe_load(text)`), which returns the same dictionaries and lists as `json.loads()`. It isn't available in these lessons, so YAML stays on paper here; you'll write real YAML in the CCNA Automation course.

? [p32-yaml-list] In YAML, how is an item in a list written?
( ) Inside square brackets on its own line
(x) On a line starting with a dash: - item
( ) After a hash sign: # item
( ) With a colon at the end: item:

## Lesson Summary

### What to remember

- **JSON**: objects `{}` = dict, arrays `[]` = list, `true/false` = `True/False`, `null` = `None`; keys and strings in double quotes.
- `json.loads(text)` → Python; `json.dumps(obj, indent=2)` → text. `load`/`dump` work with files.
- Walk nested data one level at a time: `data["a"]["b"][0]["name"]`.
- **YAML** uses indentation, `key: value` and `- item`; it's what Ansible and many tools use. PyYAML's `yaml.safe_load()` reads it.

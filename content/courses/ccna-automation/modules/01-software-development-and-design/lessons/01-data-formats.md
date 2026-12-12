---
key: 1.1
title: Data Formats - XML, JSON and YAML
description: Compare the three data formats of automation, read the same data in each, and parse XML and JSON into Python dictionaries and lists.
objectives: 1.1, 1.2
---

## One Set of Data, Three Formats

### Why three?

APIs and tools exchange **structured data**. Three formats cover nearly everything on the exam:

```text
XML                                   JSON                               YAML
<device>                              {                                  device:
  <hostname>R1</hostname>               "device": {                        hostname: R1
  <vlans>                                 "hostname": "R1",                vlans:
    <vlan>10</vlan>                       "vlans": [10, 20],                 - 10
    <vlan>20</vlan>                       "managed": true                    - 20
  </vlans>                              }                                  managed: true
  <managed>true</managed>             }
</device>
```

| | XML | JSON | YAML |
|---|---|---|---|
| Structure from | Opening and closing **tags** | `{}` objects and `[]` arrays | **Indentation**, `key: value`, `- item` |
| Types | Everything is text (schemas add types) | String, number, true/false, null, object, array | Like JSON, inferred |
| Comments | `<!-- -->` | None | `#` |
| Attributes | Yes: `<intf name="Gi1">` | No | No |
| Typical use | **NETCONF**, older SOAP APIs | **REST** APIs, RESTCONF | **Ansible**, configuration files |
| Python | `xml.etree.ElementTree`, `xmltodict` | `json` (built in) | `yaml` (PyYAML) |

JSON is a subset of YAML 1.2, so any valid JSON is also valid YAML.

? [a11-netconf] Which data format does NETCONF use? = xml

? [a11-yaml] Which format uses indentation rather than brackets or tags to show structure?
( ) XML
( ) JSON
(x) YAML
( ) CSV

## Parsing to Python

### JSON

`json.loads()` gives dictionaries and lists directly:

```python Parse JSON
import json

text = '{"device": {"hostname": "R1", "vlans": [10, 20], "managed": true}}'
data = json.loads(text)
print(data["device"]["hostname"], data["device"]["vlans"][1], data["device"]["managed"])
```

### XML

XML is a tree of **elements**. Python's built-in `xml.etree.ElementTree` reads it; `find()` gets the first matching child, `findall()` all of them, and `.text` the content:

```python Parse XML
#! expect: R1 [10, 20]
import xml.etree.ElementTree as ET

text = """<device>
  <hostname>R1</hostname>
  <vlans><vlan>10</vlan><vlan>20</vlan></vlans>
  <interface name="GigabitEthernet1" enabled="true"/>
</device>"""

root = ET.fromstring(text)
hostname = root.find("hostname").text
vlans = [int(v.text) for v in root.findall("vlans/vlan")]
intf = root.find("interface")
print(hostname, vlans)
print(intf.get("name"), intf.get("enabled"))
```

Two things to notice: XML values are always **text** (convert `"10"` with `int()`), and **attributes** (`name="GigabitEthernet1"`) are read with `get()`. The popular `xmltodict` library turns XML into nested dictionaries instead, which feels like working with JSON.

### YAML

With PyYAML, `yaml.safe_load(text)` returns the same structure `json.loads()` would. Use `safe_load`, not `load`: the full loader can create arbitrary Python objects from a malicious file.

? [a11-safe] Which PyYAML function should be used to read YAML from a file you didn't write? = safe_load | yaml.safe_load | yaml.safe_load()

? [a11-xml-text] Parsing <vlan>10</vlan> with ElementTree, what type is element.text?
(x) A string, "10"
( ) An integer, 10
( ) A list
( ) A dictionary

## Lesson Summary

### What to remember

- **XML**: tags, attributes, comments; NETCONF. **JSON**: objects and arrays, true/false/null, no comments; REST. **YAML**: indentation, `#` comments; Ansible.
- Python: `json.loads()`, `xml.etree.ElementTree` (`fromstring`, `find`, `findall`, `.text`, `.get()`), `yaml.safe_load()`.
- XML values are text until you convert them.

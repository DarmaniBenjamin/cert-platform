---
key: 5.2
title: NETCONF and RESTCONF
description: How NETCONF and RESTCONF work - transports, operations, datastores and URL structure - and how to interpret the XML and JSON results they return, with live RESTCONF queries against simulated IOS XE routers.
objectives: 5.10, 3.8, 3.6
---

## NETCONF

### RPCs over SSH

**NETCONF** runs over **SSH on port 830** and exchanges **XML** messages. The session starts with a **hello** in which each side lists its **capabilities** (supported models and features). Then the client sends **RPCs**:

| Operation | Purpose |
|---|---|
| `<get>` | Read configuration **and** operational state |
| `<get-config>` | Read configuration from a datastore |
| `<edit-config>` | Change configuration (merge, replace, create, delete) |
| `<copy-config>` / `<delete-config>` | Copy or remove a whole datastore |
| `<lock>` / `<unlock>` | Stop others changing a datastore during your change |
| `<commit>` | Make candidate changes live (candidate datastore) |

**Datastores**: `running` (live), `startup`, and on some platforms `candidate` (prepare and validate changes, then commit them all at once). In Python, the **ncclient** library is the usual NETCONF client.

A `<get-config>` reply:

```text
<rpc-reply message-id="101" xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data>
    <interfaces xmlns="urn:ietf:params:xml:ns:yang:ietf-interfaces">
      <interface>
        <name>GigabitEthernet1</name>
        <description>WAN</description>
        <enabled>true</enabled>
      </interface>
    </interfaces>
  </data>
</rpc-reply>
```

`<rpc-reply>` with the same `message-id` as the request, the data inside `<data>`, and **namespaces** (`xmlns`) showing which YANG model each part comes from. A successful `<edit-config>` returns `<ok/>`; a failure returns `<rpc-error>` with a tag and message.

```python Interpret a NETCONF reply
#! expect: GigabitEthernet1 WAN true
import xml.etree.ElementTree as ET

reply = """<rpc-reply message-id="101" xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data><interfaces xmlns="urn:ietf:params:xml:ns:yang:ietf-interfaces">
    <interface><name>GigabitEthernet1</name><description>WAN</description><enabled>true</enabled></interface>
    <interface><name>Loopback0</name><description/><enabled>true</enabled></interface>
  </interfaces></data>
</rpc-reply>"""

ns = {"if": "urn:ietf:params:xml:ns:yang:ietf-interfaces"}
root = ET.fromstring(reply)
for intf in root.findall(".//if:interface", ns):
    print(intf.find("if:name", ns).text, intf.find("if:description", ns).text, intf.find("if:enabled", ns).text)
```

? [a52-port] On which port does NETCONF over SSH listen? = 830

? [a52-candidate] Which NETCONF datastore lets you prepare changes and apply them together with a commit? = candidate

## RESTCONF

### The same models over HTTPS

**RESTCONF** gives REST-style access to the same YANG data over **HTTPS**, with **JSON** (`application/yang-data+json`) or XML. Methods map to operations: GET (read), POST (create), PUT (create or replace), PATCH (merge), DELETE.

The URL follows the model:

```text
https://<device>/restconf/data/<module>:<container>/<list>=<key>/<leaf>
https://10.0.0.1/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet0%2F0%2F1/description
```

Query the simulated routers:

```python Interpret RESTCONF results
#! lab: auto-branch
#! expect: WAN-TO-R2
import requests

AUTH = ("netadmin", "Passpath123!")
H = {"Accept": "application/yang-data+json"}
base = "https://10.0.0.1/restconf/data"

r = requests.get(f"{base}/ietf-interfaces:interfaces/interface=GigabitEthernet0%2F0%2F1", auth=AUTH, headers=H, verify=False)
print(r.status_code)
print(r.text)
intf = r.json()["ietf-interfaces:interface"]
print("Description:", intf["description"], "| enabled:", intf["enabled"])

r = requests.get(f"{base}/ietf-interfaces:interfaces/interface=Tunnel99", auth=AUTH, headers=H, verify=False)
print(r.status_code, r.json()["errors"]["error"][0]["error-tag"])
```

Interpreting results: **200** with the data (top-level key `module:node`), **204** after a successful PATCH/PUT/DELETE, **404** with an `errors` body when the path doesn't exist, **400** for invalid values. Enable on IOS XE with `restconf` and `ip http secure-server`.

? [a52-json-type] Which media type asks RESTCONF for JSON? = application/yang-data+json

? [a52-compare] Which is true of NETCONF compared with RESTCONF?
(x) NETCONF uses SSH and XML RPCs and supports a candidate datastore with commit; RESTCONF uses HTTPS methods with JSON or XML
( ) RESTCONF supports transactions across multiple devices; NETCONF doesn't
( ) NETCONF uses HTTP verbs such as GET and PATCH
( ) They use different data models

## Lesson Summary

### What to remember

- **NETCONF**: SSH **830**, XML, hello/capabilities, RPCs (`get`, `get-config`, `edit-config`, `lock`, `commit`), datastores **running/startup/candidate**, `<ok/>` or `<rpc-error>`; Python: **ncclient**.
- **RESTCONF**: HTTPS, JSON/XML (`application/yang-data+json`), GET/POST/PUT/PATCH/DELETE, URL = `/restconf/data/module:container/list=key`.
- Both use **YANG** models; read results by the model's structure and the namespaces or `module:` prefixes.

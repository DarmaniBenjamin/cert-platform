---
key: 5.3
title: Changing Configuration through an API
description: Change device configuration with PATCH and PUT requests carrying a JSON body, set Content-Type, confirm the change with a GET, and compare the API approach with SSH.
objectives: 5.3
---

## Sending Data

### PATCH with a JSON body

To change something, send its new values in the request **body**. `json=` turns a Python dictionary into JSON for you, and the `Content-Type` header says what you're sending:

```python Describe an interface over RESTCONF
#! lab: auto-branch
#! expect: 204
#! expect: MGMT-LAN
import requests

auth = ("netadmin", "Passpath123!")
headers = {"Accept": "application/yang-data+json", "Content-Type": "application/yang-data+json"}
name = "GigabitEthernet0%2F0%2F0"
url = f"https://10.0.0.2/restconf/data/ietf-interfaces:interfaces/interface={name}"

body = {"ietf-interfaces:interface": {"name": "GigabitEthernet0/0/0", "description": "MGMT-LAN"}}
response = requests.patch(url, json=body, auth=auth, headers=headers, verify=False)
print("PATCH:", response.status_code)

check = requests.get(url, auth=auth, headers=headers, verify=False)
print("Now:", check.json()["ietf-interfaces:interface"]["description"])
```

**204 No Content** means it worked; the GET confirms it. PATCH changes only the fields you send. **PUT** replaces the whole resource with what you send, so leaving a field out of a PUT can remove it: on a real device, use PATCH for small changes.

? [p53-content-type] Which header tells the server what format the request body is in? = content-type

### Enabling and disabling

`enabled` maps to `shutdown` and `no shutdown`:

```python Bring up an interface
#! lab: auto-branch
#! expect: True
import requests

auth = ("netadmin", "Passpath123!")
headers = {"Accept": "application/yang-data+json", "Content-Type": "application/yang-data+json"}
url = "https://10.0.0.1/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet0%2F0%2F2"

body = {"ietf-interfaces:interface": {"name": "GigabitEthernet0/0/2", "enabled": True, "description": "SPARE-UPLINK"}}
print(requests.patch(url, json=body, auth=auth, headers=headers, verify=False).status_code)
print(requests.get(url, auth=auth, headers=headers, verify=False).json()["ietf-interfaces:interface"]["enabled"])
```

Python's `True` becomes JSON's `true` automatically.

## API or SSH?

### Choosing the tool

| | SSH (Netmiko) | REST API (RESTCONF) |
|---|---|---|
| Data you get back | Text for people: parse it yourself | Structured JSON |
| Works on | Almost every device, old and new | Devices and controllers with an API |
| Changes | CLI commands, like typing them | Data models; validated by the device |
| Errors | `% Invalid input` in the output | Status codes and error bodies |

Use the API when the device or controller has one: the data is cleaner and errors are explicit. Use SSH for older devices, and for commands the API doesn't cover. Most automation teams use both.

? [p53-put] Why is PATCH usually safer than PUT for changing one setting?
(x) PUT replaces the whole resource, so fields you leave out can be removed
( ) PATCH is encrypted and PUT isn't
( ) PUT only works on GET requests
( ) PATCH doesn't need authentication

## Your Turn

### Rename a router

The RESTCONF path `/restconf/data/Cisco-IOS-XE-native:native/hostname` holds R2's hostname. PATCH it to `BRANCH-R2` with the body `{"Cisco-IOS-XE-native:hostname": "BRANCH-R2"}`, then GET it and print the result.

```python Change R2's hostname
#! lab: auto-branch
#! expect: BRANCH-R2
import requests

auth = ("netadmin", "Passpath123!")
headers = {"Accept": "application/yang-data+json", "Content-Type": "application/yang-data+json"}
url = "https://10.0.0.2/restconf/data/Cisco-IOS-XE-native:native/hostname"

# PATCH the new hostname, then GET it and print it

```

## Lesson Summary

### What to remember

- Send changes with `requests.patch(url, json=body, ...)` and the `Content-Type: application/yang-data+json` header.
- **204** means success with no body; confirm with a **GET**.
- **PATCH** changes the fields you send; **PUT** replaces the whole resource.
- APIs return structured data and explicit errors; SSH works everywhere. Use both.

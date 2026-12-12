---
key: 5.2
title: Reading Device Data with requests
description: Send GET requests with the requests library, add authentication and headers, check the status code, and pull interfaces and routes out of the JSON a RESTCONF API returns.
objectives: 5.2
---

## Your First API Call

### requests.get

The **requests** library is how Python talks HTTP. A GET needs the URL, and for a device, the **credentials** and the **headers** that ask for JSON:

```python Read R2's interfaces over RESTCONF
#! lab: auto-branch
#! expect: GigabitEthernet0/0/1
import requests

url = "https://10.0.0.2/restconf/data/ietf-interfaces:interfaces"
headers = {"Accept": "application/yang-data+json"}

response = requests.get(url, auth=("netadmin", "Passpath123!"), headers=headers, verify=False)

print(response.status_code)
data = response.json()
for intf in data["ietf-interfaces:interfaces"]["interface"]:
    print(intf["name"], intf["enabled"], intf["description"])
```

- `auth=("user", "password")` sends HTTP basic authentication.
- `verify=False` skips the certificate check. Lab devices use self-signed certificates; in production, keep verification on and install the device's certificate.
- `response.status_code` is the status code; `response.json()` turns the JSON body into Python dictionaries and lists.

? [p52-json] Which method of a requests response gives you the body as Python dictionaries and lists? = json | .json() | response.json() | json()

### Always check the status

A failed request still returns a response, just with a 4xx or 5xx code and an error body. Check before you use the data:

```python Check the status code
#! lab: auto-branch
#! expect: 401
import requests

url = "https://10.0.0.2/restconf/data/ietf-interfaces:interfaces"
response = requests.get(url, auth=("netadmin", "guess"), headers={"Accept": "application/yang-data+json"}, verify=False)

if response.status_code == 200:
    print("Got", len(response.json()["ietf-interfaces:interfaces"]["interface"]), "interfaces")
else:
    print("Request failed:", response.status_code, response.reason)
    print(response.text)
```

`response.ok` is `True` for any code below 400, and `response.raise_for_status()` raises an exception for errors, which suits scripts that should stop on the first failure.

## One Interface, and the Routes

### Narrow the URL

Add `/interface=<name>` to ask for one interface. The `/` characters in the name must be **URL-encoded** as `%2F`:

```python Get one interface
#! lab: auto-branch
#! expect: WAN-TO-R1
import requests

name = "GigabitEthernet0/0/1".replace("/", "%2F")
url = f"https://10.0.0.2/restconf/data/ietf-interfaces:interfaces/interface={name}"
response = requests.get(url, auth=("netadmin", "Passpath123!"), headers={"Accept": "application/yang-data+json"}, verify=False)

intf = response.json()["ietf-interfaces:interface"]
print(intf["name"], "-", intf["description"])
print("Address:", intf["ietf-ip:ipv4"]["address"][0]["ip"])
```

### The routing table as data

The routes come back as data too, no parsing of `show ip route` needed:

```python R1's routes over RESTCONF
#! lab: auto-branch
#! expect: 2.2.2.2/32
import requests

url = "https://10.0.0.1/restconf/data/ietf-routing:routing-state"
response = requests.get(url, auth=("netadmin", "Passpath123!"), headers={"Accept": "application/yang-data+json"}, verify=False)

rib = response.json()["ietf-routing:routing-state"]["routing-instance"][0]["ribs"]["rib"][0]
for route in rib["routes"]["route"]:
    if route["source-protocol"] == "O":
        print(route["destination-prefix"], "via", route["next-hop"])
```

? [p52-encode] When an interface name like GigabitEthernet0/0/1 goes into a URL, what must each / become? = %2f

## Your Turn

### List the disabled interfaces

Get R1's interfaces and print the name of every interface whose `enabled` value is `False`.

```python Disabled interfaces on R1
#! lab: auto-branch
#! expect: GigabitEthernet0/0/2
import requests

url = "https://10.0.0.1/restconf/data/ietf-interfaces:interfaces"

# GET the interfaces, then print the ones that aren't enabled

```

## Lesson Summary

### What to remember

- `requests.get(url, auth=(user, password), headers={"Accept": "application/yang-data+json"}, verify=False)`.
- Check `response.status_code` (or `response.ok`) before using `response.json()`; `response.text` shows error details.
- RESTCONF paths: `/restconf/data/ietf-interfaces:interfaces`, `/interface=<name>` with `/` encoded as `%2F`, and `ietf-routing:routing-state` for routes.
- Keep certificate verification **on** in production.

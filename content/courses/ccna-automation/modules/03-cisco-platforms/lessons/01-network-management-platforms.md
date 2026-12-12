---
key: 3.1
title: Cisco Network Management Platforms and APIs
description: What Meraki, Catalyst Center, ACI, Catalyst SD-WAN and NSO each manage, how their APIs authenticate and what they're used for, and how to recognize the workflow a script automates on each.
objectives: 3.2, 5.7
---

## Five Platforms

### Who manages what

| Platform | Manages | API | Authentication |
|---|---|---|---|
| **Meraki** | Cloud-managed switches, APs, security appliances, cameras | **Dashboard API** (REST, `api.meraki.com/api/v1`), plus webhooks | API key in `Authorization: Bearer` (or `X-Cisco-Meraki-API-Key`) |
| **Catalyst Center** (formerly DNA Center) | Campus and branch: inventory, provisioning, SD-Access, assurance | **Intent API** (northbound REST), events/webhooks, integrations | POST `/dna/system/api/v1/auth/token` with basic auth → `X-Auth-Token` |
| **ACI** (APIC) | Data center fabric: tenants, application profiles, EPGs, contracts | **REST API** on the APIC; everything is an object in the **MIT** (management information tree) | POST `/api/aaaLogin.json` → token cookie `APIC-cookie` |
| **Catalyst SD-WAN** (vManage) | WAN edge routers, overlay, policies | REST API on vManage | Session cookie (POST `j_security_check`) + XSRF token |
| **NSO** (Network Services Orchestrator) | Multi-vendor service orchestration from YANG service models | RESTCONF, NETCONF, JSON-RPC, Python | Basic auth / tokens |

Common patterns: all expose a **northbound REST API** returning JSON; controllers push configuration **southbound** to devices; many run long jobs **asynchronously** (Catalyst Center returns a task ID).

? [a31-meraki] Which platform's API authenticates with an API key and manages cloud-managed devices across organizations and networks? = meraki | cisco meraki | meraki dashboard api

? [a31-aci] In ACI, what is the tree of every configurable object called? = mit | management information tree | the mit

## Recognizing the Workflow

### Read the calls, name the job

The exam shows a script and asks what it automates. Read the **URLs** and **methods**:

```text
import requests
headers = {"Authorization": f"Bearer {API_KEY}"}
orgs = requests.get("https://api.meraki.com/api/v1/organizations", headers=headers).json()
for org in orgs:
    nets = requests.get(f"https://api.meraki.com/api/v1/organizations/{org['id']}/networks", headers=headers).json()
    for net in nets:
        print(org["name"], net["name"])
```

→ Lists every **network in every Meraki organization**: a read-only inventory.

```text
token = requests.post(f"{DNAC}/dna/system/api/v1/auth/token", auth=(USER, PW)).json()["Token"]
h = {"X-Auth-Token": token}
devices = requests.get(f"{DNAC}/dna/intent/api/v1/network-device", headers=h).json()["response"]
for d in devices:
    if d["reachabilityStatus"] != "Reachable":
        print(d["hostname"], d["managementIpAddress"])
```

→ Gets a token, lists **Catalyst Center inventory**, prints **unreachable devices**.

```text
s.post(f"{APIC}/api/aaaLogin.json", json={"aaaUser": {"attributes": {"name": u, "pwd": p}}})
s.post(f"{APIC}/api/mo/uni.json", json={"fvTenant": {"attributes": {"name": "Sales"}}})
```

→ Logs in to **APIC** and **creates a tenant** named Sales (`fvTenant` under `uni`).

? [a31-workflow] A script POSTs to /dna/system/api/v1/auth/token, then GETs /dna/intent/api/v1/network-device. What does it do first, and on which platform?
( ) Creates a tenant on ACI
(x) Authenticates to Catalyst Center to get a token, then lists the device inventory
( ) Lists Meraki organizations
( ) Pushes a template to vManage

? [a31-async] Catalyst Center answers a configuration request with 202 and a task ID. What should the script do next?
( ) Send the same request again until it returns 200
(x) Poll the task URL until the task reports it has finished
( ) Treat 202 as an error and stop
( ) Log in again to get a new token

## Lesson Summary

### What to remember

- **Meraki**: cloud, Dashboard API, API key, organizations → networks → devices.
- **Catalyst Center**: Intent API, token from `/auth/token` in `X-Auth-Token`, async tasks.
- **ACI**: APIC REST, `aaaLogin`, everything is an object in the **MIT** (tenants `fvTenant`, EPGs, contracts).
- **SD-WAN** (vManage) REST with session cookie; **NSO** orchestrates services from YANG models over NETCONF/RESTCONF.
- Identify a script's workflow from its **URLs and methods**.

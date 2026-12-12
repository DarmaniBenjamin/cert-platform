---
key: 3.3
title: Device APIs, SDKs and DevNet Resources
description: The APIs on IOS XE and NX-OS devices - NETCONF, RESTCONF, NX-API, gNMI and guest shell - what an SDK gives you over raw API calls, how to use one from its documentation, and which DevNet resource to reach for.
objectives: 3.1, 3.6, 3.7, 3.9
---

## Device-Level APIs

### IOS XE and NX-OS

| Interface | Device | Transport and format | Notes |
|---|---|---|---|
| **NETCONF** | IOS XE, NX-OS | **SSH, port 830**, XML | `netconf-yang` to enable; YANG models |
| **RESTCONF** | IOS XE | HTTPS (443), JSON or XML | `restconf` + `ip http secure-server` |
| **NX-API CLI** | NX-OS | HTTPS, JSON-RPC or JSON/XML | Send CLI commands, get structured output; `feature nxapi` |
| **NX-API REST** | NX-OS | HTTPS, JSON/XML | Object model like ACI's |
| **gNMI / gRPC** | IOS XE, NX-OS | HTTP/2, protobuf | Model-driven **streaming telemetry** and configuration |
| **Guest shell** | IOS XE, NX-OS | On-box Linux container | Run Python **on the device** |

Enabling RESTCONF and NETCONF on IOS XE:

```cli
R1(config)# username netadmin privilege 15 secret Passpath123!
R1(config)# ip http secure-server
R1(config)# restconf
R1(config)# netconf-yang
```

**Dynamic interfaces** in the exam's sense are these programmatic, model-driven interfaces as opposed to screen-scraping the CLI: structured data in, structured data out.

? [a33-netconf-port] Which TCP port does NETCONF over SSH use? = 830

? [a33-nxapi] Which NX-OS feature lets a script send CLI commands over HTTPS and get structured JSON back? = nx-api | nxapi | nx-api cli

## SDKs

### A library that wraps the API

An **SDK** (software development kit) wraps an API in functions and objects in your language, so you don't build URLs and headers yourself. It handles authentication, **pagination**, **rate-limit retries** and errors. Cisco publishes SDKs such as `meraki` (Python), `dnacentersdk`, `webexpythonsdk` (formerly webexteamssdk), `ucsmsdk` and `acitoolkit`.

```text
import meraki

dashboard = meraki.DashboardAPI(api_key=API_KEY, suppress_logging=True)
orgs = dashboard.organizations.getOrganizations()
for org in orgs:
    for net in dashboard.organizations.getOrganizationNetworks(org["id"], total_pages="all"):
        print(org["name"], "-", net["name"])
```

Compare it with the raw requests version in Lesson 3.1: the SDK builds the URLs, adds the API key, follows every page (`total_pages="all"`) and retries on 429. To write SDK code from documentation: find the **method** for the operation (named after the API endpoint, such as `getOrganizationNetworks`), check its **required parameters**, and read the **return** shape.

? [a33-sdk] Which is NOT something an SDK typically handles for you?
( ) Authentication headers
( ) Pagination
( ) Rate-limit retries
(x) Deciding which devices should be configured

## DevNet Resources

### Which one for which job

| Need | Resource |
|---|---|
| Real Cisco platforms to test against, free | **DevNet Sandbox** (always-on or reservable labs: Catalyst Center, IOS XE, NX-OS, ACI, Meraki...) |
| Example code to start from | **Code Exchange** (curated GitHub repositories) |
| Step-by-step tutorials | **Learning Labs** / tutorials |
| Ask other developers | **DevNet community forums** |
| Help with a Cisco API problem | **DevNet support** (case-based) |
| Endpoints, parameters, schemas | **API documentation** (API reference) |

? [a33-sandbox] You want to test a script against a real Catalyst Center without buying one. Which DevNet resource? = sandbox | devnet sandbox

## Lesson Summary

### What to remember

- IOS XE: **NETCONF** (SSH 830, XML), **RESTCONF** (HTTPS, JSON/XML), gNMI telemetry, guest shell. NX-OS: **NX-API** CLI/REST, NETCONF, gNMI.
- **SDKs** wrap APIs: auth, pagination, retries, errors (`meraki`, `dnacentersdk`, `webexpythonsdk`, `ucsmsdk`, `acitoolkit`).
- **DevNet**: Sandbox (labs), Code Exchange (code), Learning Labs, forums, support, API docs.

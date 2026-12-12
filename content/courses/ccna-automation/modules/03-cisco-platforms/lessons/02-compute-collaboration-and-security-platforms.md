---
key: 3.2
title: Compute, Collaboration and Security Platforms
description: The APIs of UCS Manager and Intersight, Webex and Webex devices, and Cisco's security platforms - Secure Firewall, Umbrella, Secure Endpoint, ISE and Secure Malware Analytics - and what each is used to automate.
objectives: 3.3, 3.4, 3.5
---

## Compute

### UCS Manager and Intersight

- **UCS Manager** manages Cisco UCS servers in a domain through an **XML API**; everything is a managed object in a tree, like ACI. Python SDK: `ucsmsdk`. **Service profiles** describe a server's identity and settings so hardware can be swapped and the profile reapplied.
- **Intersight** is the **cloud** (SaaS) management platform for UCS, HyperFlex and more, with a **REST API** (JSON, OpenAPI documented) authenticated by an **API key ID and a private key** that sign each request. SDKs exist for Python and PowerShell, and Terraform and Ansible can drive it.

? [a32-ucs] Which compute platform is cloud-based and uses an API key with a private key to sign requests? = intersight | cisco intersight

## Collaboration

### Webex

- **Webex REST API** (`webexapis.com/v1`): rooms (spaces), messages, memberships, people, meetings, webhooks. Authenticated with an **access token** in `Authorization: Bearer`. A **bot** has its own token, which makes it ideal for ChatOps: scripts that post alerts to a space.
- **Webex devices** (Room and Desk series) expose **xAPI**, reachable over SSH, HTTP (`/putxml`) and through the cloud, to read status and run commands such as starting a call.
- **Webex Contact Center** and **Calling** have their own APIs.

```text
requests.post("https://webexapis.com/v1/messages",
              headers={"Authorization": f"Bearer {BOT_TOKEN}"},
              json={"roomId": NOC_ROOM, "markdown": "**R1** is down"})
```

→ A bot posting an alert to a Webex space.

? [a32-webex] Which header carries the token for the Webex REST API? = authorization | authorization: bearer | authorization header

## Security

### Five platforms

| Platform | What it does | API use |
|---|---|---|
| **Secure Firewall** (FMC, FDM; formerly Firepower) | Next-generation firewall and IPS | REST APIs to manage objects, access policies, deployments (token from a generate-token POST) |
| **Umbrella** | Cloud DNS-layer security and secure web gateway | Reporting, Policies and **Enforcement** APIs: block a domain, pull reports |
| **Secure Endpoint** (formerly AMP for Endpoints) | Endpoint malware protection | Query computers and events, **isolate** an infected host, manage file lists |
| **ISE** (Identity Services Engine) | Network access control: who and what may connect, 802.1X, profiling | **ERS** API (create endpoints, groups), **pxGrid** to share context with other products |
| **Secure Malware Analytics** (formerly Threat Grid) | Sandbox: detonate suspicious files and URLs | Submit samples, get threat scores and reports |

A typical security workflow chains them: Secure Endpoint detects malware on a laptop → a script asks **ISE** to quarantine the endpoint (change its access with an ANC policy) → **Umbrella** blocks the malicious domain for everyone.

? [a32-umbrella] Which platform's Enforcement API would a script use to block a malicious domain at the DNS layer for all users? = umbrella | cisco umbrella

? [a32-ise] A script creates an endpoint group and adds MAC addresses to it for network access policy. Which platform and API?
( ) Umbrella Reporting API
(x) ISE ERS API
( ) Secure Malware Analytics
( ) Webex xAPI

## Lesson Summary

### What to remember

- **UCS Manager**: XML API, managed object tree, `ucsmsdk`. **Intersight**: SaaS, REST, API key + private key signing.
- **Webex**: REST API with Bearer token (bots for ChatOps), **xAPI** on Webex devices.
- **Secure Firewall** (policy), **Umbrella** (DNS-layer, Enforcement API), **Secure Endpoint** (isolate hosts), **ISE** (ERS, pxGrid), **Secure Malware Analytics** (sandbox).

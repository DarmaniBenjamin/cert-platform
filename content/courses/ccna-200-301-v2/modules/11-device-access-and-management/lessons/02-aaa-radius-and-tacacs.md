---
key: 11.2
title: AAA with RADIUS and TACACS+
description: Authentication, authorization and accounting, why companies move device logins to a central server, and how RADIUS and TACACS+ compare.
lab: none
labTasks: all
objectives: 4.1
---

## Authentication, Authorization, Accounting

### Three separate questions

**AAA** answers three different questions about anyone who connects to the network or to a device:

- **Authentication**: "Who are you?" Proving identity, with a username and password, a certificate or MFA.
- **Authorization**: "What are you allowed to do?" After login, which commands, networks or VLANs this person may use. A helpdesk technician might be allowed `show` commands but not `configure terminal`.
- **Accounting**: "What did you do?" A record of who logged in, when, for how long, and which commands they ran. Useful for troubleshooting ("who changed the ACL on Friday?"), audits and billing.

An easy way to keep them straight: authentication is the ID card at the door, authorization is which rooms the card opens, accounting is the visitor log.

![The three authentication factors: something you know, have and are](media/ccna-mfa.svg)

? [l112-authz] Which A of AAA decides which commands a signed-in user may run? = authorization

? [l112-acct] A log showing that user kezia ran "reload" at 14:02 comes from which part of AAA?
( ) Authentication
( ) Authorization
(x) Accounting
( ) Auditing

## Why Use a Central Server

### The problem with local accounts

Local usernames on each router work for a small office. With fifty routers and switches they become a problem: a new engineer needs fifty accounts, and when someone leaves, you have to remove them from fifty devices, and hope you didn't miss one.

With AAA, devices ask a central **AAA server** instead. Popular servers are **Cisco ISE (Identity Services Engine)**, Microsoft **NPS** for RADIUS, and open-source FreeRADIUS. Accounts live in one place, often linked to the company directory (Active Directory), so disabling a person's directory account removes their network access everywhere at once.

? [l112-why] What is the main benefit of a central AAA server over local accounts on every device?
( ) Faster packet forwarding
(x) Accounts are created and removed in one place
( ) No passwords are needed
( ) It replaces the need for SSH

## RADIUS and TACACS+

### Two protocols, different strengths

Devices talk to the AAA server with one of two protocols:

- **RADIUS** (Remote Authentication Dial-In User Service): an open standard. Uses **UDP** (ports **1812** for authentication and **1813** for accounting). It **encrypts only the password** in the request. It combines authentication and authorization in one step. It's the usual choice for **network access**: Wi-Fi with 802.1X, VPN users, wired port authentication.
- **TACACS+** (Terminal Access Controller Access-Control System Plus): developed by Cisco. Uses **TCP port 49**. It **encrypts the whole packet body**. It separates authentication, authorization and accounting, so it can authorise **each command** an administrator types. It's the usual choice for **device administration**: engineers logging in to routers and switches.

> Note: A handy memory trick: TACACS+ is for **T**yping commands on devices; RADIUS is for users **R**eaching the network.

![An admin authenticated through a router by an AAA server, and RADIUS compared with TACACS+](media/ccna-aaa.svg)

? [l112-tacacs-port] Which protocol and port does TACACS+ use? = tcp 49 | tcp port 49

? [l112-radius-enc] How much of a RADIUS request is encrypted?
(x) Only the password
( ) The whole packet body
( ) Nothing at all
( ) Only the username

? [l112-percmd] Which protocol can authorise each individual command an administrator types?
( ) RADIUS
(x) TACACS+
( ) SNMPv2c
( ) Syslog

### A look at the configuration

You won't be asked to type a full AAA configuration on the CCNA, but it helps to recognise one:

```cli
R1(config)# aaa new-model
R1(config)# tacacs server ISE1
R1(config-server-tacacs)# address ipv4 10.10.10.5
R1(config-server-tacacs)# key Sh4red-Key
R1(config-server-tacacs)# exit
R1(config)# aaa authentication login default group tacacs+ local
R1(config)# aaa authorization exec default group tacacs+ local
R1(config)# aaa accounting commands 15 default start-stop group tacacs+
```

- `aaa new-model` turns AAA on. From then on, logins follow the AAA method lists.
- `group tacacs+ local` means: ask the TACACS+ server, and only if it **can't be reached**, fall back to local accounts. Always keep a local fallback account so you can still get in when the server is down.
- The **shared key** must match on the device and the server.

? [l112-fallback] In "aaa authentication login default group tacacs+ local", when is the local database used?
( ) Always, before the server
(x) Only when the TACACS+ server can't be reached
( ) Only for console logins
( ) When the password is wrong on the server

## Port-Based Access with 802.1X

### Authenticating devices at the port

**802.1X** applies AAA to the network edge. A device plugging into a switch port or joining Wi-Fi (the **supplicant**) must authenticate before the port lets its traffic through. The switch or wireless controller (the **authenticator**) relays the credentials, using **EAP**, to a RADIUS server (the **authentication server**), which says yes or no and can even pick the VLAN. Until then the port only passes 802.1X traffic.

? [l112-supplicant] In 802.1X, what is the device that wants to join the network called? = supplicant | the supplicant

## Lesson Summary

### What to remember

- **Authentication** (who), **authorization** (what you may do), **accounting** (what you did).
- Central AAA servers (ISE, NPS) mean one place to add and remove accounts; keep a **local fallback**.
- **RADIUS**: open, UDP 1812/1813, encrypts only the password, best for network access.
- **TACACS+**: Cisco, TCP 49, encrypts the whole body, per-command authorization, best for device admin.
- **802.1X**: supplicant → authenticator → RADIUS authentication server.

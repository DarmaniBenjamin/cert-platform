---
key: 4.1
title: BGP Fundamentals
description: Why the internet routes with BGP, autonomous systems and AS numbers, eBGP and iBGP, how sessions form over TCP 179, the neighbour states and BGP's loop prevention.
lab: none
objectives: 3.2.c
---

## Routing Between Organisations

### Why not OSPF?

OSPF and EIGRP are **interior gateway protocols (IGPs)**: they find the fastest path inside one organisation, where every router is trusted. Between organisations the questions are different:

- The internet has about a million IPv4 prefixes; no IGP can flood that.
- Each organisation wants to decide which traffic it accepts and sends, and to whom. Business **policy** matters more than link speed.
- No organisation will trust another one's metrics.

**BGP (Border Gateway Protocol, version 4)** is the **exterior gateway protocol** of the internet. It is a **path vector** protocol: every route carries the list of autonomous systems it has crossed, and routers choose routes with a long list of **attributes** that administrators can change to express policy.

## Autonomous Systems

### AS numbers

An **autonomous system (AS)** is a network under one administration with one routing policy, identified by an **AS number (ASN)**:

- 16-bit ASNs: 1 to 65535. **64512–65534 are private** (like RFC 1918 addresses: fine inside your network or towards your ISP, never on the internet).
- 32-bit ASNs: up to 4294967295; **4200000000–4294967294 are private**.
- Public ASNs are assigned by the regional internet registries (ARIN, RIPE NCC, APNIC, LACNIC, AFRINIC).

### eBGP and iBGP

- **eBGP:** between routers in **different** ASs. Usually directly connected (by default eBGP packets have a TTL of 1). Administrative distance **20**.
- **iBGP:** between routers in the **same** AS, to carry external routes across it. Often between loopbacks, several hops apart, with an IGP providing reachability. Administrative distance **200**.

An enterprise uses BGP when it connects to **two or more ISPs** (multihoming) and wants to control which link its traffic uses, or to receive full or partial internet routes. With a single ISP, a static default route is usually enough.

? [l41-private] Which AS number is private?
( ) 3356
( ) 15169
(x) 65010
( ) 701

? [l41-ad] What is the administrative distance of eBGP routes? = 20

## BGP Sessions

### TCP port 179

BGP doesn't discover neighbours. Each neighbour is configured by hand, and the two routers open a **TCP session on port 179**. TCP handles reliability, so BGP can send updates only when something changes.

BGP messages:

- **OPEN:** starts the session. Carries the sender's **AS number**, hold time and **router ID**. If the AS number isn't what the neighbour expects, the session is refused.
- **KEEPALIVE:** every 60 seconds by default; the **hold time** is 180 seconds.
- **UPDATE:** advertises new paths (with their attributes) and withdraws old ones.
- **NOTIFICATION:** reports an error and closes the session.

### Neighbour states

- **Idle:** not trying, or waiting to retry after an error.
- **Connect:** TCP connection in progress.
- **Active:** the TCP connection failed and the router is **actively retrying**. Despite the name, Active is a bad sign: no session.
- **OpenSent / OpenConfirm:** OPEN messages exchanged and being checked.
- **Established:** the session is up and updates are exchanged.

In show ip bgp summary, an established neighbour shows a **prefix count** in the last column; any other neighbour shows its state.

? [l41-port] Which TCP port does BGP use? = 179

? [l41-active] A neighbour shows Active in show ip bgp summary. What does that mean?
( ) The session is up and exchanging routes
(x) The router is trying to open the TCP session but it hasn't succeeded
( ) The neighbour is the active router of an HSRP group
( ) The neighbour is sending updates right now

## Loop Prevention

### The AS path and split horizon

- **eBGP:** each router adds its own ASN to the front of the **AS_PATH** when it sends a route to an eBGP neighbour. A router **rejects any route whose AS_PATH already contains its own ASN**. That is BGP's loop prevention.
- **iBGP:** the AS_PATH doesn't change inside an AS, so it can't detect loops there. Instead, a route learned from an iBGP neighbour is **not passed to another iBGP neighbour** (iBGP split horizon). That is why iBGP needs a **full mesh** of sessions, or **route reflectors** in larger networks.
- **Next hop:** an eBGP router sets the next hop to its own address. An iBGP router passes the next hop **unchanged**, so routers inside the AS must be able to reach the external next hop; neighbor *x* next-hop-self on the edge router is the usual fix.

? [l41-loop] R1 in AS 65001 receives a route with AS path 65002 65001 65004. What does R1 do?
( ) Installs it with a longer path
(x) Rejects it, because its own AS is already in the path
( ) Forwards it only to iBGP neighbours
( ) Removes 65001 and installs it

## Summary

### What to remember

- BGP is a **path vector** EGP, chosen for policy and scale; sessions use **TCP 179**.
- Private ASNs: **64512–65534** (and 4200000000–4294967294).
- **eBGP** (different AS, AD 20, usually directly connected) and **iBGP** (same AS, AD 200).
- Messages: OPEN, KEEPALIVE (60 s, hold 180 s), UPDATE, NOTIFICATION. Only **Established** means up; **Active** means it isn't.
- Loops: an AS in its own AS_PATH rejects the route; iBGP doesn't readvertise iBGP-learned routes.

---
key: 3.1
title: How a Router Chooses a Route
description: Longest prefix match, administrative distance and metrics, the three decisions that put one route in the routing table and send a packet out, plus equal-cost load balancing.
lab: none
objectives: 3.2.a
---

## Three Decisions, in Order

### Building the table and using it

A router makes two separate kinds of decision, at two different times:

- **When it builds the routing table:** a router may learn the same prefix from several sources (a static route, OSPF, EIGRP, BGP). Only one source wins, chosen by **administrative distance**. If one protocol offers several paths to that prefix, the protocol's **metric** picks the best one.
- **When it forwards a packet:** the router looks for the routes that contain the destination address and uses the most specific one, the **longest prefix match**. Administrative distance and metrics play no part at this point.

Mixing the two up is the most common routing mistake on the exam. A static route with administrative distance 1 for 10.0.0.0/8 does **not** beat an OSPF route for 10.1.1.0/24: they are different prefixes, so both go in the table, and a packet to 10.1.1.5 uses the /24.

? [l31-lpm] A router has 10.0.0.0/8 via a static route (AD 1) and 10.1.1.0/24 via OSPF (AD 110). Which route does a packet to 10.1.1.5 use?
( ) The static route, because its administrative distance is lower
(x) The OSPF route, because it is the longest prefix match
( ) Both, with load balancing
( ) Neither, because the routes conflict

## Administrative Distance

### Trusting one source over another

**Administrative distance (AD)** is how much the router trusts a source of routing information. Lower is better. When two sources offer the **same prefix with the same length**, the lower AD goes in the routing table.

- Connected interface: **0**
- Static route: **1**
- eBGP: **20**
- EIGRP (internal): **90**
- OSPF: **110**
- IS-IS: **115**
- RIP: **120**
- EIGRP external: **170**
- iBGP: **200**
- Default route learned with DHCP: **254**
- Unknown or unusable: **255** (never installed)

The AD is the first number in brackets in the routing table:

```cli
R1# show ip route 192.168.4.0
Routing entry for 192.168.4.0/24
  Known via "ospf 1", distance 110, metric 3, type inter area
  Routing Descriptor Blocks:
  * 10.0.12.2, via GigabitEthernet0/1
      Route metric is 3, traffic share count is 1
```

You can change a static route's distance to make it a **floating static route**: ip route 0.0.0.0 0.0.0.0 203.0.113.1 **130** stays out of the table while OSPF supplies a default route (AD 110) and appears only when the OSPF route disappears.

? [l31-ebgp] What is the default administrative distance of eBGP? = 20

? [l31-float] An OSPF route (AD 110) and a static route with distance 130 exist for the same prefix. Which is installed?
(x) The OSPF route
( ) The static route, because static routes are always preferred
( ) Both
( ) The one with the lower metric

## Metrics

### Choosing between paths of one protocol

Each routing protocol has its own **metric**, and metrics are only compared **within** a protocol. There is no meaningful comparison between an OSPF cost of 20 and an EIGRP metric of 3072.

- **OSPF:** cost, by default reference bandwidth (100 Mb/s) divided by interface bandwidth, added up along the path.
- **EIGRP:** a composite metric based on the slowest bandwidth and the total delay along the path.
- **RIP:** hop count (maximum 15).
- **BGP:** no single metric; a list of path attributes compared in order (module 4).

The metric is the second number in brackets: [110/**3**] is an OSPF route with cost 3.

> Note: With the default reference bandwidth, every interface of 100 Mb/s or faster has an OSPF cost of 1, so OSPF can't tell FastEthernet from 10 Gigabit Ethernet. Set auto-cost reference-bandwidth (for example 100000 for 100 Gb/s) on **every** OSPF router in the domain.

## Load Balancing

### Equal-cost multipath

If a protocol finds several paths with the **same best metric**, it installs all of them (up to maximum-paths, 4 by default for OSPF and EIGRP on IOS) and the router spreads traffic across them. This is **equal-cost multipath (ECMP)**. CEF normally load-balances **per flow** (per source/destination pair), so packets of one conversation take the same path and arrive in order.

EIGRP can also do **unequal-cost** load balancing with the variance command: paths whose metric is within *variance* times the best metric are also used, as long as they meet EIGRP's loop-free feasibility condition. OSPF can only do equal-cost load balancing.

? [l31-ecmp] Which protocol can load-balance over paths with different metrics?
( ) OSPF
(x) EIGRP, with the variance command
( ) RIP
( ) Both OSPF and EIGRP by default

## Summary

### What to remember

- Forwarding uses the **longest prefix match**; AD and metric only matter when the table is built.
- **AD** chooses between sources for the same prefix: connected 0, static 1, eBGP 20, EIGRP 90, OSPF 110, RIP 120, iBGP 200.
- **Metrics** choose between paths of one protocol and can't be compared across protocols.
- **ECMP** installs equal-cost paths (4 by default); only EIGRP does unequal-cost load balancing (variance).

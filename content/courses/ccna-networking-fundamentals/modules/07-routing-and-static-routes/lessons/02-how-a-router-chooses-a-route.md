---
key: 7.2
title: How a Router Chooses a Route
description: The three rules a router applies, in order, to pick a route: longest prefix match, then administrative distance, then metric.
lab: none
labTasks: all
objectives: 3.2, 3.2.a, 3.2.b, 3.2.c
---

## Rule 1: Longest Prefix Match

### The most specific route wins

When a packet arrives, the router compares its destination address with every route in the table. Several routes may match. The router always uses the one with the **longest prefix**, the most specific match, regardless of where the routes came from.

Suppose the table holds:

```text
S     0.0.0.0/0        via 203.0.113.1
O     10.0.0.0/8       via 10.0.12.2
S     10.1.0.0/16      via 10.0.13.3
O     10.1.1.0/24      via 10.0.12.2
C     10.1.1.64/26     directly connected, GigabitEthernet0/2
```

Where does each packet go?

- To **10.1.1.70**: it matches /0, /8, /16, /24 and /26 (10.1.1.64–127). The **/26** is longest, so it goes out G0/2.
- To **10.1.1.20**: matches /0, /8, /16 and /24, but not the /26. The **/24** wins: via 10.0.12.2.
- To **10.1.9.9**: matches /0, /8 and /16. The **/16** wins: via 10.0.13.3.
- To **10.200.0.1**: matches /0 and /8: via 10.0.12.2.
- To **8.8.8.8**: only the default route matches: via 203.0.113.1.

To check a match quickly, work out the address range each route covers (a subnetting skill from Module 2), or compare the binary bits up to the prefix length.

? [l72-lpm1] Using the table above, which route is used for 10.1.1.100?
( ) 10.1.1.0/24
(x) 10.1.1.64/26
( ) 10.1.0.0/16
( ) 0.0.0.0/0

? [l72-lpm2] Using the table above, what is the next hop for 10.1.200.5? = 10.0.13.3

? [l72-lpm3] Using the table above, which route is used for 172.16.1.1? = 0.0.0.0/0 | the default route | default route

### Practice: is it in the subnet?

[drill same-subnet 5]

### Practice: read the routing table

Exam questions show a `show ip route` output with overlapping routes from different protocols. Ignore the [AD/metric] values: they only break ties between routes for the **same** prefix. Find every route that contains the destination and pick the longest prefix. Watch for destinations just past the end of the most specific route.

[drill longest-match 5]

## Rule 2: Administrative Distance

### When two sources offer the same prefix

Longest-prefix match decides between **different** prefixes. But a router can learn exactly the **same** prefix from two sources, for example a static route and OSPF both offering 192.168.2.0/24. Only one can go in the routing table, and the router picks the source with the **lower administrative distance**:

- Connected: **0**
- Static: **1**
- eBGP: **20**
- EIGRP (internal): **90**
- OSPF: **110**
- IS-IS: **115**
- RIP: **120**
- EIGRP (external): **170**
- iBGP: **200**
- DHCP-learned default route: **254**
- Unusable: **255** (never installed)

So a static route to 192.168.2.0/24 beats the OSPF route to the same prefix. The losing route isn't forgotten: if the static route's next hop becomes unreachable, the OSPF route is installed instead. That is exactly how a **floating static route** works, in reverse (Lesson 7.4).

> Note: Administrative distance only compares routes to the **same** prefix and length. A /24 learned by RIP (AD 120) still beats a /16 static route (AD 1) for addresses inside the /24, because rule 1 comes first.

? [l72-ospf-ad] What is the default administrative distance of OSPF? = 110

? [l72-static-ad] What is the administrative distance of a static route? = 1

? [l72-ad-pick] A router learns 172.16.0.0/16 from EIGRP and from OSPF. Which route is installed?
(x) EIGRP, because its AD of 90 is lower than OSPF's 110
( ) OSPF, because it is a link-state protocol
( ) Both, load-balanced
( ) Whichever has the lower metric

? [l72-rule-order] A router has 10.0.0.0/8 from RIP and 10.5.0.0/16 as a static route. A packet arrives for 10.5.1.1. Which route is used?
( ) The RIP route, because it was learned first
(x) The static /16, because it is the longest prefix match
( ) The RIP route, because RIP routes are preferred
( ) Neither; the packet is dropped

## Rule 3: Metric

### Choosing between paths of one protocol

A single routing protocol may find several paths to the same prefix. It chooses using its **metric**:

- OSPF: **cost**, based on interface bandwidth; the lowest total cost wins.
- EIGRP: a composite of bandwidth and delay.
- RIP: hop count.

Metrics from different protocols can't be compared (that's what AD is for). If two paths have exactly the **same** metric, the router installs both and **load-balances** across them (equal-cost multipath, ECMP). OSPF installs up to 4 equal paths by default.

? [l72-ecmp] An OSPF router finds two paths to the same prefix, both with cost 20. What does it do?
( ) Uses the path learned first
( ) Uses the path with the lower router ID
(x) Installs both and load-balances
( ) Installs neither

## Putting It Together

### The decision, in order

For every packet, the router:

- finds all routes that **match** the destination;
- uses the **longest prefix** among them.

When building the table, before any packet arrives, it chose each prefix's entry by:

- the **lowest administrative distance** among sources offering that prefix;
- the **lowest metric** within that source, with ties load-balanced.

![Route selection in order: longest prefix match, then administrative distance, then metric](media/ccna-route-decision.svg)

## Lesson Summary

### What to remember

- **Longest prefix match** first: the most specific matching route always wins.
- **Administrative distance** chooses between sources for the **same** prefix: connected 0, static 1, eBGP 20, EIGRP 90, OSPF 110, RIP 120, iBGP 200.
- **Metric** chooses between paths from the **same** protocol; equal metrics are load-balanced.
- A route that loses on AD stays in reserve and is installed if the winner disappears.

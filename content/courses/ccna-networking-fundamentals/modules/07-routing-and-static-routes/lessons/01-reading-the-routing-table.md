---
key: 7.1
title: Reading the Routing Table
description: Every part of a Cisco routing table entry, from the route source code and prefix to the next hop, administrative distance, metric and the gateway of last resort.
lab: none
labTasks: all
objectives: 3.1, 3.1.a, 3.1.b, 3.1.c, 3.1.d, 3.1.e, 3.1.f, 3.1.g
---

## What a Router Knows

### Three sources of routes

A router forwards packets using its **routing table**, a list of destination networks and how to reach each one. Routes come from three sources:

- **Directly connected**: every interface that is up with an IP address adds its own subnet (code **C**) and its own address as a /32 **local** route (code **L**).
- **Static**: routes an administrator typed in (code **S**).
- **Dynamic**: routes learned from a routing protocol such as OSPF (code **O**), EIGRP (**D**) or BGP (**B**).

Here is R1's table from the OSPF lab you'll build in Module 8:

```cli
R1# show ip route
Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area
       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2
       E1 - OSPF external type 1, E2 - OSPF external type 2, E - EGP
       i - IS-IS, L1 - IS-IS level-1, L2 - IS-IS level-2, ia - IS-IS inter area
       * - candidate default, U - per-user static route, o - ODR
       P - periodic downloaded static route

Gateway of last resort is 10.0.12.2 to network 0.0.0.0

O*E2  0.0.0.0/0 [110/1] via 10.0.12.2, 00:01:12, GigabitEthernet0/1
      10.0.0.0/8 is variably subnetted, 3 subnets, 2 masks
C        10.0.12.0/30 is directly connected, GigabitEthernet0/1
L        10.0.12.1/32 is directly connected, GigabitEthernet0/1
O        10.0.23.0/30 [110/2] via 10.0.12.2, 00:02:34, GigabitEthernet0/1
      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks
C        192.168.1.0/24 is directly connected, GigabitEthernet0/0
L        192.168.1.1/32 is directly connected, GigabitEthernet0/0
O     192.168.3.0/24 [110/3] via 10.0.12.2, 00:03:39, GigabitEthernet0/1
```

? [l71-local] What does an L (local) route in the routing table represent?
( ) A route learned from a neighbour on the LAN
(x) The router's own interface address, as a /32
( ) A route with a low administrative distance
( ) The default route

## Anatomy of a Route

### One line, seven parts

Take this entry apart:

```text
O        10.0.23.0/30 [110/2] via 10.0.12.2, 00:02:34, GigabitEthernet0/1
|        |         |   |   |      |           |           |
code     prefix  mask  AD metric  next hop    age         exit interface
```

- **Route source code**: how the route was learned. `O` = OSPF; `C` connected; `S` static; `D` EIGRP; `*` marks a candidate default route; `E2`, `IA` and so on add detail about OSPF route types.
- **Prefix**: the destination network address, 10.0.23.0.
- **Network mask**: the prefix length, /30. Together they define the range of destinations the route covers.
- **Administrative distance (AD)**: the first number in brackets, 110. How trustworthy the **source** is; lower is better.
- **Metric**: the second number, 2. The **cost** of the path according to the routing protocol; lower is better. For OSPF it is the sum of the interface costs.
- **Next hop**: `via 10.0.12.2`, the neighbouring router to send packets to.
- **Age**: how long ago the route was learned.
- **Outgoing interface**: GigabitEthernet0/1.

Connected routes have no brackets, because their AD is 0. Static routes show `[1/0]`.

The grey "parent" lines such as `10.0.0.0/8 is variably subnetted, 3 subnets, 2 masks` are headings grouping routes from the same classful network; they aren't routes themselves.

![One OSPF route from show ip route labelled part by part, with the common route source codes](media/ccna-route-anatomy.svg)

? [l71-ad] In the route [110/2], which number is the administrative distance? = 110

? [l71-metric] In the route [110/2], what does the 2 represent?
( ) The administrative distance
(x) The metric
( ) The number of hops to the next hop
( ) The prefix length

? [l71-nexthop] In "O 10.0.23.0/30 [110/2] via 10.0.12.2", what is 10.0.12.2? = the next hop | next hop | next-hop

## The Gateway of Last Resort

### Where everything else goes

A **default route**, 0.0.0.0/0, matches every destination, so the router uses it for any packet that has no more specific route. When a default route is in the table, IOS shows it at the top:

```cli
Gateway of last resort is 10.0.12.2 to network 0.0.0.0
```

and marks the route itself with an asterisk: `O*E2 0.0.0.0/0` (learned from OSPF) or `S* 0.0.0.0/0` (static). Without one, IOS shows `Gateway of last resort is not set`, and the router **drops** packets for unknown destinations and sends an ICMP unreachable back.

Edge routers usually have a default route towards the internet, and branch routers a default route towards head office.

? [l71-glr] What does "Gateway of last resort is not set" mean?
( ) The router has no connected routes
(x) There is no default route, so packets to unknown networks are dropped
( ) The default route is down
( ) OSPF is not running

? [l71-default] Which prefix and mask make up a default route? = 0.0.0.0/0 | 0.0.0.0 0.0.0.0

## Filtering the Output

### Useful variations

- `show ip route connected`, `show ip route static`, `show ip route ospf`: only one source.
- `show ip route 10.0.23.5`: which route the router would use for that address, and why.
- `show ipv6 route`: the IPv6 table, with the same structure.

## Lesson Summary

### What to remember

- Route sources: **C** connected, **L** local (/32 interface address), **S** static, **O** OSPF, **D** EIGRP, **B** BGP; `*` = candidate default.
- Each route shows **prefix/mask**, **[AD/metric]**, **next hop**, age and **outgoing interface**.
- **AD** = trust in the source (lower wins); **metric** = path cost within one protocol (lower wins).
- **Gateway of last resort** = the default route (0.0.0.0/0); without one, unknown destinations are dropped.

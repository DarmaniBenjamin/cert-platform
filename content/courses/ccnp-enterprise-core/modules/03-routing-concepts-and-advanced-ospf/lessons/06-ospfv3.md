---
key: 3.6
title: OSPFv3 for IPv6
description: What changes from OSPFv2 to OSPFv3 (per-link operation, link-local next hops, a 32-bit router ID, new LSAs), the interface-based configuration, and a two-area lab with IPv6-only routers.
lab: ospfv3
labTasks: all
objectives: 3.2.b
labObjectives:
- Enable OSPFv3 with ipv6 router ospf and per-interface ipv6 ospf area commands
- Set a router ID by hand on a router without IPv4 addresses
- Build a two-area OSPFv3 network with an ABR
- Make LAN interfaces passive
- Read OI routes with link-local next hops in the IPv6 routing table
---

## What Stays the Same

### Same algorithm, same areas

OSPFv3 (RFC 5340) is OSPF for IPv6. Most of what you know carries over:

- SPF, areas and area 0 as the backbone, ABRs and ASBRs, stub and NSSA areas.
- Hello and dead timers, DR/BDR election on broadcast links, the network types, passive interfaces.
- A **32-bit router ID**, written like an IPv4 address.
- Administrative distance 110.

## What Changes

### OSPFv3 runs per link

- **Per link, not per subnet:** OSPFv3 runs on the link and doesn't care which prefixes are on it. Two routers with different global prefixes on a link can still be neighbours.
- **Link-local addresses** are the source of OSPFv3 packets and the **next hop** of OSPFv3 routes.
- **Multicast:** FF02::5 (all OSPF routers) and FF02::6 (DR and BDR), the IPv6 versions of 224.0.0.5 and 224.0.0.6.
- **Configured on interfaces:** there are no network statements. ipv6 ospf *pid* area *area* on each interface.
- **Router ID:** OSPFv3 takes it from an IPv4 address if the router has one. An **IPv6-only router can't pick one**, so OSPFv3 won't run until you set router-id.
- **New LSAs:** addressing is removed from router and network LSAs. Prefixes travel in the new **type 9 intra-area-prefix** LSA, and the **type 8 link** LSA carries a router's link-local address and prefixes on one link. Type 3 is called **inter-area-prefix** and type 4 **inter-area-router**.
- **Authentication** uses IPsec instead of OSPF's own authentication fields.

? [l36-nh] What address do OSPFv3 routes use as the next hop?
( ) The neighbour's global unicast address
(x) The neighbour's link-local address
( ) The neighbour's router ID
( ) FF02::5

? [l36-mcast] Which multicast address do OSPFv3 routers use for hellos? = FF02::5

## Configuration

### Traditional OSPFv3

```cli
R2(config)# ipv6 unicast-routing
R2(config)# ipv6 router ospf 1
R2(config-rtr)# router-id 2.2.2.2
R2(config-rtr)# passive-interface gigabitethernet0/0/2
R2(config-rtr)# exit
R2(config)# interface gigabitethernet0/0/0
R2(config-if)# ipv6 ospf 1 area 0
```

- ipv6 unicast-routing must be on first; without it the router says **% IPv6 routing not enabled**.
- ipv6 ospf 1 area 0 on an interface creates the process if it doesn't exist yet.
- The interface needs IPv6 enabled (any IPv6 address, or ipv6 enable for just a link-local).

> Note: IOS XE also has the newer **address-family** syntax: router ospfv3 1, then address-family ipv6 unicast (and optionally address-family ipv4 unicast, so one OSPFv3 process can route IPv4 too). On the interface it is ospfv3 1 ipv6 area 0. The concepts are identical; the exam may show either form.

### Verification

- show ipv6 ospf neighbor: neighbours by router ID, with the **interface ID** instead of an address.
- show ipv6 ospf interface brief: areas, costs and states per interface.
- show ipv6 route ospf: **O** for intra-area and **OI** for inter-area routes.
- show ipv6 ospf: router ID, areas, and whether the router is an ABR.

? [l36-rid] An OSPFv3 router has only IPv6 addresses. What must you do before the process runs?
(x) Configure a router ID with the router-id command
( ) Add a network statement
( ) Configure an IPv6 loopback
( ) Nothing, it uses its link-local address

## The Lab

### The network

R1 – R2 – R3 in a line. R1 has a LAN (2001:db8:acad:1::/64) with PC1 and already runs OSPFv3 in area 0. R2 will be the ABR between area 0 (towards R1) and area 1 (towards R3). R3 has the LAN 2001:db8:acad:3::/64 with PC3. Each router uses an easy link-local address: FE80::1, FE80::2 and FE80::3. R2 and R3 have no IPv4 addresses at all.

### R2's router ID

```cli
R2(config)# ipv6 router ospf 1
%OSPFv3-4-NORTRID: OSPFv3 process 1 could not pick a router-id,
please configure manually
R2(config-rtr)# router-id 2.2.2.2
```

[task 1]

### The area 0 adjacency

```cli
R2(config)# interface gigabitethernet0/0/0
R2(config-if)# ipv6 ospf 1 area 0
R2(config-if)# do show ipv6 ospf neighbor

            OSPFv3 Router with ID (2.2.2.2) (Process ID 1)

Neighbor ID     Pri   State           Dead Time   Interface ID    Interface
1.1.1.1           1   FULL/BDR        00:00:35    2               GigabitEthernet0/0/0
```

[task 2]

### R3 in area 1

R3 doesn't route IPv6 yet, so start with ipv6 unicast-routing. Then start the process with router-id 3.3.3.3 and put both interfaces in area 1. Put R2's G0/0/1 in area 1 too.

[task 3]

### Passive LANs

[task 4]

### The routes

```cli
R1# show ipv6 route ospf
OI  2001:DB8:ACAD:3::/64 [110/3]
     via FE80::2, GigabitEthernet0/1
OI  2001:DB8:ACAD:23::/64 [110/2]
     via FE80::2, GigabitEthernet0/1
```

Both routes come from area 1 through the ABR, so they are **OI**, and the next hop is R2's link-local address. PC3 configured its address with SLAAC as soon as R3 started routing IPv6: find it with ipconfig on PC3 and ping it from PC1.

[task 5]

## Summary

### What to remember

- OSPFv3 keeps OSPF's areas, SPF, timers and DR election, but runs **per link**, uses **link-local** addresses as sources and next hops, and is enabled **per interface** (ipv6 ospf 1 area 0).
- It needs ipv6 unicast-routing and a 32-bit **router ID**, set by hand on IPv6-only routers.
- Hellos go to **FF02::5**; DR/BDR use FF02::6.
- New LSAs: type 8 (link) and type 9 (intra-area-prefix); routes show as O and OI.

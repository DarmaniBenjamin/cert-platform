---
key: 10.1
title: How OSPF Works
description: Link-state routing, OSPF router IDs, hello packets and timers, the neighbour states that lead to a full adjacency, LSAs, areas and the SPF cost.
lab: none
labTasks: all
objectives: 3.3, 3.3.a, 3.3.d
---

## Dynamic Routing

### Why not just static routes?

Static routes don't react to failures and must be typed on every router. **Dynamic routing protocols** let routers tell each other about networks, find the best paths, and recalculate automatically when something changes.

Routing protocols fall into two families:

- **Distance vector** (RIP, and EIGRP as an advanced form): each router tells its neighbours what it knows, "routing by rumour". A router never sees the whole topology.
- **Link state** (OSPF, IS-IS): every router floods a description of its own links to **every** router in the area. Each builds an identical **map** of the network, the **LSDB** (link-state database), and runs the **SPF** (shortest path first, Dijkstra) algorithm on it to calculate the best path to every destination.

**OSPF (Open Shortest Path First)** version 2 is the open-standard link-state protocol for IPv4, and the one the CCNA covers in depth. OSPFv3 does the same job for IPv6.

? [l101-linkstate] What does a link-state router build from the information it receives? = lsdb | link-state database | a map of the network | topology table

? [l101-spf] Which algorithm does OSPF run on its database to find the best paths?
( ) Bellman-Ford
(x) Dijkstra's shortest path first
( ) DUAL
( ) Spanning tree

## The Router ID

### Every OSPF router needs a name

Each OSPF router is identified by a 32-bit **router ID (RID)**, written like an IPv4 address. It is chosen once, when the OSPF process starts, in this order:

- The **router-id** command, if configured: `router-id 1.1.1.1`.
- Otherwise the **highest IP address on a loopback** interface that is up.
- Otherwise the **highest IP address on any active interface**.

Best practice is to set it with `router-id`. Changing it later doesn't take effect until you reset the process with `clear ip ospf process` (or reload), because a router can't change its name while neighbours know it by the old one.

Two routers with the **same** router ID can't form an adjacency, and duplicate RIDs in an area cause routing chaos.

? [l101-rid-order] A router has no router-id command. Its loopback is 10.0.0.9 and its highest physical interface is 192.168.5.1. What is its router ID? = 10.0.0.9

? [l101-rid-change] After changing router-id on a running router, what must you do for it to take effect?
( ) Nothing, it changes immediately
(x) Reset the process with clear ip ospf process
( ) Shut down every interface
( ) Change the area number

## Neighbours and Adjacencies

### Hello packets

OSPF routers discover each other by sending **hello** packets out of each OSPF interface to the multicast address **224.0.0.5** (all OSPF routers), every **10 seconds** on Ethernet. If no hello is heard for the **dead interval** (**40 seconds**, four hellos), the neighbour is declared down.

Two routers become neighbours only if these match in their hellos:

- **area ID**;
- **subnet** and **mask** of the link;
- **hello and dead timers**;
- **authentication** settings, if used;
- **stub area** flags.

And their **router IDs must be different**. The interfaces' MTU must also match for the adjacency to finish. A mismatch in any of these is the most common reason OSPF neighbours don't appear.

### Neighbour states

On the way to a full adjacency, a neighbour moves through these states:

- **Down**: nothing heard.
- **Init**: a hello was received, but it doesn't list my router ID yet.
- **2-Way**: each router sees itself in the other's hello. On Ethernet, the DR/BDR election happens here (Lesson 10.3). Two DROTHERs stay in 2-Way, which is normal.
- **ExStart** and **Exchange**: the routers agree who leads, then describe their databases to each other with DBD packets.
- **Loading**: each requests (LSR) the LSAs it's missing, and receives them (LSU).
- **Full**: the databases are identical. The adjacency is complete.

`show ip ospf neighbor` shows the state, for example `FULL/DR` or `2WAY/DROTHER`.

![OSPF neighbor states from Down to Full, and the settings that must match](media/ccna-ospf-states.svg)

? [l101-hello] What is the default OSPF hello interval on Ethernet, in seconds? = 10 | 10 seconds

? [l101-dead] What is the default OSPF dead interval on Ethernet, in seconds? = 40 | 40 seconds

? [l101-mismatch] Which mismatch prevents two routers from becoming OSPF neighbours?
( ) Different router priorities
( ) Different process IDs
(x) Different hello timers
( ) Different interface costs

? [l101-pid] Must the OSPF process ID match between neighbours? = no

## LSAs, Areas and Cost

### Link-state advertisements

The database is made of **LSAs** (link-state advertisements). The ones to know:

- **Type 1 (router LSA)**: each router describes its own links. Every router creates one.
- **Type 2 (network LSA)**: the DR describes a multi-access segment and the routers on it.
- **Type 3 (summary LSA)**: an ABR advertises networks from one area into another.

### Areas

Large OSPF networks are split into **areas** to keep each router's database small. **Area 0** is the **backbone**, and every other area must connect to it. A router with interfaces in two areas is an **ABR** (area border router). The CCNA exam topics cover **single-area OSPF**: everything in area 0.

### Cost

OSPF's metric is **cost**, calculated per interface as **reference bandwidth ÷ interface bandwidth**. The default reference bandwidth is **100 Mb/s**:

- 10 Mb/s Ethernet: 100 ÷ 10 = **10**
- FastEthernet (100 Mb/s): **1**
- GigabitEthernet (1000 Mb/s): 100 ÷ 1000 = 0.1, but a cost can't be lower than **1**, so it is **1**
- 10 Gigabit (10,000 Mb/s): also **1**

So by default FastEthernet, Gigabit and 10 Gigabit all look the same to OSPF. Fix it on **every** router with `auto-cost reference-bandwidth 10000` (in Mb/s, here 10 Gb/s), or set a cost directly on an interface with `ip ospf cost`. With a reference of 10000 the costs become:

- 10 Mb/s Ethernet: 10000 ÷ 10 = **1000**
- FastEthernet: 10000 ÷ 100 = **100**
- GigabitEthernet: 10000 ÷ 1000 = **10**
- 10 Gigabit: 10000 ÷ 10000 = **1**

A route's metric is the sum of the outgoing interface costs along the path. You can see each interface's cost in the **Cost** column of `show ip ospf interface brief`.

> Don't mix these up with **spanning tree** port costs, which use their own fixed table (short method: 100 for 10 Mb/s, 19 for FastEthernet, 4 for Gigabit, 2 for 10 Gigabit). OSPF cost always comes from reference bandwidth ÷ interface bandwidth.

![OSPF area 0 with two other areas joined by ABRs, and how interface cost is calculated](media/ccna-ospf-areas.svg)

? [l101-area0] What is OSPF area 0 called? = backbone | the backbone | backbone area

? [l101-cost] With the default reference bandwidth, what is the OSPF cost of a FastEthernet interface? = 1

## Lesson Summary

### What to remember

- OSPF is **link state**: routers flood **LSAs**, build an identical **LSDB**, and run **SPF** (Dijkstra).
- **Router ID**: `router-id`, else highest **loopback**, else highest active interface; change with `clear ip ospf process`.
- Hellos to **224.0.0.5** every **10 s**, dead **40 s**. Area, subnet/mask, timers, authentication and stub flags must match; RIDs must differ; process IDs don't matter.
- States: Down, Init, **2-Way**, ExStart, Exchange, Loading, **Full**.
- **Area 0** is the backbone. Cost = **reference bandwidth (100 Mb/s) ÷ bandwidth**; change the reference on every router.

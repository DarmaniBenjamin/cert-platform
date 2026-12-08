---
key: 3.2
title: EIGRP and OSPF Compared
description: Advanced distance vector against link state, DUAL against SPF, the metrics, load balancing and operations of each, and how to choose between them.
lab: none
objectives: 3.2.a
---

## Two Ways to Learn Routes

### Distance vector and link state

**Distance vector** protocols learn routes from their neighbours: "network X is this far away, through me". A router doesn't know the topology beyond its neighbours; it trusts what they report.

**Link-state** protocols give every router a complete map. Each router describes its own links in **link-state advertisements (LSAs)**, the LSAs are flooded to every router in the area, and each router builds the same **link-state database (LSDB)** and runs the **shortest path first (SPF)** algorithm (Dijkstra) on it to find the best path to everything.

- **EIGRP** is an **advanced distance vector** (sometimes called hybrid) protocol: it learns routes from neighbours, but it forms adjacencies, sends only partial and bounded updates, and keeps backup paths so it converges fast without loops.
- **OSPF** is a **link-state** protocol.

? [l32-ls] Which protocol builds a complete map of its area and runs Dijkstra's algorithm on it?
( ) EIGRP
(x) OSPF
( ) RIP
( ) BGP

## EIGRP in Brief

### DUAL, successors and feasible successors

EIGRP uses the **Diffusing Update Algorithm (DUAL)**. For each destination it keeps a **topology table** of every path its neighbours reported:

- **Reported distance (RD)**: the neighbour's own metric to the destination.
- **Feasible distance (FD)**: the best metric this router has to the destination (RD plus the cost to reach that neighbour).
- **Successor**: the neighbour on the best path. Its route goes in the routing table.
- **Feasible successor**: a backup neighbour whose RD is **lower than the current FD** (the **feasibility condition**). That guarantees the backup path doesn't loop back through this router, so EIGRP can switch to it immediately, without asking anyone.

If the successor fails and there is no feasible successor, the route goes **active** and EIGRP sends queries to its neighbours to find a new path.

The default EIGRP metric uses the **slowest bandwidth** on the path and the **total delay**: metric = 256 × (10^7 / minimum bandwidth in kb/s + total delay in tens of microseconds). The K-values must match between neighbours.

Other facts: EIGRP is IP protocol **88**, sends hellos to **224.0.0.10** (FF02::A for IPv6) every 5 seconds on fast links with a 15-second hold time, has AD **90** (internal) and **170** (external), and was published by Cisco as informational RFC 7868.

? [l32-fs] A neighbour reports a distance of 2000 to a network. This router's feasible distance is 2500. Can the neighbour be a feasible successor?
(x) Yes, because its reported distance is lower than the feasible distance
( ) No, because the reported distance must be higher
( ) Only if its total metric equals the feasible distance
( ) Only with the variance command

## OSPF in Brief

### LSAs, areas and SPF

OSPF routers form adjacencies, exchange their LSDBs and flood LSAs whenever something changes. Every router in an area has an identical LSDB and computes its own shortest-path tree from it.

- Metric: **cost**, the sum of the outgoing interface costs (reference bandwidth / interface bandwidth).
- IP protocol **89**; hellos to **224.0.0.5** (all OSPF routers), and updates to **224.0.0.6** (the DR and BDR) on broadcast networks.
- Hello 10 and dead 40 seconds on broadcast and point-to-point links.
- AD **110**.
- Open standard (OSPFv2 is RFC 2328, OSPFv3 RFC 5340), so it runs on any vendor's equipment.
- **Areas** keep the LSDB and the SPF work small: area 0 is the backbone and every other area connects to it (next lesson).

## Side by Side

### What the exam compares

- **Algorithm:** EIGRP uses DUAL with precomputed feasible successors; OSPF uses SPF over a full LSDB.
- **Path selection:** EIGRP's composite metric (bandwidth and delay); OSPF's additive cost.
- **Load balancing:** both do equal-cost load balancing (4 paths by default, maximum-paths to change it); only EIGRP does **unequal-cost** load balancing (variance).
- **Operations:** EIGRP sends partial updates only to affected neighbours and queries when it loses a route without a backup; OSPF floods LSAs through the area and every router reruns SPF.
- **Hierarchy:** OSPF needs areas, with the backbone in the middle; EIGRP has no areas, and limits query scope with summarization and stub routers.
- **Convergence:** both are fast. EIGRP is fastest when a feasible successor exists; OSPF's speed depends on SPF timers and area size.
- **Vendor support:** OSPF everywhere; EIGRP mostly on Cisco equipment.

? [l32-unequal] Which statement about load balancing is true?
( ) OSPF supports unequal-cost load balancing with variance
(x) EIGRP supports unequal-cost load balancing; OSPF only equal-cost
( ) Neither protocol load-balances
( ) Both use a single path only

? [l32-proto] Which IP protocol number does OSPF use? = 89

## Summary

### What to remember

- EIGRP: advanced distance vector, DUAL, successor and **feasible successor** (RD < FD), bandwidth + delay metric, unequal-cost load balancing, AD 90/170.
- OSPF: link state, LSDB + SPF, cost metric, areas with a backbone, equal-cost load balancing only, AD 110.
- Both form neighbour relationships and send hellos; EIGRP hello 5 s, OSPF hello 10 s on LANs.

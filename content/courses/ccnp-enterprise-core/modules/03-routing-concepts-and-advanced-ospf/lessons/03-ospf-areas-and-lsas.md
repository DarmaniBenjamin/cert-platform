---
key: 3.3
title: OSPF Areas, LSAs and Area Types
description: Why OSPF is split into areas, the router roles (internal, backbone, ABR, ASBR), the LSA types that carry routes inside and between areas, and how stub, totally stubby and NSSA areas cut the database down.
lab: none
objectives: 3.2.a, 3.2.b
---

## Why Areas

### Keeping the database small

In a single-area network every router holds every LSA and reruns SPF whenever any link anywhere flaps. As the network grows, that costs memory, CPU and stability. **Areas** split the network:

- Routers in an area share one **LSDB** for that area and run SPF only on it.
- Detailed topology stays **inside** the area. Other areas only see the **prefixes** and their costs, carried in summary LSAs.
- A flapping link in area 1 changes the LSDB of area 1 only. Other areas see at most a changed summary.

All areas must touch **area 0, the backbone**. Traffic between two non-backbone areas always crosses area 0, which also keeps inter-area routing loop-free.

## Router Roles

### Where a router sits

- **Internal router:** all its interfaces are in one area.
- **Backbone router:** at least one interface in area 0.
- **Area border router (ABR):** interfaces in area 0 and in at least one other area. It keeps a separate LSDB per area and creates the summary LSAs between them. ABRs are where you **summarize and filter** inter-area routes.
- **Autonomous system boundary router (ASBR):** injects routes from outside OSPF (redistribution, or default-information originate).

```cli
R2# show ip ospf
 Routing Process "ospf 1" with ID 2.2.2.2
 It is an area border router
 Number of areas in this router is 2. 2 normal 0 stub 0 nssa
    Area BACKBONE(0)
        Number of interfaces in this area is 2
    Area 1
        Number of interfaces in this area is 1
```

? [l33-abr] What is a router with interfaces in area 0 and area 1 called? = ABR | area border router

## LSA Types

### What each LSA carries

- **Type 1, Router LSA:** every router, one per area it belongs to. Lists its links in that area and their costs. Stays inside the area.
- **Type 2, Network LSA:** created by the **DR** of a broadcast segment. Lists the routers on that segment. Stays inside the area. Point-to-point links have no DR, so no type 2.
- **Type 3, Summary LSA:** created by an **ABR**. Advertises a prefix from one area into another, with the ABR's cost to it. These become **O IA** routes.
- **Type 4, ASBR Summary LSA:** created by an ABR to tell other areas how to reach an **ASBR**.
- **Type 5, AS External LSA:** created by an **ASBR** for each external route, flooded through every normal area. These become **O E2** (default) or **O E1** routes.
- **Type 7, NSSA External LSA:** an external route inside a **not-so-stubby area**; the NSSA's ABR translates it into a type 5.

You can see the LSAs with show ip ospf database:

```cli
R1# show ip ospf database

            OSPF Router with ID (1.1.1.1) (Process ID 1)

                Router Link States (Area 1)

Link ID         ADV Router      Age         Seq#       Checksum Link count
1.1.1.1         1.1.1.1         869         0x80000002 0x002121 4
2.2.2.2         2.2.2.2         1638        0x80000003 0x004242 2

                Summary Net Link States (Area 1)

Link ID         ADV Router      Age         Seq#       Checksum
3.3.3.3         2.2.2.2         998         0x80000003 0x004343
10.0.23.0       2.2.2.2         1318        0x80000003 0x005740
192.168.4.0     2.2.2.2         1316        0x80000003 0x004440
```

R1 is an internal router in area 1. It sees only area 1's router LSAs; every network in other areas reaches it as a **type 3** LSA from the ABR, 2.2.2.2.

? [l33-type3] Which LSA type does an ABR use to advertise a network from one area into another?
( ) Type 1
( ) Type 2
(x) Type 3
( ) Type 5

? [l33-type2] Which router creates a type 2 (network) LSA?
( ) Every router on the segment
(x) The designated router (DR) of the segment
( ) The ABR
( ) The ASBR

## Area Types

### Stub areas and NSSAs

A branch area with a single exit doesn't need the details of every external route: a default route towards the ABR is enough. Special area types block LSAs at the ABR and replace them with a default route:

- **Normal area:** all LSA types.
- **Stub area** (area 2 stub on every router in the area): no type 4 or 5 LSAs. The ABR injects a default route as a type 3. No ASBR can live in a stub area.
- **Totally stubby area** (Cisco; area 2 stub no-summary on the ABR, area 2 stub on the others): no type 3, 4 or 5 except a type 3 default route. Routers in the area see only intra-area routes and the default.
- **Not-so-stubby area, NSSA** (area 2 nssa): like a stub area, but an ASBR **inside** the area can inject external routes as **type 7** LSAs, which the ABR converts to type 5.
- **Totally NSSA** (area 2 nssa no-summary on the ABR): NSSA that also blocks type 3s.

Every router in the area must agree on the stub flag, otherwise they won't become neighbours. The backbone, area 0, can't be a stub area.

? [l33-stub] Which LSA types does a stub area block?
( ) Types 1 and 2
( ) Type 3 only
(x) Types 4 and 5
( ) Types 3, 4 and 5 including the default route

? [l33-nssa] Which area type lets an ASBR inject external routes using type 7 LSAs?
( ) Stub
( ) Totally stubby
(x) NSSA
( ) Backbone

## Summary

### What to remember

- Areas limit the LSDB and SPF to the area; every area connects to **area 0**.
- Roles: internal, backbone, **ABR** (summarizes and filters between areas), **ASBR** (injects external routes).
- LSAs: 1 router, 2 network (DR), 3 summary (ABR), 4 ASBR summary, 5 external (ASBR), 7 NSSA external.
- Stub: no 4/5; totally stubby: no 3/4/5 except default; NSSA: stub plus type 7 externals.

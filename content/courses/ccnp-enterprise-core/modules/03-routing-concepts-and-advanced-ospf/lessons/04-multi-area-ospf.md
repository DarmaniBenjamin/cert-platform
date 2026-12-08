---
key: 3.4
title: Multi-Area OSPF, Adjacencies and Network Types
description: What two routers must agree on to become OSPF neighbours, the network types and passive interfaces, and a lab that fixes three broken adjacencies across three areas.
lab: ospf-multiarea
labTasks: all
objectives: 3.2.b
labObjectives:
- Find and fix an area ID mismatch between two neighbours
- Find a passive interface on a transit link and fix it
- Find and fix a hello and dead timer mismatch
- Convert router-to-router links to the point-to-point network type
- Read inter-area (O IA) routes and the summary LSAs that carry them
---

## Configuring Multiple Areas

### Two ways to put an interface in an area

The area is set per **interface**, either with a network statement under the process or directly on the interface:

```cli
R2(config)# router ospf 1
R2(config-router)# router-id 2.2.2.2
R2(config-router)# network 10.0.12.0 0.0.0.3 area 1
R2(config-router)# network 10.0.23.0 0.0.0.3 area 0

R2(config)# interface gigabitethernet0/0/0
R2(config-if)# ip ospf 1 area 1
```

The network statement uses a **wildcard mask** and matches interface addresses, not subnets; the first statement that matches an interface decides its area. The interface command overrides network statements and makes the intent obvious in the configuration. A router whose interfaces end up in area 0 and another area is an ABR automatically; there is no ABR command.

> Note: Set the router ID by hand on every router (router-id). Otherwise OSPF picks the highest loopback address, or the highest interface address, and a change only takes effect after clear ip ospf process.

## Forming an Adjacency

### What must match

Two OSPF routers on a link only become neighbours when their hellos agree on:

- **Area ID** of the link.
- **Subnet and mask** (on broadcast and point-to-point links).
- **Hello and dead intervals.**
- **Authentication** type and key.
- **Stub area flag** (both normal, both stub, or both NSSA).
- A unique **router ID** (a duplicate breaks the adjacency).

And for the adjacency to reach FULL:

- The **MTU** must match, or the routers get stuck in EXSTART/EXCHANGE.
- The **network types** must be compatible: a point-to-point end and a broadcast end can reach FULL but then compute routes wrongly.

The neighbour states, in order: **Down → Init** (I've heard you) **→ 2-Way** (you've heard me; DR election happens here) **→ ExStart → Exchange** (database descriptions) **→ Loading** (requesting missing LSAs) **→ Full**. On a broadcast segment, two DROTHERs stay in **2-Way** with each other, which is normal.

? [l34-mtu] Two routers are stuck in EXSTART. Which mismatch is the classic cause?
( ) Router ID
(x) MTU
( ) Process ID
( ) Interface cost

? [l34-pid] Must the OSPF process ID match between two neighbours? = no

## Passive Interfaces and Network Types

### Silencing interfaces

passive-interface stops OSPF from **sending hellos** on an interface, so no neighbour can form there, while the interface's network is **still advertised**. Use it on LANs with only hosts; never on a link to another router. To make everything passive and enable OSPF only where it's needed:

```cli
R1(config-router)# passive-interface default
R1(config-router)# no passive-interface gigabitethernet0/1
```

### Network types

- **Broadcast** (default on Ethernet): DR and BDR elected, hello 10/dead 40.
- **Point-to-point** (ip ospf network point-to-point): no DR or BDR, hello 10/dead 40, faster to come up. Use it on any Ethernet link with exactly two routers.
- **Non-broadcast (NBMA)**: DR and BDR, hello 30/dead 120, neighbours configured by hand.
- **Point-to-multipoint**: no DR, hello 30/dead 120.
- **Loopback**: advertised as a /32 host route unless you set it to point-to-point, then its real mask is advertised.

? [l34-passive] What does passive-interface do?
( ) Removes the network from OSPF
(x) Stops hellos on the interface but still advertises its network
( ) Makes the interface the DR
( ) Shuts down the interface

## The Lab: Three Broken Adjacencies

### The topology

R1 (area 1) connects to R2. R2 and R3 are ABRs joined by area 0 on 10.0.23.0/30. R3 connects to R4 in area 2. PC1 is on R1's LAN (192.168.1.0/24) and PC4 on R4's (192.168.4.0/24). Nothing reaches across the network.

### Fault 1: the area ID

R2 complains about R1's hellos:

```cli
R2#
%OSPF-4-ERRRCV: Received invalid packet: mismatched area ID from 10.0.12.1, GigabitEthernet0/0/0
R2# show ip ospf interface brief
Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C
Gi0/0/0      1     0               10.0.12.2/30       1     DR    0/0
Gi0/0/1      1     0               10.0.23.1/30       1     DR    0/0
Lo0          1     0               2.2.2.2/32         1     LOOP  0/0
```

R1 has the link in area 1; R2 has it in area 0. Remove the wrong network statement and add the right one:

```cli
R2(config)# router ospf 1
R2(config-router)# no network 10.0.12.0 0.0.0.3 area 0
R2(config-router)# network 10.0.12.0 0.0.0.3 area 1
```

[task 1]

### Fault 2: the silent backbone

R2 and R3 have no adjacency, and there is no error message: neither side is sending anything wrong. Look at R3's interface:

```cli
R3# show ip ospf interface gigabitethernet0/0/1
GigabitEthernet0/0/1 is up, line protocol is up
  Internet Address 10.0.23.2/30, Area 0, Attached via Network Statement
  Process ID 1, Router ID 3.3.3.3, Network Type BROADCAST, Cost: 1
  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5
    No Hellos (Passive interface)
  Neighbor Count is 0, Adjacent neighbor count is 0
```

**No Hellos (Passive interface)**: someone made the transit link passive. Remove only that line with no passive-interface gigabitethernet0/0/1.

[task 2]

### Fault 3: the timers

R3 and R4 are both in area 2, and there's still no adjacency or log message. Compare the timers on each end:

```cli
R4# show ip ospf interface gigabitethernet0/1
  Timer intervals configured, Hello 5, Dead 20, Wait 20, Retransmit 5
```

R3 uses the defaults (10 and 40). Changing the hello interval also changes the dead interval to four times the hello, so one command on R4 puts both back: no ip ospf hello-interval.

[task 3]

? [l34-dead] On IOS, you set ip ospf hello-interval 5 and nothing else. What does the dead interval become? = 20

## Point-to-Point Links

### No elections on two-router links

Each router-to-router link here has exactly two routers, so DR/BDR elections, the type 2 LSA and the wait timer are wasted. Set both ends to point-to-point:

```cli
R2(config)# interface range gigabitethernet0/0/0 - 1
R2(config-if-range)# ip ospf network point-to-point
R2(config-if-range)# do show ip ospf neighbor

Neighbor ID     Pri   State           Dead Time   Address         Interface
1.1.1.1           1   FULL/  -        00:00:35    10.0.12.1       GigabitEthernet0/0/0
3.3.3.3           1   FULL/  -        00:00:34    10.0.23.2       GigabitEthernet0/0/1
```

**FULL/  -** means a full adjacency with no DR role. Both ends must use the same type.

[task 4]

## Routes Between Areas

### O IA routes

R1 now learns R4's LAN as an **inter-area** route, carried into area 1 by R2's type 3 LSA:

```cli
R1# show ip route ospf
O IA  192.168.4.0/24 [110/4] via 10.0.12.2, 00:04:39, GigabitEthernet0/1
```

The cost of 4 is R1's cost to R2 (1) plus the cost R2 advertises in its summary LSA (3). R1 knows nothing about areas 0 and 2 beyond those summaries. On R2, show ip ospf database lists a separate database for area 0 and area 1, and the summary LSAs R2 creates for each. Then ping PC4 from PC1.

[task 5]

## Summary

### What to remember

- Neighbours must agree on area, subnet/mask, hello/dead timers, authentication and the stub flag, and need unique router IDs; an MTU mismatch stops them in EXSTART.
- An area mismatch is logged (%OSPF-4-ERRRCV); passive interfaces and timer mismatches are silent, so compare show ip ospf interface on both ends.
- passive-interface stops hellos but keeps advertising the network.
- Point-to-point links have no DR/BDR (FULL/  -); use them between two routers.
- Inter-area routes show as **O IA** and come from the ABR's type 3 LSAs.

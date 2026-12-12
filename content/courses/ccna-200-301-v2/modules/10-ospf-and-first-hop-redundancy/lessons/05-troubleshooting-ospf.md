---
key: 10.5
title: Troubleshooting OSPF Adjacencies and Routes
description: The settings two OSPF neighbours must agree on, how to read a neighbour stuck in INIT, EXSTART or 2-WAY, and how to find networks that never get advertised - then fix a three-router network with no adjacencies.
lab: ts-ospf
labTasks: all
objectives: 3.3, 3.3.a, 3.3.b, 3.3.d
labObjectives:
- Gather the OSPF neighbour and interface details on every router
- Fix mismatched hello and dead timers
- Fix a link placed in the wrong area
- Fix a network statement that doesn't match the LAN
- Verify the routes and end-to-end connectivity
---

## Why Neighbours Don't Form

### The checklist

Two routers become OSPF neighbours only if their hellos **agree**. On a link that should have an adjacency but shows nothing in `show ip ospf neighbor`, compare both ends:

| Must match | Where to look |
|---|---|
| Same subnet and mask on the link | `show ip interface brief`, `show running-config interface` |
| Same **area** | `show ip ospf interface` |
| Same **hello and dead** timers | `show ip ospf interface` |
| Same network type (both point-to-point, or both broadcast) | `show ip ospf interface` |
| Same authentication, if used | `show ip ospf interface` |
| **Different** router IDs | `show ip protocols` |
| Interface **not passive** | `show ip protocols` |
| MTU (needed to reach FULL) | `show interfaces` |

Many of these problems log a message that points straight at the cause, for example `%OSPF-4-ERRRCV: Received invalid packet: mismatched area ID` or `%OSPF-4-DUP_RTRID_NBR` for duplicate router IDs.

? [l105-timers] R1's G0/1 has a hello interval of 10 seconds and R2's has 5. What happens?
( ) They form an adjacency and use the lower value
(x) They don't become neighbours
( ) They become neighbours but stay in 2-WAY
( ) The DR's timers are used

### Reading stuck states

The state a neighbour gets stuck in tells you where to look:

- **No neighbour at all**: hellos aren't arriving, or they're being ignored because a parameter doesn't match (area, timers, subnet, authentication), or the interface is passive.
- **INIT**: this router hears the neighbour's hellos, but its own router ID isn't in them, so hellos only get through in one direction (an ACL, or a one-way link).
- **2-WAY** with a **DROTHER** on a broadcast link: **normal**. DROTHERs only go FULL with the DR and BDR.
- **EXSTART / EXCHANGE**: usually an **MTU mismatch**: the database description packets don't fit.

```cli
R2# show ip ospf interface g0/0
GigabitEthernet0/0 is up, line protocol is up
  Internet Address 10.0.12.2/30, Area 0, Attached via Network Statement
  Process ID 1, Router ID 2.2.2.2, Network Type BROADCAST, Cost: 1
  Timer intervals configured, Hello 5, Dead 20, Wait 20, Retransmit 5
  Neighbor Count is 0, Adjacent neighbor count is 0
```

Here R2's hello and dead timers are 5 and 20, while the defaults on R1 are 10 and 40, so they'll never be neighbours.

? [l105-2way] Two DROTHER routers on the same Ethernet segment show each other in 2-WAY state. Is that a problem? = no | normal | it's normal | not a problem

? [l105-exstart] A neighbour is stuck in EXSTART. What is the most likely cause?
( ) Different areas
( ) Different hello timers
(x) An MTU mismatch
( ) A passive interface

## When Routes Are Missing

### Adjacent, but the network isn't advertised

Neighbours can be FULL and a network still missing from the other routers' tables. Check:

- The **network statement** (or `ip ospf 1 area 0` on the interface) must match the interface's address. `network 192.168.30.0 0.0.0.255 area 0` doesn't include an interface at 192.168.3.1.
- `show ip protocols` lists the networks OSPF is routing for; `show ip ospf interface brief` lists the interfaces actually in OSPF.
- A route can lose to a better one: a static route (AD 1) beats an OSPF route (AD 110) to the same prefix.

```cli
R3# show ip protocols
Routing Protocol is "ospf 1"
  Router ID 3.3.3.3
  Routing for Networks:
    10.0.23.0 0.0.0.3 area 1
    192.168.30.0 0.0.0.255 area 0
```

Two faults in one output: the link to R2 is in **area 1** instead of area 0, and the LAN statement covers 192.168.30.0, not R3's real LAN.

? [l105-ospf-brief] Which command lists the interfaces actually running OSPF, with their area and state? = show ip ospf interface brief | sh ip ospf int br | show ip ospf interface

## Fix the Three Routers

### Gather the evidence

In this lesson's lab, R1, R2 and R3 run OSPF in area 0, but R2 has no neighbours at all and PC1 can't reach PC3. Compare the OSPF interface details at both ends of each link before you change anything.

[task 1]

### Fix each adjacency, then the advertisement

R2's link to R1 has different timers.

[task 2]

R3 put its link to R2 in the wrong area.

[task 3]

R3's LAN statement doesn't match its LAN, so 192.168.3.0/24 is never advertised.

[task 4]

### Verify

Check R1's OSPF routes, then ping PC3 from PC1.

[task 5]

## Lesson Summary

### What to remember

- Neighbours must match **subnet, area, hello/dead timers, network type and authentication**, and have **unique router IDs** on non-passive interfaces.
- **INIT**: one-way hellos. **2-WAY** between DROTHERs: normal. **EXSTART/EXCHANGE**: MTU mismatch.
- `show ip ospf neighbor`, `show ip ospf interface`, `show ip protocols` and `show ip ospf interface brief` find nearly every fault.
- FULL neighbours but a missing route: check the **network statement** matches the interface, and whether a route with a lower AD wins.

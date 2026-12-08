---
key: 8.3
title: OSPF Network Types and the DR/BDR Election
description: Why OSPF elects a designated router on Ethernet, how the election works and why it isn't pre-emptive, how to influence it with priority, and how point-to-point links avoid it entirely.
lab: ospf-dr
labTasks: all
objectives: 3.4.b, 3.4.c, 3.4.a, 3.4.d
labObjectives:
- Read the DR, BDR and DROTHER roles with show ip ospf neighbor
- Raise a router's OSPF priority and see that the election is not pre-emptive
- Use priority 0 to keep a router out of the election
- Verify the new roles from another router
- Change a link to the point-to-point network type
---

## Why Elect a DR?

### Too many adjacencies

On a shared Ethernet segment with many routers, if every router formed a full adjacency with every other, the number of adjacencies would grow as n(n-1)/2: 10 routers would need 45, each flooding LSAs to the others.

![DR, BDR and DROTHER roles on a shared Ethernet segment](media/ccna-ospf-dr-bdr.svg)

OSPF solves this on **broadcast multi-access** networks (Ethernet) by electing:

- a **DR (designated router)**, which every other router forms a full adjacency with, and which floods LSAs to the segment;
- a **BDR (backup designated router)**, which also forms full adjacencies and takes over immediately if the DR fails.

All other routers are **DROTHERs**. Two DROTHERs stay in the **2-Way** state with each other, which is normal. Routers send updates to the DR and BDR on **224.0.0.6**, and the DR floods them back out to everyone on **224.0.0.5**.

? [l83-drother] Two DROTHERs on the same Ethernet segment stay in which neighbour state? = 2-way | 2way | two-way

? [l83-224-6] Which multicast address do OSPF routers use to send updates to the DR and BDR? = 224.0.0.6

## The Election

### Priority, then router ID

The election happens when routers reach the 2-Way state on the segment:

- The router with the highest **OSPF interface priority** becomes DR. The default priority is **1**; the range is 0 to 255.
- On a tie, the highest **router ID** wins.
- The runner-up becomes BDR.
- A router with priority **0** can never be DR or BDR.

### Not pre-emptive

Once a DR is elected, it **stays DR** even if a router with a higher priority or router ID joins later. The roles only change if the DR fails (the BDR is promoted, and a new BDR is elected) or the OSPF processes are reset. In practice, the routers that come up **first** often win.

This lesson's lab shows exactly that. R1, R2 and R3 share 192.168.123.0/24. R3 has the highest router ID (3.3.3.3), but R1 and R2 were switched on first:

```cli
R1# show ip ospf neighbor

Neighbor ID     Pri   State           Dead Time   Address         Interface
2.2.2.2           1   FULL/DR         00:00:39    192.168.123.2   GigabitEthernet0/0
3.3.3.3           1   FULL/DROTHER    00:00:34    192.168.123.3   GigabitEthernet0/0
```

R2 is the DR, R1 the BDR (it doesn't list itself), and R3 is a DROTHER.

[task 1]

? [l83-default-pri] What is the default OSPF interface priority? = 1

? [l83-tie] Two routers on a segment have the same priority. Which becomes DR?
( ) The one with the lower router ID
(x) The one with the higher router ID
( ) The one with more interfaces
( ) The one with the lower IP address on the segment

## Influencing the Election

### ip ospf priority

Priority is set per interface:

```cli
R1(config)# interface g0/0
R1(config-if)# ip ospf priority 255
```

Set R1's priority to 255 and check `show ip ospf interface g0/0`. Because the election isn't pre-emptive, R1 is still only the BDR:

```cli
  Transmit Delay is 1 sec, State BDR, Priority 255
  Designated Router (ID) 2.2.2.2, Interface address 192.168.123.2
  Backup Designated router (ID) 1.1.1.1, Interface address 192.168.123.1
```

[task 2]

### Priority 0

Now make R2 ineligible with priority 0. As R2 can no longer be DR, it gives up the role: the BDR, R1, is **promoted** to DR, and a new BDR is elected from the remaining eligible routers, R3.

[task 3]

[task 4]

To force a fresh election on a live network, reset OSPF with `clear ip ospf process` on the routers involved. It briefly drops every adjacency on that router, so do it in a maintenance window.

? [l83-pri0] What does an OSPF interface priority of 0 mean?
( ) The router is always elected DR
(x) The router can never become DR or BDR
( ) OSPF is disabled on the interface
( ) The router uses its router ID instead

? [l83-preempt] A router with priority 200 joins a segment where the DR has priority 1. What happens?
( ) It immediately becomes DR
(x) Nothing changes until the DR fails or OSPF is reset
( ) The DR becomes BDR and the new router becomes DR
( ) The adjacency fails

## Point-to-Point Links

### No election needed

On a link with exactly two routers, a DR makes no sense. OSPF's **network types** decide whether an election happens:

- **Broadcast** (default on Ethernet): DR/BDR elected; hello 10 s, dead 40 s.
- **Point-to-point** (default on serial links with PPP or HDLC): no DR/BDR; hello 10 s, dead 40 s.
- Non-broadcast (NBMA) types for old Frame Relay networks, beyond the CCNA.

A router-to-router Ethernet link is technically broadcast, so it holds an election and waits for it. Setting both ends to point-to-point removes the election and speeds up the adjacency:

```cli
R3(config)# interface g0/1
R3(config-if)# ip ospf network point-to-point
```

The network type **must match** on both ends. The neighbour then shows `FULL/  -`:

```cli
R3# show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
4.4.4.4           1   FULL/  -        00:00:38    10.0.34.2       GigabitEthernet0/1
```

and `show ip ospf interface g0/1` shows `Network Type POINT_TO_POINT`.

[task 5]

? [l83-p2p-cmd] Which interface command removes the DR/BDR election from an Ethernet link between two routers? = ip ospf network point-to-point

? [l83-p2p-state] How does a point-to-point OSPF neighbour appear in show ip ospf neighbor?
( ) FULL/DR
( ) 2WAY/DROTHER
(x) FULL/ -
( ) FULL/BDR

## Lesson Summary

### What to remember

- On **broadcast** (Ethernet) segments OSPF elects a **DR** and **BDR**; others are **DROTHERs** and stay **2-Way** with each other.
- Highest **priority** wins (default **1**, 0–255), then highest **router ID**. Priority **0** = never DR/BDR.
- The election is **not pre-emptive**; force it with `clear ip ospf process`.
- Updates go to the DR/BDR on **224.0.0.6**; the DR floods on **224.0.0.5**.
- `ip ospf network point-to-point` on both ends removes the election: neighbours show **FULL/ -**.

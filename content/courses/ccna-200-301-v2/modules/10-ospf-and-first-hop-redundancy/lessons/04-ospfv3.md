---
key: 10.4
title: Single-Area OSPFv3 for IPv6
description: What changes in OSPF version 3 for IPv6 - link-local neighbours, interface-based configuration and a router ID that must still be an IPv4-style number - then bring two IPv6-only routers into area 0.
lab: ospfv3-single-area
labTasks: all
objectives: 3.3, 3.3.a, 3.3.d
labObjectives:
- Set an OSPFv3 router ID on a router with no IPv4 addresses
- Enable OSPFv3 on an interface and form a FULL adjacency
- Bring a new router into area 0
- Make the PC LANs passive
- Read the OSPFv3 routes and ping across the network over IPv6
---

## OSPF for IPv6

### Same protocol, new address family

**OSPFv3** is OSPF for IPv6. The way it works is the same as OSPFv2: hellos to find neighbours, the same neighbour states up to **FULL**, a link-state database, the SPF algorithm, areas, and a **DR/BDR** on broadcast networks. The cost metric and the default AD of **110** are the same too. What changes is mostly how you configure and read it:

| | OSPFv2 | OSPFv3 |
|---|---|---|
| Routes for | IPv4 | IPv6 |
| Enabled with | `network` statements under the process | `ipv6 ospf 1 area 0` on each interface |
| Hellos sent to | 224.0.0.5 (DRs: 224.0.0.6) | FF02::5 (DRs: FF02::6) |
| Neighbours known by | Their interface IPv4 address | Their **link-local** address |
| Router ID | 32 bits, from an IPv4 address if not set | 32 bits, **must be set** if the router has no IPv4 address |

Routes learned by OSPFv3 point at the neighbour's **link-local** address as the next hop, such as `FE80::2`. That's why labs often set easy link-local addresses with `ipv6 address fe80::2 link-local`.

? [l104-hello] To which IPv6 multicast address do OSPFv3 routers send hellos? = ff02::5

? [l104-enable] How is OSPFv3 enabled on an interface?
( ) With a network statement under ipv6 router ospf 1
(x) With ipv6 ospf 1 area 0 under the interface
( ) With ipv6 enable under the interface
( ) It runs automatically once ipv6 unicast-routing is on

### The router ID

Like OSPFv2, OSPFv3 identifies each router by a **32-bit router ID** written like an IPv4 address. If you don't set one, the router takes the highest IPv4 address on a loopback, then on any interface. An **IPv6-only** router has none, so OSPFv3 won't start and logs:

```cli
%OSPFv3-4-NORTRID: Process OSPFv3-1-IPv6 could not pick a router-id, please configure manually
```

Set it under the process:

```cli
R2(config)# ipv6 router ospf 1
R2(config-rtr)# router-id 2.2.2.2
```

## Configuring OSPFv3

### Step by step

1. Turn on IPv6 routing: `ipv6 unicast-routing`. Without it the router won't forward IPv6 or send router advertisements.
2. Start the process and set the router ID: `ipv6 router ospf 1`, `router-id 2.2.2.2`.
3. Enable OSPFv3 on each interface that should take part: `ipv6 ospf 1 area 0`.
4. Make interfaces with no OSPF neighbours **passive** under the process: `passive-interface g0/0`.

Point-to-point links work exactly as in OSPFv2: on Ethernet you can skip the DR/BDR election with `ipv6 ospf network point-to-point` under the interface.

### In this lesson's lab

R1 already runs OSPFv3 in area 0. R2 and R3 are new, and neither has an IPv4 address. Start OSPFv3 on R2 and give it a router ID.

[task 1]

Enable OSPFv3 on R2's link to R1, then check the adjacency reaches FULL:

```cli
R2(config)# interface g0/0/0
R2(config-if)# ipv6 ospf 1 area 0
R2# show ipv6 ospf neighbor

Neighbor ID     Pri   State           Dead Time   Interface ID    Interface
1.1.1.1           1   FULL/DR         00:00:36    3               GigabitEthernet0/0/0
```

[task 2]

R3 isn't even routing IPv6 yet. Turn on IPv6 routing, start OSPFv3 with router ID 3.3.3.3, and put both of its interfaces in area 0, along with R2's link to R3.

[task 3]

No routers live on the PC LANs, so stop sending hellos there.

[task 4]

? [l104-norid] An IPv6-only router logs %OSPFv3-4-NORTRID. What must you configure? = router-id | a router id | router id | router-id 2.2.2.2

## Reading OSPFv3

### Routes and neighbours

```cli
R1# show ipv6 route ospf
O   2001:DB8:ACAD:3::/64 [110/3]
     via FE80::2, GigabitEthernet0/1
O   2001:DB8:ACAD:23::/64 [110/2]
     via FE80::2, GigabitEthernet0/1
```

**O** marks an intra-area OSPF route, **[110/3]** is the AD and cost, and the next hop is R2's **link-local** address on G0/1. `show ipv6 ospf interface brief` lists the interfaces running OSPFv3 with their area, cost and state, and `show ipv6 protocols` shows the router ID and passive interfaces.

Check the routes on R1 and R3, then ping PC3 from PC1 over IPv6.

[task 5]

? [l104-nexthop] An OSPFv3 route in show ipv6 route shows "via FE80::2". What kind of address is FE80::2?
( ) The neighbour's global unicast address
(x) The neighbour's link-local address
( ) The OSPFv3 multicast address
( ) The neighbour's router ID

## Lesson Summary

### What to remember

- **OSPFv3** = OSPF for IPv6: same states, LSDB, SPF, cost, AD **110** and DR/BDR.
- Enable it **per interface** with `ipv6 ospf 1 area 0`; there are no `network` statements.
- Hellos go to **FF02::5** (DRs **FF02::6**); neighbours and next hops are **link-local** addresses.
- The router ID is still a 32-bit number; on an IPv6-only router you **must** set it with `router-id`.
- `ipv6 unicast-routing` must be on. Verify with `show ipv6 ospf neighbor`, `show ipv6 route ospf` and `show ipv6 ospf interface brief`.

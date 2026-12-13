---
key: 10.2
title: Configuring Single-Area OSPFv2
description: Start OSPF, set router IDs, advertise networks with wildcard masks or interface commands, make LAN interfaces passive, share a default route, and verify with show commands.
lab: ospf-area0
labTasks: all
objectives: 3.3, 3.3.b
labObjectives:
- Start OSPF process 1 with fixed router IDs
- Advertise the connected networks in area 0 and form full adjacencies
- Make LAN interfaces passive
- Advertise a default route into OSPF
- Verify end-to-end reachability
---

## Starting OSPF

### The process and router ID

```cli
R1(config)# router ospf 1
R1(config-router)# router-id 1.1.1.1
```

The **process ID** (1 here) is local to the router: neighbours don't need the same number. The router ID is set before any neighbours form, so it takes effect immediately.

The lab for this lesson is three routers in a line: R1 (LAN 192.168.1.0/24) – R2 – R3 (LAN 192.168.3.0/24). R3 also connects to the internet, represented by 8.8.8.8 on its Loopback1. Start OSPF on all three.

[task 1]

## Advertising Networks

### The network command

The `network` command tells OSPF **which interfaces** to run on: every interface whose address matches the address and **wildcard mask** joins the given area, and its subnet is advertised.

```cli
R1(config-router)# network 192.168.1.0 0.0.0.255 area 0
R1(config-router)# network 10.0.12.0 0.0.0.3 area 0
```

A wildcard mask is the inverse of a subnet mask: 0 bits must match, 1 bits are ignored. For a /24 it is 0.0.0.255; for a /30, 0.0.0.3. You can be more precise and match one interface exactly with its own address and 0.0.0.0:

```cli
R1(config-router)# network 192.168.1.1 0.0.0.0 area 0
```

or very broad, matching every interface:

```cli
R1(config-router)# network 0.0.0.0 255.255.255.255 area 0
```

### The interface command

The modern alternative is to enable OSPF directly on each interface, which is clearer:

```cli
R1(config)# interface g0/1
R1(config-if)# ip ospf 1 area 0
```

Advertise every network except R3's Loopback1 (the "internet"). R2 must end up with two **FULL** neighbours.

[task 2]

? [l102-wildcard] What wildcard mask matches a /30 network in a network statement? = 0.0.0.3

? [l102-pid-match] R1 runs router ospf 1 and R2 runs router ospf 2. Can they become neighbours?
(x) Yes, the process ID is only locally significant
( ) No, the process IDs must match
( ) Only if their router IDs also match
( ) Only on point-to-point links

## Passive Interfaces

### No hellos where there are no routers

R1's G0/0 faces a LAN with only PCs. OSPF should **advertise** that subnet but not **send hellos** there: they waste bandwidth, and anyone on the LAN could try to form an adjacency and inject false routes.

```cli
R1(config-router)# passive-interface g0/0
```

A passive interface's network is still advertised; it just doesn't send or receive hellos. In networks with many LANs, you can make everything passive and enable only the uplinks:

```cli
R1(config-router)# passive-interface default
R1(config-router)# no passive-interface g0/1
```

[task 3]

![OSPF passive interfaces on the LANs, hellos on the router link, and R2 sharing its default route](media/ccna-ospf-passive.svg)

? [l102-passive] Is the subnet of a passive OSPF interface still advertised to neighbours? = yes

## Sharing a Default Route

### default-information originate

R3 has a static default route towards the internet. OSPF doesn't advertise static routes unless told to. On R3:

```cli
R3(config-router)# default-information originate
```

The other routers learn it as an external route:

```cli
O*E2  0.0.0.0/0 [110/1] via 10.0.12.2, 00:01:12, GigabitEthernet0/1
```

`O*E2` means OSPF, candidate default, external type 2 (its metric doesn't grow as it crosses the network). The command only advertises a default route if R3 actually **has** one, unless you add `always`.

[task 4]

? [l102-default] Which command makes an OSPF router advertise its default route to its neighbours? = default-information originate

## Verifying OSPF

### The four key commands

```cli
R2# show ip ospf neighbor

Neighbor ID     Pri   State           Dead Time   Address         Interface
1.1.1.1           1   FULL/BDR        00:00:35    10.0.12.1       GigabitEthernet0/0/0
3.3.3.3           1   FULL/DR         00:00:34    10.0.23.2       GigabitEthernet0/0/1
```

- **show ip ospf neighbor**: each neighbour's router ID, priority, state and the local interface.
- **show ip route ospf**: the routes OSPF installed, marked `O`.
- **show ip ospf interface brief**: which interfaces run OSPF, their area, cost and state.
- **show ip protocols**: the router ID, the networks being advertised, the passive interfaces and the sources of routing information.

Finish by checking that PC1 reaches PC3 and the internet.

[task 5]

? [l102-nbr-cmd] Which command lists a router's OSPF neighbours and their states? = show ip ospf neighbor

? [l102-protocols] Which command shows the OSPF router ID and the networks being advertised?
( ) show ip ospf neighbor
( ) show ip route
(x) show ip protocols
( ) show running-config interface

## Lesson Summary

### What to remember

- `router ospf PID` (local only) and `router-id A.B.C.D`.
- `network ADDRESS WILDCARD area 0`, or `ip ospf PID area 0` on the interface.
- `passive-interface` stops hellos on LANs but still advertises them; `passive-interface default` plus `no passive-interface` for uplinks.
- `default-information originate` shares a default route, seen as **O*E2**.
- Verify with `show ip ospf neighbor`, `show ip route ospf`, `show ip ospf interface brief` and `show ip protocols`.

---
key: 4.4
title: Inter-VLAN Routing with Router-on-a-Stick
description: Route between VLANs with a single router interface split into 802.1Q subinterfaces, give each VLAN a gateway, and let the router hand out addresses with DHCP.
lab: roas-dhcp
labTasks: all
objectives: 2.1.c, 2.2.a, 2.2.b
labObjectives:
- Prepare VLANs, access ports and a trunk on the switch
- Create 802.1Q subinterfaces on the router
- Configure a default gateway address for each VLAN
- Run a DHCP pool for each VLAN on the router
- Verify DHCP leases and inter-VLAN connectivity
---

## Three Ways to Route Between VLANs

### Why routing is needed

Each VLAN is a separate subnet, and hosts send anything for another subnet to their **default gateway**. Something must own a gateway address in every VLAN and route between them. There are three designs:

- **Legacy inter-VLAN routing**: one physical router interface per VLAN, each connected to an access port. Simple, but it needs a cable and router port for every VLAN, so it doesn't scale.
- **Router-on-a-stick (ROAS)**: **one** router interface connected to a **trunk**, divided into **subinterfaces**, one per VLAN. This lesson.
- **Layer 3 switch with SVIs**: the switch routes between VLANs itself, at hardware speed. Lesson 4.5.

? [l44-roas-link] On router-on-a-stick, what kind of switch port connects to the router? = trunk | a trunk | trunk port

## Subinterfaces

### One physical port, many logical ones

A **subinterface** is a logical interface created on a physical one, written with a dot: `g0/0.10`, `g0/0.20`. Each subinterface:

![Router-on-a-stick: one subinterface per VLAN on a single trunk link](media/ccna-router-on-a-stick.svg)

- is tied to **one VLAN** with `encapsulation dot1Q <vlan>`;
- has its own **IP address**, which becomes the **default gateway** for that VLAN;
- sends its frames **tagged** with its VLAN and receives frames tagged with that VLAN.

The number after the dot can be anything from 1 to 4294967295, but matching it to the VLAN ID (`g0/0.10` for VLAN 10) makes the configuration readable.

```cli
R1(config)# interface g0/0
R1(config-if)# no shutdown
R1(config-if)# interface g0/0.10
R1(config-subif)# encapsulation dot1Q 10
R1(config-subif)# ip address 192.168.10.1 255.255.255.0
R1(config-subif)# interface g0/0.20
R1(config-subif)# encapsulation dot1Q 20
R1(config-subif)# ip address 192.168.20.1 255.255.255.0
```

Two rules catch people out:

- `encapsulation dot1Q` must come **before** `ip address`. IOS refuses an address on a subinterface that has no VLAN yet.
- The **physical** interface must be **no shutdown**. Subinterfaces have their own shutdown state, but if the parent is down they are all down.

> Note: For the native VLAN, add the `native` keyword: `encapsulation dot1Q 99 native`. The router then sends and receives that VLAN untagged, matching the switch.

? [l44-order] Which command must be entered on a subinterface before its IP address? = encapsulation dot1q | encapsulation dot1q 10

? [l44-parent-down] All subinterfaces on G0/0 show down. The configuration of each subinterface is correct. What is the most likely cause?
( ) The VLANs don't exist on the router
(x) The physical interface G0/0 is shut down
( ) The router needs ip routing
( ) The subinterface numbers don't match the VLAN IDs

## Building the Lab

### Prepare the switch

This lab is a branch office with one router, R1, and one switch, S1. Both are brand new, so their prompts still show the default names Router and Switch. PC1 is in VLAN 10 and PC2 in VLAN 20. On the switch, create the VLANs, assign the access ports and make the link to the router (G0/1) a trunk, so frames for both VLANs reach R1 with their tags.

[task 1]

### Configure the router

Bring up G0/0 and create the two subinterfaces, then give each one its gateway address.

[task 2]

[task 3]

Check them with `show ip interface brief`, where subinterfaces appear like any other interface, and with `show ip route`: the router now has a **connected** route for each VLAN's subnet, which is all it needs to route between them.

? [l44-routes] Why does a router-on-a-stick need no static routes to route between its own VLANs?
( ) It uses DTP to learn them
(x) Each subinterface's subnet is a directly connected route
( ) The switch sends routes to the router with CDP
( ) Router-on-a-stick uses OSPF automatically

## DHCP for Each VLAN

### A quick introduction to DHCP pools

The PCs in this lab use DHCP, so R1 must hand out addresses. DHCP is covered fully in Module 9; here is enough to make each VLAN work. A Cisco router can be a DHCP server with one **pool** per subnet:

```cli
R1(config)# ip dhcp excluded-address 192.168.10.1 192.168.10.9
R1(config)# ip dhcp excluded-address 192.168.20.1 192.168.20.9
R1(config)# ip dhcp pool VLAN10
R1(dhcp-config)# network 192.168.10.0 255.255.255.0
R1(dhcp-config)# default-router 192.168.10.1
R1(dhcp-config)# ip dhcp pool VLAN20
R1(dhcp-config)# network 192.168.20.0 255.255.255.0
R1(dhcp-config)# default-router 192.168.20.1
```

- `excluded-address` keeps the gateway and other static addresses out of the pool.
- `network` is the subnet the pool serves. The router picks the pool by the subinterface the request arrived on.
- `default-router` is the gateway handed to clients: the subinterface address.

[task 4]

### Lease and verify

On each PC, run `ipconfig /renew`, then check the address with `ipconfig`. Ping PC2 from PC1, and on R1 run `show ip dhcp binding` to see both leases.

[task 5]

? [l44-default-router] Which DHCP pool command gives clients their default gateway? = default-router

### Following a packet

When PC1 (VLAN 10) pings PC2 (VLAN 20):

- PC1 sends the packet to its gateway, 192.168.10.1. The frame is untagged on Fa0/1.
- S1 tags it with VLAN 10 and sends it up the trunk.
- R1 receives it on G0/0.10, routes it to 192.168.20.0/24 and sends it out of G0/0.20, tagged with VLAN 20.
- S1 removes the tag and delivers it to PC2 on Fa0/2.

The packet crosses the same cable **twice**, once in each direction. That is the weakness of router-on-a-stick: all inter-VLAN traffic shares one router link, which can become a bottleneck.

? [l44-bottleneck] What is the main drawback of router-on-a-stick?
( ) It can only route two VLANs
( ) It needs a Layer 3 switch
(x) All inter-VLAN traffic shares one physical link
( ) It doesn't support DHCP

## Lesson Summary

### What to remember

- Router-on-a-stick: **one router interface** to a **switch trunk**, split into **subinterfaces**.
- Each subinterface: `encapsulation dot1Q <vlan>` **first**, then `ip address`; that address is the VLAN's **default gateway**.
- The **physical** interface must be **no shutdown**.
- Use `encapsulation dot1Q <vlan> native` for the native VLAN.
- A router can serve DHCP: `ip dhcp excluded-address`, `ip dhcp pool`, `network`, `default-router`.
- Inter-VLAN traffic crosses the trunk twice, so the router link can become a bottleneck.

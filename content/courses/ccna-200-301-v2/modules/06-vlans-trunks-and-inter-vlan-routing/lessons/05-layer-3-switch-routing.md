---
key: 6.5
title: Inter-VLAN Routing on a Layer 3 Switch
description: Use switched virtual interfaces (SVIs) and ip routing on a multilayer switch to route between VLANs at hardware speed, and turn a switch port into a routed port.
lab: intervlan-l3
labTasks: all
objectives: 2.1, 2.1.a, 2.1.d
labObjectives:
- Create VLANs on a distribution switch and two access switches
- Assign access ports on both access switches
- Trunk the uplinks to the distribution switch
- Create SVIs as default gateways and enable IP routing
- Verify routing between VLANs across the campus
---

## Layer 3 Switches

### A switch that routes

A **Layer 3 switch** (or **multilayer switch**), such as the Catalyst 3650 or 9300, does everything a Layer 2 switch does and can also **route** packets between subnets. It routes in hardware (ASICs) at the same speed it switches, so it avoids the router-on-a-stick bottleneck. In a two-tier or three-tier campus, the **distribution** switches are usually Layer 3 switches acting as the default gateways for the access-layer VLANs.

A Layer 3 switch has two kinds of Layer 3 interface:

- **SVI (Switched Virtual Interface)**: a virtual interface for a VLAN, such as `interface vlan 10`. Its IP address is the **default gateway** for that VLAN.
- **Routed port**: a physical port that no longer behaves as a switch port and works like a router interface, with `no switchport`. Used for links to routers or between Layer 3 switches.

![A Layer 3 switch with SVIs for VLANs 10 and 20, trunks to access switches and a routed port to a router](media/ccna-l3-switch-svi.svg)

? [l65-svi] What is the virtual Layer 3 interface for a VLAN on a switch called? = svi | switched virtual interface | an svi

## Configuring SVIs

### Three steps

```cli
DSW1(config)# ip routing
DSW1(config)# interface vlan 10
DSW1(config-if)# ip address 192.168.10.1 255.255.255.0
DSW1(config-if)# no shutdown
DSW1(config-if)# interface vlan 20
DSW1(config-if)# ip address 192.168.20.1 255.255.255.0
DSW1(config-if)# no shutdown
```

- `ip routing` turns on IPv4 routing. It is **off by default** on Catalyst switches; without it, the switch has addresses but won't route between them.
- `interface vlan 10` creates the SVI; SVIs other than VLAN 1 start **shut down**, so `no shutdown` is needed.
- The SVI's address is the gateway that hosts in VLAN 10 use.

### When is an SVI up?

An SVI is **up/up** only when all of these are true:

- The **VLAN exists** in the switch's VLAN database.
- At least one port in that VLAN is **up**: an access port in the VLAN, or a trunk that carries it.
- The SVI is not shut down.

A common mistake is creating `interface vlan 30` before VLAN 30 exists, or when no port uses it. The SVI then stays down/down, and so does the connected route.

? [l65-ip-routing] An L3 switch has SVIs for VLAN 10 and 20, but PCs in different VLANs can't reach each other. show ip route shows no routes. What command is missing? = ip routing

? [l65-svi-down] Which condition keeps an SVI down even after no shutdown?
( ) The switch has no default gateway
(x) No port in that VLAN is up
( ) The VLAN has no name
( ) DTP is disabled

## Building the Campus

### The topology

In this lesson's lab, DSW1 (a Catalyst 3650) is the distribution switch and default gateway. ASW1 and ASW2 are access switches with a PC in VLAN 10 on Fa0/1 and a PC in VLAN 20 on Fa0/2. The switches are new, so their prompts still show the default name Switch. Start with the VLANs, which must exist on **all three** switches, including DSW1 (or its SVIs won't come up).

[task 1]

[task 2]

### Trunks to the distribution switch

The access switches connect to DSW1 over 802.1Q trunks. On the 3650, the ports are named `GigabitEthernet1/0/1` and `1/0/2` (switch 1, module 0, port 1).

[task 3]

### Route between the VLANs

Enable routing on DSW1, create the SVIs, and check the routing table:

```cli
DSW1# show ip route
...
      192.168.10.0/24 is variably subnetted, 2 subnets, 2 masks
C        192.168.10.0/24 is directly connected, Vlan10
L        192.168.10.1/32 is directly connected, Vlan10
      192.168.20.0/24 is variably subnetted, 2 subnets, 2 masks
C        192.168.20.0/24 is directly connected, Vlan20
L        192.168.20.1/32 is directly connected, Vlan20
```

[task 4]

### Prove it

From PC1, ping the VLAN 20 PCs on both access switches and PC3 in its own VLAN, then run `tracert` to a VLAN 20 PC: the first hop is the SVI, 192.168.10.1, and the second is the PC itself. There is no other router in the path.

[task 5]

## Routed Ports

### no switchport

On a Layer 3 switch, any physical port can become a routed port:

```cli
DSW1(config)# interface g1/0/24
DSW1(config-if)# no switchport
DSW1(config-if)# ip address 10.0.0.1 255.255.255.252
```

A routed port:

- belongs to **no VLAN** and doesn't run spanning tree or DTP;
- is used for **point-to-point** links to a router or another Layer 3 switch, for example the uplink from distribution to the core or to the internet edge router;
- can't be configured on a Layer 2-only switch such as the 2960, where `no switchport` is rejected.

You will route over uplinks like this in Module 9.

? [l65-routed] Which command turns a Layer 3 switch port into a routed port? = no switchport

? [l65-compare] Why are SVIs on a Layer 3 switch usually preferred over router-on-a-stick in a campus?
( ) They need fewer VLANs
(x) The switch routes in hardware without sending traffic over a single router link
( ) They don't need IP addresses
( ) They work without trunks

## Lesson Summary

### What to remember

- A **Layer 3 switch** routes between VLANs in hardware; it is typically the **distribution** layer gateway.
- **SVI**: `interface vlan X` with an IP address and `no shutdown`; it is the VLAN's default gateway.
- `ip routing` is **required** and off by default on Catalyst switches.
- An SVI is up only if the **VLAN exists** and **a port in it is up**.
- `no switchport` makes a **routed port** for point-to-point Layer 3 links.

---
key: 4.1
title: What a Router Does
description: Why a switch can't join two networks, how a router decides where every packet goes, and how to read its routing table.
objectives: 4.1
---

## Switches Stay Home, Routers Travel

### One network vs many

A switch connects devices **on the same network**. It forwards frames using MAC addresses and never looks further than the local network. The moment traffic has to leave, for another office, another building or the internet, it needs a **router**.

A router joins **different IP networks**. Each of its interfaces sits on a different network, and it passes **packets** between them based on the **destination IP address**. That's why every PC has a default gateway: it's the address of the router interface on the PC's own network, the way out.

? [s41-join] Which device joins two different IP networks together?
( ) A switch
(x) A router
( ) A network card
( ) A cable

### What happens to a packet

When a packet arrives, the router:

- Reads the **destination IP address**.
- Looks it up in its **routing table**, a list of networks it knows how to reach.
- Sends the packet out of the matching interface, or to the next router along the way.
- Drops it if nothing matches. A router never guesses.

Every router a packet crosses is one **hop**. That's what `tracert` showed you in Module 1: one line per hop.

? [s41-lookup] Which address does a router read to decide where a packet goes? = destination ip address | the destination ip address | destination ip | destination address | the destination address | destination

## The Routing Table

### Reading show ip route

`show ip route` shows what a router knows. On a router joining two offices:

```cli
R1# show ip route
Gateway of last resort is not set

      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks
C        192.168.1.0/24 is directly connected, GigabitEthernet0/0
L        192.168.1.1/32 is directly connected, GigabitEthernet0/0
      192.168.2.0/24 is variably subnetted, 2 subnets, 2 masks
C        192.168.2.0/24 is directly connected, GigabitEthernet0/1
L        192.168.2.1/32 is directly connected, GigabitEthernet0/1
```

The letter at the start of each line says where the route came from:

- **C**: connected. The router has an interface on that network, so it knows it automatically.
- **L**: local. The router's own address on that interface (always a /32, a single address).
- **S**: static. A route someone typed in by hand (next lesson).
- **S\***: a static **default route**, used for anything not otherwise listed.

You don't have to configure anything to get **C** and **L** routes: give an interface an address, bring it up, and they appear.

? [s41-connected] In show ip route, which letter marks a directly connected network? = C | c

? [s41-nomatch] A packet arrives for a network that isn't in the routing table, and there's no default route. What does the router do?
( ) Sends it out of every interface
( ) Sends it back to the sender
(x) Drops it
( ) Keeps it until a route appears

### Most specific wins

Sometimes more than one route matches. The router always picks the **most specific** one, the route with the longest prefix. A /24 beats a /16, and anything beats the default route `0.0.0.0/0`, which matches everything and so is only used when nothing better exists.

## Lesson Summary

### What to remember

- Switches connect devices on **one** network; routers join **different** networks using the **destination IP address**.
- A router looks up each packet in its **routing table**, forwards it, or drops it if nothing matches.
- `show ip route`: **C** connected, **L** local (the router's own /32), **S** static, **S\*** static default route.
- Connected routes appear by themselves when an interface has an address and is up.
- When several routes match, the **most specific** (longest prefix) wins.

---
key: 4.3
title: Static and Default Routes
description: Teaching a router about networks it isn't connected to, and the one route that sends everything else to the internet.
objectives: 4.3
---

## Networks the Router Can't See

### When connected routes aren't enough

A router only knows the networks it's plugged into. In this office, R1 has the staff network and a link to the internet provider. The provider's router, and everything behind it, is out of sight:

```cli
Staff PCs ── 192.168.10.0/24 ── R1 ── 203.0.113.0/30 ── ISP ── the internet
```

If a PC sends a packet to a website, R1 looks it up, finds nothing, and drops it. Something has to tell R1 where to send traffic for networks it isn't connected to.

### A static route

A **static route** is a route you type in by hand. It says: to reach *this network*, send packets to *that next router*.

```cli
R1(config)# ip route 172.16.0.0 255.255.0.0 203.0.113.1
```

Read it left to right: for the network `172.16.0.0` with mask `255.255.0.0`, the **next hop** is `203.0.113.1`. The next hop must be on a network the router is directly connected to: it's the neighbour the packet is handed to.

? [s43-static] In ip route 172.16.0.0 255.255.0.0 203.0.113.1, what is 203.0.113.1?
( ) The network being reached
( ) The router's own address
(x) The next hop: the neighbouring router to send packets to
( ) The DNS server

## The Default Route

### Everything else, that way

Nobody can type in a route for every network on the internet. Instead, a small office uses a **default route**: a route that matches **every** destination, used only when nothing more specific does.

```cli
R1(config)# ip route 0.0.0.0 0.0.0.0 203.0.113.1
```

`0.0.0.0 0.0.0.0` means "any network". In the routing table it shows as **S\*** and becomes the **gateway of last resort**:

```cli
R1# show ip route
Gateway of last resort is 203.0.113.1 to network 0.0.0.0

S*    0.0.0.0/0 [1/0] via 203.0.113.1
C     192.168.10.0/24 is directly connected, GigabitEthernet0/0
```

A default route does for a router what the default gateway does for a PC.

? [s43-default] Which network and mask make a default route? = 0.0.0.0 0.0.0.0 | 0.0.0.0/0 | 0.0.0.0 0.0.0.0 mask

? [s43-lastresort] What does "Gateway of last resort" in show ip route tell you?
(x) Where packets go when no other route matches
( ) The PC's default gateway
( ) The DNS server
( ) The last router that was configured

### Don't forget the way back

A ping needs a reply. If R1 can reach a network but the routers over there don't know how to get back to `192.168.10.0/24`, the reply is dropped and the ping fails. Every route needs a **return path**. Providers take care of this for your public addresses; inside your own network, it's your job.

? [s43-return] PC1 can reach a server's network through R1, but the server's router has no route back to PC1's network. What happens to PC1's ping?
( ) It works
(x) It fails: the replies have no way back
( ) It works but slowly
( ) The server's router adds a route automatically

## Lesson Summary

### What to remember

- A router only knows connected networks until you tell it more.
- A **static route**: `ip route <network> <mask> <next hop>`; the next hop is a directly connected neighbour.
- A **default route**: `ip route 0.0.0.0 0.0.0.0 <next hop>`, shown as **S\***, the **gateway of last resort**.
- More specific routes always win over the default route.
- Every path needs a **return path**, or replies are dropped.

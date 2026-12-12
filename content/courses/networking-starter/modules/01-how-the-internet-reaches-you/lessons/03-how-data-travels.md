---
key: 1.3
title: How Data Travels
description: Packets, MAC addresses and the default gateway: what really happens when one device sends data to another, on the same network and across networks.
objectives: 1.3
---

## Data Moves in Packets

### Small pieces, not one big file

When you send a photo, it doesn't travel as one big lump. It is split into many small pieces called **packets**. Each packet carries a piece of the data plus a **header** with the source and destination IP addresses, like an envelope with "from" and "to" written on it.

The receiving device puts the packets back together. Splitting data up means many conversations can share the same cables at once, and if one packet is lost, only that piece has to be sent again.

? [s13-packet] What does each packet carry besides a piece of the data?
( ) A copy of the whole file
(x) A header with the source and destination addresses
( ) The sender's password
( ) Nothing else

## Inside One Network

### MAC addresses

Besides its IP address, every network card has a **MAC address** burned in at the factory, for example `00:1A:2B:3C:4D:5E`. Switches use MAC addresses to deliver data inside one network.

So a device has two addresses that do two different jobs:

- The **IP address** says where the data is going overall, possibly across the world.
- The **MAC address** says which device on this network should receive it next.

### Finding a neighbour's MAC address

Suppose PC-A (`192.168.1.10`) wants to send to PC-C (`192.168.1.11`). PC-A sees from the mask that PC-C is on its own network, so it can deliver directly. But it needs PC-C's MAC address first.

PC-A shouts to the whole network: "Who has 192.168.1.11?" That question is an **ARP** request, and it goes to every device as a **broadcast**. PC-C answers with its MAC address, PC-A remembers it, and the data goes straight to PC-C through the switch.

? [s13-arp] Which protocol finds the MAC address that belongs to an IP address on the same network? = ARP | address resolution protocol

## Leaving the Network

### The default gateway

Now PC-A wants to reach PC-B (`192.168.2.10`), which is on a **different** network. PC-A can't reach it directly. Instead it sends the packet to its **default gateway**: the router on its own network, here `192.168.1.1`.

Every device needs a default gateway to talk to anything outside its own network, including the internet. If the gateway is missing or wrong, the device can still reach its neighbours but nothing beyond them. This is one of the most common faults you will fix in real jobs.

? [s13-gateway] A PC can reach other PCs on its own network but not the internet. What setting is the most likely culprit? = default gateway | the default gateway | gateway

### Hop by hop

The router looks at the packet's destination IP address, checks its **routing table** (its list of networks it knows how to reach) and sends the packet out of the right interface. On a big network the packet passes through several routers; each one is called a **hop**.

Loading a web page works exactly like this: your phone sends packets to your home router, which passes them to your provider's routers, and hop by hop they reach the web server and its replies come back.

```walkthrough PC-A sends to PC-B on another network
devices: PC-A | S1 | R1 | S2 | PC-B
---
at: PC-A
title: PC-A checks where PC-B is
IP: 192.168.1.10 > 192.168.2.10
text: The mask says 192.168.2.10 is on a different network, so PC-A can't deliver it directly. It will hand it to its default gateway, 192.168.1.1.
---
at: PC-A > S1
title: Addressed to the gateway's MAC address
IP: 192.168.1.10 > 192.168.2.10
MAC: PC-A > R1
text: The IP addresses name the final destination. The MAC addresses only cover this one step: from PC-A to R1.
---
at: S1 > R1
title: The switch passes it to the router
IP: 192.168.1.10 > 192.168.2.10
MAC: PC-A > R1
text: S1 only looks at the MAC address. It doesn't care where the data is going after the router.
---
at: R1
title: R1 reads the destination IP address
IP: 192.168.1.10 > 192.168.2.10
MAC: R1 > PC-B
text: R1 finds 192.168.2.0 in its routing table, connected on its other interface. It puts new MAC addresses on for the next step. That's one hop.
---
at: R1 > S2
title: Out of the other interface
IP: 192.168.1.10 > 192.168.2.10
MAC: R1 > PC-B
text: Same IP addresses as when it started. Only the MAC addresses changed.
---
at: S2 > PC-B
title: Delivered
IP: 192.168.1.10 > 192.168.2.10
MAC: R1 > PC-B
text: PC-B's reply makes the same trip backwards, through its own default gateway.
```

? [s13-hop] Each router a packet passes through on its way is called a: = hop | a hop

## Lesson Summary

### What to remember

- Data travels in **packets**, each with a header holding the source and destination IP addresses.
- Devices also have a **MAC address**; switches use it to deliver data inside one network.
- **ARP** finds the MAC address for an IP address on the same network, using a broadcast.
- To reach another network, a device sends to its **default gateway** (its router).
- Routers forward packets **hop by hop** using their **routing table**.

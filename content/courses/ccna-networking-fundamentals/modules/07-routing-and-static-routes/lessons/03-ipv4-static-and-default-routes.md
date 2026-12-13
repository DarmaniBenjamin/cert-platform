---
key: 7.3
title: IPv4 Static and Default Routes
description: Configure static network routes with a next hop or an exit interface, and default routes, then verify them and trace why a packet is or isn't delivered.
lab: static-routing
labTasks: all
objectives: 3.3, 3.3.a, 3.3.b
labObjectives:
- Address the LAN interfaces of two routers
- Address the point-to-point link between them
- Add static routes so each router reaches the other's LAN
- Verify end-to-end connectivity
- Replace a specific route with a default route
---

## Why Static Routes?

### When they make sense

A router only knows its connected networks until you tell it about others. **Static routes** are entered by hand. They are:

- **simple and predictable**, with no routing protocol traffic or CPU use;
- **secure**, since nothing is advertised;
- but **don't adapt**: if a link fails, a static route keeps pointing at it (unless its next hop becomes unreachable), and every change must be made by hand on every router.

They suit small networks, **stub** sites with only one way out, default routes to an ISP, and backup routes. Larger networks use a dynamic protocol such as OSPF.

? [l73-stub] What is a stub network?
(x) A network with only one way in and out
( ) A network running OSPF
( ) A network with no hosts
( ) A network that uses only IPv6

## Configuring a Network Route

### The command

```cli
R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.0.2
```

That reads: "to reach **192.168.2.0/24**, send packets to **10.0.0.2**". The destination is the **network** address and **mask** (not a prefix length), and the last part is the **next hop**: the address of the neighbouring router, which must be on a subnet R1 is connected to.

There are three ways to give the target:

- **Next-hop IP** (`... 10.0.0.2`): the router looks up 10.0.0.2 in its table to find the exit interface (a recursive lookup). The most common form.
- **Exit interface** (`... GigabitEthernet0/1`): the network is treated as if it were directly connected out of that interface. Fine on a point-to-point serial link; on Ethernet it makes the router ARP for every destination, so avoid it there.
- **Fully specified** (`... GigabitEthernet0/1 10.0.0.2`): both. Safest on Ethernet.

A static route only appears in the table if its next hop is reachable, or its exit interface is up.

### Both directions

Routing is **one-way** per router. R1 needs a route to R2's LAN, and R2 needs a route **back** to R1's LAN. Forgetting the return route is the most common reason a ping fails although "the route is there".

The lab for this lesson has two sites joined by 10.0.0.0/30. Address the routers first.

[task 1]

[task 2]

Then add a static route on each router to the other's LAN.

[task 3]

[task 4]

![Two routers with a static route configured on each, so the ping and its reply can both be routed](media/ccna-static-routes.svg)

? [l73-syntax] Write the command on R2 that reaches 192.168.1.0/24 through 10.0.0.1. = ip route 192.168.1.0 255.255.255.0 10.0.0.1

? [l73-return] R1 has a route to 192.168.2.0/24 but PC1 still can't ping PC2. The ping reaches R2. What is most likely missing?
( ) An ARP entry on PC1
(x) R2's route back to 192.168.1.0/24
( ) A default gateway on R1
( ) ip routing on R1

### Verifying

```cli
R1# show ip route static
S     192.168.2.0/24 [1/0] via 10.0.0.2
```

`[1/0]` is AD 1, metric 0. Then test with `ping` and `traceroute` from the routers and `tracert` from a PC to see each hop.

### Following the packet

```walkthrough PC1 pings PC2 across two routers
devices: PC1 | R1 | R2 | PC2
---
at: PC1
title: The destination is on another network
IP: 192.168.1.10 > 192.168.2.10 (TTL 128)
text: PC2 isn't on PC1's subnet, so PC1 sends the packet to its default gateway, R1 (192.168.1.1).
---
at: PC1 > R1
title: The frame is addressed to the gateway
Ethernet: PC1 MAC > R1 G0/0 MAC
IP: 192.168.1.10 > 192.168.2.10 (TTL 128)
text: The destination IP is PC2, but the destination MAC is R1's, because R1 is the next hop.
---
at: R1
title: R1 looks up 192.168.2.10
Route: S 192.168.2.0/24 via 10.0.0.2, out G0/1
IP: 192.168.1.10 > 192.168.2.10 (TTL 127)
text: R1 removes the Ethernet frame, matches the static route, and lowers the TTL by one.
---
at: R1 > R2
title: A new frame for the next link
Ethernet: R1 G0/1 MAC > R2 G0/1 MAC
IP: 192.168.1.10 > 192.168.2.10 (TTL 127)
text: Each hop gets a new Ethernet header. The IP addresses inside never change.
---
at: R2
title: R2 finds PC2's network connected
Route: C 192.168.2.0/24, G0/0
IP: 192.168.1.10 > 192.168.2.10 (TTL 126)
text: 192.168.2.0/24 is directly connected, so R2 delivers to PC2 itself, using ARP to learn PC2's MAC if needed.
---
at: R2 > PC2
title: Delivered
Ethernet: R2 G0/0 MAC > PC2 MAC
IP: 192.168.1.10 > 192.168.2.10 (TTL 126)
text: PC2's reply goes back the same way, which only works because R2 has its own static route to 192.168.1.0/24.
```

## Default Routes

### One route for everything else

A **default route** matches every destination (0.0.0.0/0) and is used when nothing more specific matches:

```cli
R1(config)# ip route 0.0.0.0 0.0.0.0 10.0.0.2
```

It appears as `S* 0.0.0.0/0 [1/0] via 10.0.0.2`, and the table header shows `Gateway of last resort is 10.0.0.2 to network 0.0.0.0`.

Default routes are perfect for a stub router: a branch with one link to head office, or an edge router with one link to the ISP. One line replaces a route to every other network.

Replace one of your specific routes with a default route and check that PC1 still reaches PC2.

[task 5]

![An edge router with a default route pointing at the ISP](media/ccna-default-route.svg)

? [l73-default-cmd] Which command creates a default route via 203.0.113.1? = ip route 0.0.0.0 0.0.0.0 203.0.113.1

? [l73-star] What does the asterisk in "S* 0.0.0.0/0" mean? = candidate default | candidate default route | default route

## Troubleshooting Static Routes

### A checklist

When a static route doesn't work:

- Is it in the table? `show ip route static`. If not, the next hop isn't reachable or the exit interface is down.
- Is the **network address and mask** right? A typo such as 192.168.20.0 instead of 192.168.2.0 sends nothing anywhere useful.
- Is the **next hop** the neighbour's address on the **shared** link, not a remote address?
- Is there a **return route** on the far router?
- Does a **more specific** route elsewhere take priority (longest prefix match)?

## Lesson Summary

### What to remember

- `ip route NETWORK MASK NEXT-HOP` (or exit interface, or both). The next hop must be on a connected subnet.
- Static routes have **AD 1** and appear as `S ... [1/0]`.
- Every path needs routes in **both directions**.
- **Default route**: `ip route 0.0.0.0 0.0.0.0 NEXT-HOP`, shown as `S*` and as the **gateway of last resort**.
- Static routes are simple and secure, but don't adapt to changes.

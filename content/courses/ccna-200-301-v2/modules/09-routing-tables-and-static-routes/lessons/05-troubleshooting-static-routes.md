---
key: 9.5
title: Troubleshooting Static Routes
description: Follow a packet hop by hop with traceroute and the routing table, then fix the classic static route faults - an unreachable next hop, a route on the wrong router, a wrong mask, and a missing route back.
lab: ts-static-routing
labTasks: all
objectives: 3.2, 3.2.a, 3.2.b
labObjectives:
- Trace the path and read each router's routing table
- Fix a static route whose next hop isn't on any of the router's networks
- Fix a route that points the wrong way
- Give the far router a default route back
- Verify end-to-end connectivity
---

## Think in Both Directions

### Every ping is two journeys

A ping only succeeds if the echo request reaches the destination **and** the reply finds its way back. With static routing, every router on the path needs a route to the destination network, and every router on the way back needs a route to the **source** network. Forgetting the return path is the most common static routing fault of all.

For each router on the path, ask:

- Does it have a route to the **destination** subnet? (`show ip route 192.168.3.10`)
- Is that route's **next hop** reachable, on a directly connected network?
- Does every router on the way back have a route to the **source** subnet?

```walkthrough A ping that dies on the way back
devices: PC1 | R1 | R2 | R3 | PC3
---
at: PC1 > R1
title: PC1 sends to its gateway
IP: 192.168.1.10 > 192.168.3.10
text: PC3 is on another network, so PC1 sends the packet to R1.
---
at: R1 > R2
title: R1 has a static route to 192.168.3.0/24 via R2
IP: 192.168.1.10 > 192.168.3.10
Route used: S 192.168.3.0/24 [1/0] via 10.0.12.2
text: The longest match in R1's table points at R2.
---
at: R2 > R3
title: R2 has a route too
IP: 192.168.1.10 > 192.168.3.10
Route used: S 192.168.3.0/24 [1/0] via 10.0.23.2
text: So far so good: the echo request is on its way.
---
at: R3 > PC3
title: R3 delivers it on its LAN
IP: 192.168.1.10 > 192.168.3.10
Route used: C 192.168.3.0/24 is directly connected
text: PC3 receives the echo request and builds a reply.
---
at: PC3 > R3
title: The reply goes back to R3
IP: 192.168.3.10 > 192.168.1.10
text: Source and destination are swapped. Now R3 needs a route to 192.168.1.0/24.
---
at: R3
title: R3 has no route back, so it drops the reply
IP: 192.168.3.10 > 192.168.1.10
Route used: (none: no route to 192.168.1.0/24 and no default route)
text: PC1 sees "Request timed out", not "unreachable", which is the clue that the outbound path worked. One default route on R3 pointing at R2 fixes it.
```

? [l95-timeout] PC1's ping to PC3 times out, but traceroute from PC1 shows every router up to R3. What is the most likely fault?
( ) R1 has no route to PC3's network
(x) A router on the way back has no route to PC1's network
( ) PC1 has the wrong default gateway
( ) R3's LAN interface is shut down

## The Classic Faults

### Next hop that isn't reachable

A static route's next hop must be an address on one of the router's **connected** networks (or reachable through another route). A typo such as `10.0.21.2` instead of `10.0.12.2` leaves the route out of the routing table entirely: it appears in the running config but not in `show ip route`.

```cli
R1# show running-config | include ip route
ip route 192.168.3.0 255.255.255.0 10.0.21.2
R1# show ip route 192.168.3.0
% Network not in table
```

### Wrong mask or wrong network

`ip route 192.168.3.0 255.255.0.0 ...` is rejected as an inconsistent address and mask; `ip route 192.168.30.0 255.255.255.0 ...` is accepted but covers the wrong network. Compare the route with the destination's real subnet.

### Exit interface on a multi-access link

A static route with only an **exit interface** on Ethernet (`ip route 0.0.0.0 0.0.0.0 g0/1`) makes the router ARP for **every** destination and depend on proxy ARP. Use a next-hop address, or both: `ip route 0.0.0.0 0.0.0.0 g0/1 10.0.12.2`.

### A floating route that never floats

A floating static route needs an administrative distance **higher** than the primary route's: higher than 110 to back up OSPF, higher than 1 to back up another static route. With a lower AD, the "backup" is used all the time.

? [l95-not-in-table] A static route is in the running configuration but not in show ip route. What is the most likely reason?
( ) Its administrative distance is 1
(x) Its next hop isn't reachable through any connected network
( ) The route is a default route
( ) Static routes only appear after the configuration is saved

? [l95-floating] Which AD would make a static route a backup for an OSPF route? = 111 | 120 | 200 | 250 | any value above 110 | more than 110 | higher than 110

## Fix the Three Routers

### Trace, then read the tables

In this lesson's lab, R1, R2 and R3 are in a line and all routing is static. PC1 can't reach PC3. Start with tracert from PC1, then read the static routes on R1 and R2.

[task 1]

### One router at a time

R1's route to PC3's LAN points at an address that isn't on any of its networks.

[task 2]

R2's route back to R1's LAN points the wrong way.

[task 3]

R3 should send everything it doesn't know to R2 with a default route, and it has none.

[task 4]

### Verify

Ping PC3 from PC1.

[task 5]

## Lesson Summary

### What to remember

- A ping needs a route **there and back**: check every router in both directions.
- A route whose **next hop isn't reachable** stays out of the routing table, even though it's in the running config.
- `show ip route <address>` shows which route a router would use; `show running-config | include ip route` shows what was typed.
- Use a **next hop** (or exit interface plus next hop) on Ethernet, not an exit interface alone.
- A **floating** static route needs an AD higher than the route it backs up.
- "Request timed out" often means the **return path** is broken; "Destination host unreachable" from a router means it had no route forwards.

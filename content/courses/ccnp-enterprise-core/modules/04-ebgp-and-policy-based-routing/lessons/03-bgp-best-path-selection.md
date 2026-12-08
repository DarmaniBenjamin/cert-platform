---
key: 4.3
title: BGP Path Attributes and Best Path Selection
description: The attribute categories, weight, local preference, AS_PATH, origin, MED and next hop, and the order in which a Cisco router compares them to choose one best path.
lab: none
objectives: 3.2.c
---

## Path Attributes

### Four categories

Every BGP path carries **attributes**. RFC 4271 sorts them into four categories:

- **Well-known mandatory:** every BGP router understands them and every update includes them. **AS_PATH**, **NEXT_HOP**, **ORIGIN**.
- **Well-known discretionary:** every router understands them, but they are optional in an update. **LOCAL_PREF** (sent only to iBGP neighbours), ATOMIC_AGGREGATE.
- **Optional transitive:** not every implementation understands them, but they are passed on. **COMMUNITY**, AGGREGATOR.
- **Optional non-transitive:** passed to the next AS only, not beyond. **MED** (MULTI_EXIT_DISC).

**Weight** is not a BGP attribute at all: it is **Cisco-specific** and **local to one router**, never advertised.

## The Attributes That Matter Most

### Weight

- Cisco only, **local to the router**. Higher is better.
- Default 0 for learned routes, **32768** for routes the router originates.
- Set per neighbour (neighbor *x* weight 100) or per prefix with a route map. Use it to choose an exit on **one** router.

### Local preference

- Shared with every router **in the AS** (sent over iBGP, never to eBGP neighbours). Higher is better; default **100**.
- Set with a route map on routes received from an eBGP neighbour. Use it to choose the exit for the **whole AS**.

### AS_PATH

- The list of ASs the route crossed. **Shorter is better.**
- **AS-path prepending** (adding your own ASN several times when advertising) makes a path look longer to other ASs, so they send less traffic to you over that link. It is the most common way to influence **inbound** traffic.

### Origin

- How the route entered BGP: **i** (IGP, the network command), **e** (EGP, historic), **?** (incomplete, redistributed). Lower is better: i < e < ?.

### MED (multi-exit discriminator)

- A hint **to a neighbouring AS** about which of your links it should use to reach you. **Lower is better**; set with set metric in a route map.
- Compared by default only between paths from the **same neighbouring AS**, and not passed beyond that AS.

### NEXT_HOP

- The address to send traffic to. A path whose next hop isn't reachable through the routing table can't be used.

? [l43-weight] Which attribute is Cisco-specific and never sent to any neighbour? = weight

? [l43-lp] What is the default local preference? = 100

? [l43-med] Which statement about MED is true?
( ) Higher MED is preferred
(x) It suggests to a neighbouring AS which entry link to use, and lower is preferred
( ) It is shared with every AS on the internet
( ) It is checked before local preference

## The Best Path Algorithm

### Cisco's order

When a router has several valid paths to a prefix (next hop reachable), it compares them in this order and stops at the first difference:

- **1. Weight:** highest.
- **2. Local preference:** highest.
- **3. Locally originated:** a path from this router's own network, aggregate or redistribution beats a learned one.
- **4. AS_PATH:** shortest.
- **5. Origin:** lowest (i, then e, then ?).
- **6. MED:** lowest (only between paths from the same neighbouring AS by default).
- **7. eBGP over iBGP.**
- **8. Lowest IGP metric** to the next hop.
- **9. Oldest** eBGP path (the most stable), on IOS.
- **10. Lowest router ID** of the neighbour.
- **11. Lowest neighbour address.**

A common memory aid for the first steps: **"We Love Oranges AS Oranges Mean Pure Refreshment"**: Weight, Local preference, Originate, AS path, Origin, MED, Paths (external over internal), Router ID.

### Reading the decision

```cli
R1# show ip bgp 203.0.113.0
BGP routing table entry for 203.0.113.0/24, version 4
Paths: (2 available, best #1, table default)
  65002 65004
    10.0.12.2 from 10.0.12.2 (2.2.2.2)
      Origin IGP, localpref 100, valid, external, best
  65003 65004
    10.0.13.2 from 10.0.13.2 (3.3.3.3)
      Origin IGP, localpref 100, valid, external
```

Same weight (0), same local preference, both learned, same AS_PATH length, same origin, MEDs from different ASs (not compared), both eBGP. The tie is broken in the last steps. On a real router the **older** path usually wins, so the result depends on which session came up first; the simulator, like a router configured with bgp bestpath compare-routerid, goes straight to the **lowest router ID**: 2.2.2.2. Leaving the choice to timing or a router ID is rarely what you want, which is why the next lessons set attributes on purpose.

? [l43-order] Which attribute is compared first by a Cisco router?
(x) Weight
( ) Local preference
( ) AS_PATH length
( ) MED

? [l43-tie] Two eBGP paths have equal weight, local preference, AS_PATH length, origin and MED. What decides next on IOS?
( ) The lowest neighbour address
(x) The oldest path, then the lowest neighbour router ID
( ) The highest local preference
( ) Random choice

## Outbound and Inbound Traffic

### Which knob for which direction

- **Outbound** (traffic leaving your AS): you decide, by choosing which path to use. **Weight** (one router) or **local preference** (whole AS).
- **Inbound** (traffic coming to you): the other AS decides. You can only **influence** it, by making one path look worse: **AS-path prepending**, **MED** (only towards one neighbouring AS) or BGP communities the ISP supports.

## Summary

### What to remember

- Well-known mandatory: AS_PATH, NEXT_HOP, ORIGIN. Well-known discretionary: LOCAL_PREF. Optional transitive: COMMUNITY. Optional non-transitive: MED. Weight is Cisco-only and local.
- Order: **weight (high) → local preference (high) → local origin → AS_PATH (short) → origin (i<e<?) → MED (low) → eBGP over iBGP → IGP metric → oldest → router ID → neighbour address**.
- Outbound: weight and local preference. Inbound: prepending and MED.

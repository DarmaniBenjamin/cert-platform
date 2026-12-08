---
key: 4.5
title: Influencing BGP Path Selection
description: A dual-homed customer takes control of its traffic, using local preference and weight for traffic leaving and AS-path prepending for traffic coming back, and proves the result with show ip bgp and traceroute.
lab: bgp-path-selection
labTasks: all
objectives: 3.2.c
labObjectives:
- Read why BGP chose a path with show ip bgp and show ip bgp prefix
- Prefer one ISP for all traffic with local preference set by an inbound route map
- Override local preference for one prefix with weight, keeping other routes with a catch-all entry
- Influence return traffic with AS-path prepending
- Prove the forwarding paths with traceroute
---

## The Scenario

### One customer, two ISPs

R1 (AS 65001) has two ISP connections: ISP1 is R2 (AS 65002) on 10.0.12.0/30 and ISP2 is R3 (AS 65003) on 10.0.13.0/30. Both ISPs connect to R4 (AS 65004), which advertises 203.0.113.0/24 and 198.51.100.0/24. R1 advertises its LAN, 192.168.1.0/24.

The policy the business wants:

- Traffic to **203.0.113.0/24** leaves through **ISP2** (the new, faster circuit).
- Traffic to **198.51.100.0/24** stays on **ISP1** (a partner network directly attached to ISP1's backbone).
- Traffic coming **back** to 192.168.1.0/24 arrives through **ISP2**.

## Reading the Starting Point

```cli
R1# show ip bgp
     Network          Next Hop            Metric LocPrf Weight Path
 *>  192.168.1.0      0.0.0.0                  0         32768 i
 *>  198.51.100.0     10.0.12.2                              0 65002 65004 i
 *                    10.0.13.2                              0 65003 65004 i
 *>  203.0.113.0      10.0.12.2                              0 65002 65004 i
 *                    10.0.13.2                              0 65003 65004 i
```

Every attribute is equal until the last steps of the algorithm, so ISP1 wins both prefixes only because of a tie-breaker. show ip bgp 203.0.113.0 lists both paths and marks the winner as best.

[task 1]

## Outbound: Local Preference

### Prefer ISP2 for everything

Local preference is checked right after weight, and an inbound route map is where you set it:

```cli
R1(config)# route-map ISP2-IN permit 10
R1(config-route-map)# set local-preference 200
R1(config-route-map)# exit
R1(config)# router bgp 65001
R1(config-router)# neighbor 10.0.13.2 route-map ISP2-IN in
R1(config-router)# do clear ip bgp * soft in
```

The route map has no match clause, so it matches every route from ISP2. Now both prefixes have local preference 200 through ISP2 and 100 through ISP1. In a larger AS, every iBGP router would learn the 200 too and send its traffic to R1's ISP2 link: that's the point of local preference.

[task 2]

? [l45-lp-scope] R1 sets local preference 200 on routes from ISP2. Which routers use that value?
( ) Only R1
(x) Every router in AS 65001 that learns the route over iBGP
( ) The ISP2 routers
( ) Every router on the internet

## Outbound: Weight for One Prefix

### Overriding local preference

198.51.100.0/24 must stay on ISP1. Weight is compared **before** local preference, so a higher weight on ISP1's path for that one prefix wins even though ISP2's path has local preference 200:

```cli
R1(config)# ip prefix-list NET-198 permit 198.51.100.0/24
R1(config)# route-map ISP1-IN permit 10
R1(config-route-map)# match ip address prefix-list NET-198
R1(config-route-map)# set weight 200
R1(config-route-map)# route-map ISP1-IN permit 20
R1(config-route-map)# exit
R1(config)# router bgp 65001
R1(config-router)# neighbor 10.0.12.2 route-map ISP1-IN in
```

Sequence 20 is essential. Without it, the implicit deny drops every route from ISP1 except 198.51.100.0/24, and R1 loses its backup path to everything else.

```cli
R1# show ip bgp
     Network          Next Hop            Metric LocPrf Weight Path
 *>  198.51.100.0     10.0.12.2                            200 65002 65004 i
 *                    10.0.13.2                     200      0 65003 65004 i
 *>  203.0.113.0      10.0.13.2                     200      0 65003 65004 i
 *                    10.0.12.2                              0 65002 65004 i
```

> Note: Weight only affects R1. If the company had two edge routers, local preference (shared over iBGP) would be the right tool for both decisions.

[task 3]

? [l45-weight] For 198.51.100.0/24, ISP1's path has weight 200 and local preference 100; ISP2's has weight 0 and local preference 200. Which path wins? = ISP1 | ISP1's path

## Inbound: AS-Path Prepending

### Asking the internet to use ISP2

R1 can't decide how R4 reaches it; R4 chooses. Today R4 sees two equally long paths and picks the one through ISP1:

```cli
R4# show ip bgp
     Network          Next Hop            Metric LocPrf Weight Path
 *>  192.168.1.0      10.0.24.1                              0 65002 65001 i
 *                    10.0.34.1                              0 65003 65001 i
```

Make the path through ISP1 look longer by prepending R1's own AS when advertising to ISP1:

```cli
R1(config)# route-map PREPEND permit 10
R1(config-route-map)# set as-path prepend 65001 65001
R1(config-route-map)# exit
R1(config)# router bgp 65001
R1(config-router)# neighbor 10.0.12.2 route-map PREPEND out
R1(config-router)# do clear ip bgp * soft out
```

```cli
R4# show ip bgp
     Network          Next Hop            Metric LocPrf Weight Path
 *>  192.168.1.0      10.0.34.1                              0 65003 65001 i
 *                    10.0.24.1                              0 65002 65001 65001 65001 i
```

Always prepend **your own** AS (a router may reject paths containing someone else's AS it doesn't expect). Prepending is a request, not a command: if R4 had a higher local preference for ISP1, it would ignore the length.

[task 4]

? [l45-inbound] Which tool can a customer use to influence how other ASs send traffic back to it?
( ) Weight
( ) Local preference
(x) AS-path prepending
( ) An inbound route map

## Proving It

From PC1, tracert 203.0.113.1 goes through 10.0.13.2 (ISP2) and tracert 198.51.100.1 through 10.0.12.2 (ISP1).

[task 5]

## Summary

### What to remember

- **Outbound**, whole AS: local preference set by an **inbound** route map (higher wins, default 100).
- **Outbound**, one router: weight, compared **before** local preference (higher wins).
- **Inbound**: AS-path prepending with an **outbound** route map (shorter path wins at the other AS); MED towards a single neighbouring AS.
- Route maps with a match need a catch-all permit entry, or the implicit deny drops everything else.
- Re-apply policy with clear ip bgp * soft in/out.

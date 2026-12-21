---
key: 6.1
title: Same Subnet? Which Route?
description: Deciding whether two hosts can talk directly, and how a router uses subnetting to pick the most specific route.
objectives: 6.1
---

## Are They on the Same Subnet?

### The everyday question

"PC-A can't reach PC-B" often comes down to one question: are they on the same subnet? Hosts on the same subnet talk directly. Hosts on different subnets need a router.

The quick method: work out the **network and broadcast** for one host, then check whether the other host falls between them. Both must use the **same mask**.

```cli
10.5.5.60/27 and 10.5.5.70/27
/27 → block 32 → first host is in 10.5.5.32 – 10.5.5.63
70 is outside that range → different subnets (70 is in 10.5.5.64/27)
```

Notice that 60 and 70 are only ten apart, yet they are on different subnets. Closeness means nothing; the block boundaries decide.

? [sm61-same1] With a /27 mask, are 10.5.5.60 and 10.5.5.70 on the same subnet? = no

? [sm61-same2] With a /22 mask, are 172.16.1.10 and 172.16.3.250 on the same subnet? = yes

[drill same-subnet 5]

## Longest Prefix Match

### How a router chooses

A routing table often has several routes that all contain the destination, such as a /16, a /24 and a /28. The router always uses the **most specific** one: the route with the **longest prefix** that still contains the destination. Administrative distance and metric only decide between routes to the **same** prefix.

```cli
O    10.1.0.0/16  via 192.168.1.1
S    10.1.1.0/24  via 192.168.1.2
R    10.1.1.0/28  via 192.168.1.3
```

- A packet to **10.1.1.5**: matches all three (10.1.1.0/28 covers .0 to .15). Longest is /28 → via 192.168.1.3.
- A packet to **10.1.1.20**: the /28 ends at .15, so only the /24 and /16 match. Longest is /24 → via 192.168.1.2.
- A packet to **10.1.9.9**: only the /16 matches → via 192.168.1.1.

The trap is the second case: an address just past the end of the most specific route. Subnetting tells you where each route ends.

? [sm61-lpm1] Using the table above, which next hop is used for 10.1.1.20? = 192.168.1.2

? [sm61-lpm2] Using the table above, which next hop is used for 10.1.1.14? = 192.168.1.3

[drill longest-match 4]

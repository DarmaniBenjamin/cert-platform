---
key: 5.1
title: How Big? Sizing a Subnet for Its Hosts
description: Choosing the smallest prefix that holds a given number of hosts, and why "smallest" matters.
objectives: 5.1
---

## From Hosts to Prefix

### The question every design starts with

So far you were given a prefix and asked about the subnet. Design works the other way round: "this LAN has 45 devices, which subnet should it get?" The answer is the **smallest** subnet that fits, so no addresses are wasted.

The method:

1. Add **2** to the number of hosts (for the network and broadcast addresses).
2. Find the first **power of 2** that is at least that number. That is the subnet's size.
3. The power is the number of **host bits**; the prefix is **32 − host bits**.

```cli
45 hosts → 45 + 2 = 47 → first power of 2 ≥ 47 is 64 = 2^6
6 host bits → /26 (255.255.255.192), 62 usable hosts
```

```cli
500 hosts → 502 → 512 = 2^9 → 9 host bits → /23, 510 usable hosts
```

Powers of 2 worth knowing: 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096.

> Note: Don't forget the router. The default gateway uses one of the host addresses, so a LAN of 30 PCs plus its router needs 31 hosts, which doesn't fit in a /27 (30 hosts). Always count every device that needs an address.

? [sm51-45] What prefix is the smallest subnet for 45 hosts? = /26 | 26

? [sm51-500] What prefix is the smallest subnet for 500 hosts? = /23 | 23

? [sm51-62] A LAN has exactly 62 hosts. Which prefix fits it with no address to spare? = /26 | 26

? [sm51-router] A LAN has 30 PCs and one router interface. What is the smallest prefix? = /26 | 26

? [sm51-link] What is the smallest prefix for a link between two routers, if /31 is not allowed?
( ) /32
(x) /30
( ) /29
( ) /28

## Practise

[drill hosts-needed 5]

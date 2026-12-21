---
key: 7.2
title: Subnetting IPv6: From /48 to /64
description: Global routing prefix, subnet ID and interface ID, and how to number your /64 subnets in hex.
objectives: 7.2
---

## The Standard Layout

### Three parts, on group boundaries

A typical organisation gets a **/48** from its ISP. Every LAN is a **/64**. That leaves a neat layout:

```cli
2001:0db8:acad : 000a : 0000:0000:0000:0001
|-- 48 bits ---| 16b  |------ 64 bits ------|
 global routing  subnet      interface ID
 prefix (ISP)    ID (you)    (the host)
```

- The first **3 groups** (48 bits) come from the ISP.
- The **4th group** (16 bits) is the **subnet ID**. You choose it.
- The last **4 groups** (64 bits) are the **interface ID**, one per device.

16 bits of subnet ID gives **2^16 = 65,536** subnets, each a /64. You will not run out.

? [sm72-subnets] How many /64 subnets fit in one /48? = 65536 | 65,536

? [sm72-group] Which group of a /64 address holds the subnet ID when the site has a /48? = 4 | 4th | fourth | the fourth

## Numbering Subnets

### The subnet ID is hex

To make subnet number N, put N **in hex** into the 4th group. Subnets 0 to 9 look the same as decimal, but subnet 10 is `a`, 16 is `10`, and 255 is `ff`:

```cli
Site 2001:db8:acad::/48
Subnet 1   → 2001:db8:acad:1::/64
Subnet 10  → 2001:db8:acad:a::/64
Subnet 16  → 2001:db8:acad:10::/64
Subnet 255 → 2001:db8:acad:ff::/64
```

Decimal to hex for small numbers: divide by 16. 200 = 12 × 16 + 8 → c8.

[interactive ipv6-prefix]

? [sm72-ten] What is the /64 prefix for subnet 10 of 2001:db8:acad::/48? = 2001:db8:acad:a::/64 | 2001:db8:acad:a::

? [sm72-200] What is 200 in hex? = c8 | C8

> Note: Some designs use a /56 per site instead (8 bits of subnet ID, 256 subnets). The idea is the same, only the subnet ID is shorter. LANs stay /64 because SLAAC needs a 64-bit interface ID.

---
key: 2.2
title: Prefix Lengths and Dotted-Decimal Masks
description: Switching between /26 and 255.255.255.192 in your head, and counting host bits from the prefix.
objectives: 2.2
---

## Two Ways to Write a Mask

### Slash notation

Writing out 255.255.255.192 is slow, so we usually just count the ones: **/26** means "26 ones, then zeros". This is called **prefix length** or **CIDR notation**. You will see both forms everywhere:

```cli
R1(config-if)# ip address 192.168.10.65 255.255.255.192     ! IOS wants the dotted mask
R1# show ip route
C     192.168.10.64/26 is directly connected, GigabitEthernet0/0   ! the route table shows /26
```

## Prefix to Mask

### Count in eights

1. Every full **8** ones is an octet of **255**.
2. The leftover ones (prefix minus the full eights) go into the next octet, using the running totals from Module 1: 1 = 128, 2 = 192, 3 = 224, 4 = 240, 5 = 248, 6 = 252, 7 = 254.
3. Every octet after that is **0**.

Example, **/20**: 20 = 8 + 8 + 4. Two octets of 255, then 4 ones = 240, then 0. So /20 = **255.255.240.0**.

Example, **/27**: 27 = 8 + 8 + 8 + 3. Three octets of 255, then 3 ones = 224. So /27 = **255.255.255.224**.

? [sm22-p20] Write /20 as a dotted-decimal mask. = 255.255.240.0

? [sm22-p29] Write /29 as a dotted-decimal mask. = 255.255.255.248

? [sm22-p12] Write /12 as a dotted-decimal mask. = 255.240.0.0

## Mask to Prefix

### Count the ones back

Go the other way: each 255 is 8, then add the number of ones in the next octet (192 = 2, 224 = 3, 240 = 4, 248 = 5, 252 = 6, 254 = 7).

Example: **255.255.255.248** = 8 + 8 + 8 + 5 = **/29**. Example: **255.255.192.0** = 8 + 8 + 2 = **/18**.

? [sm22-m252] What prefix length is 255.255.255.252? = /30 | 30

? [sm22-m192] What prefix length is 255.255.192.0? = /18 | 18

## Host Bits and Host Count

### 2 to the power of the host bits, minus 2

Host bits = **32 − prefix**. The number of addresses in the subnet is **2^(host bits)**. Two of them can't be given to devices: the first (the network address) and the last (the broadcast). So:

**Usable hosts = 2^(host bits) − 2**

```cli
/24: 8 host bits → 256 addresses → 254 usable hosts
/26: 6 host bits →  64 addresses →  62 usable hosts
/30: 2 host bits →   4 addresses →   2 usable hosts
```

> Note: Two special cases. A **/31** has 2 addresses and no network or broadcast address; it is used only on point-to-point links between two routers. A **/32** is a single address, used for loopbacks and host routes.

? [sm22-hosts27] How many usable hosts does a /27 subnet have? = 30

? [sm22-hosts22] How many usable hosts does a /22 subnet have? = 1022 | 1,022

[drill mask 5]

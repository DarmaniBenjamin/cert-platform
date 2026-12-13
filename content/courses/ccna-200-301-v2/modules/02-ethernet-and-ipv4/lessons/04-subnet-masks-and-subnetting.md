---
key: 2.4
title: Subnet Masks and Subnetting
description: How subnet masks and prefix lengths define networks, and a fast, reliable method to find the network address, broadcast address, host range and host count for any subnet.
lab: none
objectives: 1.3
---

## Subnet Masks and Prefix Lengths

### Marking where the network ends

A **subnet mask** is a 32-bit value that marks which bits of an address are the network portion. Every network bit is `1` and every host bit is `0`, and the ones are always **contiguous** (all together on the left).

The same mask can be written two ways:

- **Dotted decimal**: `255.255.255.0`
- **Prefix length** (CIDR notation): `/24`, which simply counts the ones.

```text
/24 = 11111111.11111111.11111111.00000000 = 255.255.255.0
/26 = 11111111.11111111.11111111.11000000 = 255.255.255.192
/20 = 11111111.11111111.11110000.00000000 = 255.255.240.0
```

Because the ones are contiguous, each octet of a mask can only be one of nine values: **0, 128, 192, 224, 240, 248, 252, 254 or 255**.

? [l24-mask-26] Which subnet mask matches a /26 prefix? = 255.255.255.192

? [l24-prefix-of] What prefix length is 255.255.240.0? = /20 | 20

[drill mask 5]

### The wildcard mask

Some Cisco features, such as access lists and OSPF, use a **wildcard mask** instead: the mask with every bit flipped. The quick way to calculate it is to subtract each octet of the subnet mask from 255:

```text
255.255.255.255
-255.255.255.192   (/26)
= 0.  0.  0. 63    wildcard mask
```

? [l24-wildcard] What is the wildcard mask for 255.255.255.224? = 0.0.0.31

## Finding the Subnet: the Block Size Method

### Four steps

Given any address and prefix, you can find everything about its subnet without converting the whole address to binary:

- **Find the interesting octet**: the octet where the mask is neither 255 nor 0.
- **Find the block size**: 256 minus the mask value in that octet.
- **Find the network address**: the largest multiple of the block size that is less than or equal to the address's value in that octet. Octets to the right become 0.
- **Find the broadcast address**: one less than the next network address. Octets to the right become 255.

Hosts are everything between the network and broadcast addresses.

### Example: 192.168.10.77/27

- A /27 mask is `255.255.255.224`, so the interesting octet is the **4th**.
- Block size = 256 − 224 = **32**. Subnets start at .0, .32, .64, .96, …
- 77 falls in the block starting at **64**, so the network is `192.168.10.64`.
- The next network is .96, so the broadcast is `192.168.10.95`.
- Usable hosts: `192.168.10.65` to `192.168.10.94`.

![192.168.10.0/24 divided into eight /27 blocks of 32, with 192.168.10.77 in the .64 block](media/ccna-subnetting.svg)

### Example: 172.16.45.200/20

- A /20 mask is `255.255.240.0`, so the interesting octet is the **3rd**.
- Block size = 256 − 240 = **16**. Subnets start at .0, .16, .32, .48, …
- 45 falls in the block starting at **32**, so the network is `172.16.32.0` (the 4th octet becomes 0).
- The next network is 172.16.48.0, so the broadcast is `172.16.47.255`.
- Usable hosts: `172.16.32.1` to `172.16.47.254`.

? [l24-net-130-26] What is the network address of 10.20.30.130/26? = 10.20.30.128

? [l24-bcast-130-26] What is the broadcast address of 10.20.30.130/26? = 10.20.30.191

## How Many Hosts?

### The 2ⁿ − 2 rule

If a subnet has **h** host bits, it contains 2ʰ addresses. Two of them can't be assigned to hosts (the network and broadcast addresses), so:

**Usable hosts = 2ʰ − 2**

- /24: 8 host bits, 256 − 2 = **254** hosts
- /26: 6 host bits, 64 − 2 = **62** hosts
- /27: 5 host bits, 32 − 2 = **30** hosts
- /28: 4 host bits, 16 − 2 = **14** hosts
- /30: 2 host bits, 4 − 2 = **2** hosts, the classic size for a link between two routers
- /20: 12 host bits, 4096 − 2 = **4094** hosts

Two special cases: a **/31** can be used on point-to-point links, where both addresses are usable because a two-device link needs no network or broadcast address. A **/32** identifies one single host, used for loopbacks and host routes.

? [l24-hosts-28] How many usable host addresses does a /28 subnet provide? = 14

? [l24-p2p] Which prefix length is traditionally used for a point-to-point link between two routers, giving exactly 2 usable hosts?
( ) /24
( ) /28
(x) /30
( ) /32

### Try it yourself

Work out the network address, broadcast address, first and last usable host, and number of usable hosts for `192.168.5.100/28`. Then check your answer.

```correction Show the answer
Mask /28        = 255.255.255.240   block size 16 (4th octet)
Network address = 192.168.5.96      (96 = 6 x 16, and 96 <= 100 < 112)
Broadcast       = 192.168.5.111
First host      = 192.168.5.97
Last host       = 192.168.5.110
Usable hosts    = 2^4 - 2 = 14
```

Now practise on random addresses until finding a subnet feels routine:

[drill subnet-facts 6]

The exam also asks the same skill the other way round: given an address and its prefix, is it the **subnet** address, a **host** address or the **broadcast** address? Work out the subnet it belongs to, then check whether it is the first address, the last, or neither. Watch for addresses ending in .0 or .255: with a prefix shorter than /24 they are often ordinary hosts.

[drill address-type 4]

## Lesson Summary

### What to remember

- A subnet mask marks the network bits with contiguous ones; write it as dotted decimal (`255.255.255.192`) or a prefix (`/26`).
- Mask octets can only be **0, 128, 192, 224, 240, 248, 252, 254, 255**.
- **Wildcard mask** = 255.255.255.255 minus the subnet mask.
- **Block size method**: interesting octet, block size = 256 − mask value, network = multiple of the block at or below the address, broadcast = next network − 1.
- **Usable hosts = 2ʰ − 2**. Know /24 = 254, /26 = 62, /27 = 30, /28 = 14, /30 = 2.
- /31 is usable on point-to-point links; /32 identifies a single host.

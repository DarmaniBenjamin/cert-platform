---
key: 5.3
title: VLSM - Different Sizes for Different Needs
description: Variable-length subnet masking - fitting LANs of different sizes into one block without waste, largest first.
objectives: 5.3
---

## Why Equal Subnets Waste Addresses

### One size doesn't fit all

Imagine 192.168.50.0/24 has to cover a SALES LAN of 100 hosts, a STAFF LAN of 50, a GUEST LAN of 20 and a router link of 2. Equal subnets would need to be big enough for SALES (/25), giving only **two** subnets. Not enough.

**VLSM** (variable-length subnet masking) gives each network its own prefix, sized for its own needs.

## The Method

### Largest first, back to back

1. Size each network with the method from lesson 5.1.
2. **Sort them largest first.**
3. Give the first one the start of the block. Each next network starts at the address right **after** the previous one's broadcast.

```cli
SALES 100 hosts → /25 (128)  192.168.50.0/25    .0   – .127
STAFF  50 hosts → /26 (64)   192.168.50.128/26  .128 – .191
GUEST  20 hosts → /27 (32)   192.168.50.192/27  .192 – .223
WAN     2 hosts → /30 (4)    192.168.50.224/30  .224 – .227
Free for later: 192.168.50.228 – 192.168.50.255
```

Why largest first? A subnet must start on a multiple of its own block size. If you placed GUEST (32) first at .0 and then SALES (128), SALES couldn't start at .32 because 32 isn't a multiple of 128. It would have to jump to .128, leaving a gap. Largest first means every block lands on a valid boundary automatically, and you just keep adding block sizes.

? [sm53-order] In VLSM, which network do you place first? = the largest | largest | the biggest | biggest | largest first

? [sm53-next] A /26 starts at 10.0.0.128. Where can the next subnet start? = 10.0.0.192

? [sm53-wan] In the example above, what is the router's address on the WAN link if it takes the first usable address? = 192.168.50.225

? [sm53-why] Why must SALES (a /25) not start at 192.168.50.32?
( ) /25 subnets can only start at .0
(x) A subnet must start on a multiple of its own block size, and 32 isn't a multiple of 128
( ) It would overlap the broadcast address of the /24
( ) /25 is too big for a /24

## Plan It Yourself

### The visual planner

Pick the networks biggest first, then give each its prefix and network address. Watch the /24 fill up.

[interactive vlsm]

## Exam-Style Practice

[drill vlsm 3]

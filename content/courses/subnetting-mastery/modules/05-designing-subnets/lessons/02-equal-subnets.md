---
key: 5.2
title: Splitting a Network Into Equal Subnets
description: Borrowing bits, counting subnets and hosts, and finding the Nth subnet of a network.
objectives: 5.2
---

## Borrowing Bits

### Where subnets come from

Say you are given **192.168.1.0/24** and need several smaller networks. You make them by **borrowing** host bits and using them as subnet bits. Each borrowed bit doubles the number of subnets and halves the size of each one:

```cli
Borrow 1 bit:  /25 → 2 subnets of 128 addresses (126 hosts)
Borrow 2 bits: /26 → 4 subnets of  64 addresses ( 62 hosts)
Borrow 3 bits: /27 → 8 subnets of  32 addresses ( 30 hosts)
```

The two formulas:

- **Subnets = 2^(borrowed bits)**, where borrowed bits = new prefix − original prefix.
- **Usable hosts per subnet = 2^(host bits) − 2**, where host bits = 32 − new prefix.

? [sm52-subnets] How many /27 subnets fit in one /24? = 8 | eight

? [sm52-borrow] 10.0.0.0/8 is split into /16 subnets. How many subnets is that? = 256

? [sm52-need] You need at least 6 equal subnets from 192.168.1.0/24. How many bits must you borrow? = 3 | three

## Finding the Nth Subnet

### Counting in block sizes

Equal subnets start at multiples of the block size. Counting the first one as **subnet 1**:

**Subnet N starts at (N − 1) × block size.**

192.168.1.0/24 split into /27s (block size 32):

```cli
Subnet 1: 192.168.1.0    – 192.168.1.31
Subnet 2: 192.168.1.32   – 192.168.1.63
Subnet 3: 192.168.1.64   – 192.168.1.95
Subnet 4: 192.168.1.96   – 192.168.1.127
Subnet 5: 192.168.1.128  – 192.168.1.159   ← (5 − 1) × 32 = 128
…
Subnet 8: 192.168.1.224  – 192.168.1.255
```

The same works in the third octet. 172.16.0.0/16 split into /20s (block 16 in the third octet): subnet 4 starts at (4 − 1) × 16 = 48, so it is **172.16.48.0/20**.

? [sm52-fifth] 192.168.1.0/24 is split into /27s. What is the network address of subnet 5? = 192.168.1.128

? [sm52-third] 172.16.0.0/16 is split into /20s. What is the network address of subnet 3? = 172.16.32.0

? [sm52-last] 10.1.1.0/24 is split into /26s. What is the broadcast address of the last subnet? = 10.1.1.255

## Practise

[drill borrow-bits, nth-subnet 6]

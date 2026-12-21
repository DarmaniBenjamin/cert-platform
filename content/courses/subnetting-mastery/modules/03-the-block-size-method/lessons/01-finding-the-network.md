---
key: 3.1
title: Finding the Network with the Block Size
description: Subnetting without binary - the interesting octet, the block size and the multiples that give you the network address.
objectives: 3.1
---

## Subnetting Without Binary

### Why we need a faster way

Writing out 32 bits works, but it is far too slow for the exam. The **block-size method** (also called the magic-number method) gets the same answer with a little mental arithmetic. It has four steps:

1. Write the mask in dotted decimal.
2. Find the **interesting octet**: the one where the mask is not 255 and not 0.
3. **Block size** = 256 − the mask's value in that octet.
4. The network is the **multiple of the block size** at or just below the address's value in that octet.

Everything to the left of the interesting octet is copied from the address. Everything to the right becomes 0.

## Watch It Work

### Step through some examples

Press **Next step** to see each step on a real address, then try **New example** a few times, or type in an address of your own.

[interactive block-size]

### The same example on paper

Take **192.168.10.77/26**:

```cli
1. /26 = 255.255.255.192
2. Interesting octet: the 4th (192)
3. Block size: 256 − 192 = 64
4. Multiples of 64: 0, 64, 128, 192
   77 sits between 64 and 128 → network is .64
Network: 192.168.10.64
```

Why does this work? The block size is exactly the number of addresses in each subnet, so subnets always start at multiples of it. That is the AND from the last module, done with simple arithmetic instead of bits.

? [sm31-block] What is the block size for a mask octet of 224? = 32

? [sm31-octet] For 10.4.9.130/27, which octet is the interesting one? (Answer 1, 2, 3 or 4) = 4 | 4th | fourth | the fourth

? [sm31-net1] What is the network address of 10.4.9.130/27? = 10.4.9.128

? [sm31-net2] What is the network address of 192.168.1.200/28? = 192.168.1.192

? [sm31-net3] What is the network address of 172.16.0.45/29?
( ) 172.16.0.32
(x) 172.16.0.40
( ) 172.16.0.44
( ) 172.16.0.48

> Note: If the address's value is itself a multiple of the block size, it IS the network address. For example, 192.168.1.64/26 is the network address of its subnet, not a host.

---
key: 2.1
title: The Network Part, the Host Part and the Mask
description: How a subnet mask splits an address into network bits and host bits, and how a device uses AND to find its network.
objectives: 2.1
---

## Two Parts in Every Address

### Street and house number

Every IPv4 address has two parts:

- The **network part** (the first bits) says which network or subnet the device is on. Every device on the same subnet has the same network part.
- The **host part** (the remaining bits) identifies one device on that subnet.

The address alone doesn't tell you where the line between them is. That is the **subnet mask's** job.

### The mask draws the line

A subnet mask is also 32 bits. It is a run of **1s** followed by a run of **0s**:

- A **1** in the mask means "this bit is part of the network".
- A **0** in the mask means "this bit is part of the host".

```cli
Address  11000000.10101000.00001010.01001101   192.168.10.77
Mask     11111111.11111111.11111111.11000000   255.255.255.192
         |<-------- 26 network bits ------->|<- 6 host bits ->
```

Here the mask has 26 ones, so the first 26 bits of the address are the network and the last 6 bits are the host.

? [sm21-ones] In a subnet mask, what does a 1 bit mean? = network | network bit | network part | part of the network

? [sm21-hostbits] A mask has 26 ones. How many host bits are left? = 6 | six

## The AND

### How a device finds its network

To find which network an address is on, a computer lines up the address and the mask and does a logical **AND** on each pair of bits:

- 1 AND 1 = 1
- 1 AND 0 = 0
- 0 AND 0 = 0

In practice that means: where the mask is 1, **copy the address bit down**; where the mask is 0, **write 0**. The result is the **network address** (also called the subnet address or subnet ID). Set all the host bits to 1 instead and you get the **broadcast address**, the last address in the subnet.

Play with it: type an address, move the slider, and watch the network and broadcast change.

[interactive anding]

? [sm21-and] What is 1 AND 0? = 0 | zero

? [sm21-network] What is the network address of 192.168.10.77 with mask 255.255.255.192? = 192.168.10.64

? [sm21-broadcast] Which address do you get when every host bit is set to 1?
( ) The network address
( ) The first usable host
(x) The broadcast address
( ) The default gateway

## Why This Matters

### Two devices, one question

When a PC sends a packet, it ANDs its **own** address with its mask and the **destination** address with the same mask. If the two results match, the destination is on the same subnet and the PC delivers the packet directly. If they don't, the PC sends it to its **default gateway** (a router).

That is why a wrong mask breaks things: the PC can decide a neighbour is far away, or that a far-away host is a neighbour. You will troubleshoot exactly that in Module 6.

? [sm21-gateway] A PC works out that the destination is on a different subnet. Where does it send the packet? = default gateway | the default gateway | gateway | router | the router

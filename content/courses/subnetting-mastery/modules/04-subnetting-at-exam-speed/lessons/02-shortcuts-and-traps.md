---
key: 4.2
title: Shortcuts and Traps
description: The mental shortcuts that make subnetting fast, and the tricks exam questions use to catch you out.
objectives: 4.2
---

## Shortcuts

### Speed comes from skipping work

- **Only touch the interesting octet.** Octets before it are copied, octets after it are 0 (network) or 255 (broadcast).
- **Divide instead of listing multiples.** For 10.1.1.203/28: 203 ÷ 16 = 12 remainder 11, so the network is 12 × 16 = **192**. Faster than counting 0, 16, 32 … when the number is large.
- **Broadcast = next network − 1.** Never work out the broadcast separately.
- **Hosts needed → first power of 2 at least hosts + 2.** 50 hosts: 52 → 64 → 6 host bits → /26.
- **Same subnet?** Find the network and broadcast for one host; check if the other falls between them.

? [sm42-divide] Using division, what is the network address of 10.1.1.203/28? = 10.1.1.192

### Three more ways to skip the counting

- **Jump to a mask value.** Every block size lands exactly on the mask value of its own column and every column to its left: block 16 hits 128, 192, 224 and 240; block 4 hits all of those plus 248 and 252. So for 10.3.3.197/30 don't count from 0: jump to **192**, then 196, 200. The network is **.196**.
- **Times ten.** Ten blocks are easy to work out in your head: 10 × 8 = 80, 10 × 16 = 160. For 10.3.3.170/29, 160 is a multiple of 8; count on 168, 176. The network is **.168**.
- **Start above and step back.** Pick a round number just above the address that divides by the block size, then step down. For 10.3.3.117/29: 120 ÷ 8 = 15 exactly, and 117 is below it, so step back one block: the network is **.112** and the next network is .120.

? [sm42-jump] Using the jump to 192, what is the network address of 10.3.3.197/30? = 10.3.3.196

? [sm42-ten] What is the network address of 10.3.3.170/29? = 10.3.3.168

? [sm42-back] What is the broadcast address of 10.3.3.117/29? = 10.3.3.119

? [sm42-hosts50] How many host bits does a LAN of 50 hosts need? = 6 | six

## Traps

### What exam questions do to you

- **The .0 / .255 trap.** In a subnet bigger than /24, an address ending .0 or .255 can be a normal host (Module 3).
- **Network or host?** An address whose interesting octet is a multiple of the block size is the network address, so it can't go on a PC.
- **Usable vs total.** "How many addresses?" and "how many hosts?" differ by 2. Read the question.
- **Mask in the wrong form.** The question gives /26 but an answer shows 255.255.255.224. Convert before you compare.
- **The gateway is a host too.** The router's address must be a usable host in the same subnet as the PCs.

? [sm42-host-or-net] Can 192.168.5.96/27 be assigned to a host? = no | no, network address

? [sm42-gateway] A PC is 10.1.1.30/27 with gateway 10.1.1.33. Will it work?
( ) Yes, the gateway is the next address
(x) No, 10.1.1.33 is in a different subnet (10.1.1.32/27)
( ) Yes, gateways can be on any subnet
( ) No, a gateway must always end in .1

? [sm42-total] How many addresses (not usable hosts) are in a /26? = 64

## Sort Them Out

### Subnet, host or broadcast?

The exam likes drag-and-drop questions that ask you to sort addresses into subnet addresses, host addresses and broadcast addresses. Use the block size for each one.

[drill address-type 4]

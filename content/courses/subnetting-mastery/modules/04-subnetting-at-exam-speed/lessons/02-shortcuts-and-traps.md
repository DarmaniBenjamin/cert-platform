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

---
key: 7.2
title: Subnetting IPv6: From /48 to /64
description: Global routing prefix, subnet ID and interface ID, how to number your /64 subnets in hex, and longer prefixes like /126 on router links.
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

## Longer Prefixes on Router Links

### Why some links use /126 or /127

A link between two routers only ever has two devices on it, so giving it a whole /64 wastes space. Some companies give those links a much longer prefix, and exam questions like to test it. The maths is the same idea as IPv4:

- **Host bits = 128 − prefix length.**
- **Addresses in the block = 2 to the power of the host bits.**

| Prefix | Host bits | Addresses in each block | Which digits change |
|---|---|---|---|
| /112 | 16 | 65,536 | the whole last group |
| /120 | 8 | 256 | the last two hex digits |
| /124 | 4 | 16 | the last hex digit |
| /125 | 3 | 8 | part of the last digit |
| /126 | 2 | 4 | part of the last digit |
| /127 | 1 | 2 | part of the last digit |

Each hex digit is 4 bits, so every 4 bits you take off the prefix is one more hex digit that can change. A /120 leaves 8 bits, which is exactly the last two hex digits: `00` to `FF`.

### No broadcast, so the last address is usable

In IPv4, the last address of a subnet is the broadcast and can't go on a host. **IPv6 has no broadcasts**, so the last address in a block is a normal address you can assign. The first address (all zeros in the host bits) is the subnet-router anycast address, so leave that one off your interfaces.

That's the trap: in IPv4 the last usable host of `192.168.1.252/30` is `.254`, but in IPv6 the last address of a /126 block **is** a host address.

### Worked example

A company uses `2001:DB8:CAFE:10::/120` and wants the router links carved into /126 blocks, with R2 on the **last** address of the range and R1 on the **next-to-last**.

1. **Find the range.** /120 leaves the last two hex digits free, so the range is `2001:DB8:CAFE:10::0` to `2001:DB8:CAFE:10::FF`.
2. **Split it into /126 blocks of 4:** `::0`–`::3`, `::4`–`::7`, `::8`–`::B` … and the last block is `::FC`–`::FF`.
3. **Pick the addresses.** The last address is `::FF` and the next-to-last is `::FE`. Both are in the same /126 block, so the two routers can talk.

```cli
R2(config-if)# ipv6 address 2001:DB8:CAFE:10::FF/126
R1(config-if)# ipv6 address 2001:DB8:CAFE:10::FE/126
```

Watch out for these wrong answers:

- `2001:DB8:CAFE:10::FFFF` is outside the /120. Four F's need 16 host bits, and a /120 only has 8.
- `::FC` is the first address of that block (the subnet-router anycast), not the last.
- Using /120 on the interface instead of /126 puts the whole 256-address range on one link, which is what the company wanted to avoid.

To find the /126 block an address is in, use the last hex digit: blocks start at 0, 4, 8 and C. For example, `::2E` is in the block `::2C`–`::2F`, so its prefix is `::2C/126`.

? [sm72-p2p-count] How many addresses are in one IPv6 /126 block? = 4 | four

? [sm72-p2p-last] A company's range is 2001:DB8:BEEF:4::/120. What is the last address in the range?
( ) 2001:DB8:BEEF:4::FFFF
(x) 2001:DB8:BEEF:4::FF
( ) 2001:DB8:BEEF:4::FE
( ) 2001:DB8:BEEF:4::FC

? [sm72-p2p-why] Why can the last address of an IPv6 /126 go on a router interface, when the last address of an IPv4 /30 can't?
( ) IPv6 routers ignore the last address of every subnet
(x) IPv6 has no broadcasts, so the last address isn't reserved
( ) The last IPv6 address is always the subnet-router anycast address
( ) IPv6 uses /127 instead, so the rule doesn't apply

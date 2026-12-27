---
key: 3.1
title: IPv6 Fundamentals
description: Why IPv6 exists, how a 128-bit address is written, the two rules for shortening it, and how the prefix length splits it into network and interface parts.
lab: none
labTasks: all
objectives: 1.4
---

## Why IPv6?

### Running out of IPv4

IPv4 has 32-bit addresses, about **4.3 billion** of them. That sounded like plenty in 1981. Today there are more phones than people, and the regional registries handed out their last large IPv4 blocks between 2011 and 2019. Private addressing and NAT (Module 12) have stretched IPv4 for years, but NAT adds complexity and breaks the idea that every device can be reached by its own address.

**IPv6** fixes the problem for good with **128-bit addresses**: about 340 undecillion (3.4 × 10³⁸). Every subnet you will ever build gets 2⁶⁴ host addresses, so you never need to calculate how many hosts fit.

### What changes and what doesn't

IPv6 is a new version of the network layer, not a new network. Ethernet, switches, VLANs, TCP and UDP all work the same way. The main differences you need for the CCNA:

- **Bigger addresses**, written in hexadecimal instead of dotted decimal.
- **No broadcasts.** Jobs that used broadcasts in IPv4 (ARP, DHCP discovery) use **multicast** instead.
- **No ARP.** Hosts find each other's MAC addresses with **NDP (Neighbor Discovery Protocol)**, which runs over ICMPv6.
- **Automatic addressing.** Hosts can build their own address from information a router advertises (**SLAAC**), with no DHCP server.
- **A simpler header.** The IPv6 header has a fixed 40-byte size, and routers never fragment packets in transit.

Most networks today run **dual stack**: every device has both an IPv4 and an IPv6 address, and uses whichever the destination supports.

? [l31-bits] How many bits long is an IPv6 address? = 128 | 128 bits

? [l31-no-broadcast] Which kind of traffic does IPv6 NOT have?
( ) Unicast
( ) Multicast
(x) Broadcast
( ) Anycast

? [l31-ndp] Which IPv6 protocol replaces ARP? = NDP | neighbor discovery | neighbor discovery protocol

## Writing an IPv6 Address

### Eight groups of hex

An IPv6 address is 128 bits written as **eight groups of four hexadecimal digits**, separated by colons. Each group (sometimes called a hextet) is 16 bits:

```text
2001:0DB8:ACAD:0001:0000:0000:0000:0010
```

Each hex digit is 4 bits, so 4 digits × 8 groups = 32 digits = 128 bits. Hex is not case-sensitive: `ACAD` and `acad` are the same. Cisco IOS displays addresses in capitals; Windows, macOS and Linux display them in lower case.

> Note: The range 2001:DB8::/32 is reserved for documentation, like 192.0.2.0/24 in IPv4. You will see it in every Cisco example, including this course.

### Rule 1: drop leading zeros

In any group you can leave out the **leading** zeros (the ones on the left). You can never drop trailing zeros, because the reader couldn't tell where they belonged.

```text
2001:0DB8:ACAD:0001:0000:0000:0000:0010
2001:DB8:ACAD:1:0:0:0:10
```

`0DB8` becomes `DB8`, `0001` becomes `1`, `0000` becomes `0` and `0010` becomes `10`. `0010` can't become `1`: that would be `0001`.

### Rule 2: one double colon

A run of one or more groups that are **all zeros** can be replaced by a **double colon** (`::`), **once** per address:

```text
2001:DB8:ACAD:1:0:0:0:10
2001:DB8:ACAD:1::10
```

To expand it again, count the groups you can see (here five) and fill in zero groups until there are eight. If `::` appeared twice, you couldn't tell how many zeros each one stood for, so it is only allowed once.

When there is a choice, the standard (RFC 5952) says compress the **longest** run of zeros, and if two runs are equally long, the first one. A single zero group is written as `0`, not `::`.

? [l31-compress-1] What is the shortest way to write 2001:0DB8:0000:0000:0000:0000:0000:0001? = 2001:db8::1

? [l31-twice] How many times can the double colon appear in one IPv6 address? = once | 1 | one

? [l31-invalid] Which of these IPv6 addresses is NOT valid?
( ) 2001:db8:0:1::1
( ) fe80::1
(x) 2001:db8::1::5
( ) ::1

### Practice compressing and expanding

[drill compress, expand 6]

## Prefixes and Subnets

### Network part and interface ID

IPv6 has no dotted subnet masks. Every address is followed by a **prefix length** written as a slash, just like CIDR in IPv4:

```text
2001:DB8:ACAD:1::10/64
```

![An IPv6 address as eight hextets with its /64 prefix and interface ID, and the two shortening rules](media/ccna-ipv6-structure.svg)

The prefix length says how many bits, from the left, identify the network. In nearly every IPv6 LAN it is **/64**, which splits the address exactly in half:

- The first 64 bits are the **prefix**: a global routing prefix assigned by the provider plus a subnet ID you choose.
- The last 64 bits are the **interface ID**, which identifies the host on that link.

A typical design looks like this:

```text
2001:DB8:ACAD : 0001 : 0000:0000:0000:0010
|--- /48 ----|  |sub|   |--- interface ID ---|
 from the ISP   your                (64 bits)
                subnet
```

An organization that receives a **/48** has 16 bits of subnet ID (the fourth group) before reaching /64, so it can build **65,536** subnets, each with its own /64. Subnetting IPv6 is mostly a matter of counting in hex in that fourth group: `2001:DB8:ACAD:1::/64`, `2001:DB8:ACAD:2::/64`, … `2001:DB8:ACAD:A::/64` and so on.

> Note: Always use /64 on LANs. SLAAC, which you will see in Lesson 3.3, only works with a 64-bit interface ID. Router-to-router links are the exception: some designs give them a /126 or /127, covered at the end of this lesson.

### Finding the prefix of an address

To find the network an address is in, keep the prefix bits and set the rest to zero. With /64, keep the first four groups:

- `2001:DB8:ACAD:1:260:2FFF:FE81:4AB1/64` is in `2001:DB8:ACAD:1::/64`.
- `2001:DB8:CAFE:A0:0:0:0:99/64` is in `2001:DB8:CAFE:A0::/64`.

? [l31-prefix] Which /64 prefix contains 2001:db8:acad:12:a:b:c:d? = 2001:db8:acad:12::/64 | 2001:db8:acad:12::

? [l31-interface-id] With a /64 prefix, how many bits are in the interface ID? = 64 | 64 bits

? [l31-subnets-48] An organization is given a /48. How many /64 subnets can it create?
( ) 256
( ) 4,096
(x) 65,536
( ) 16,777,216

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

```text
R2(config-if)# ipv6 address 2001:DB8:CAFE:10::FF/126
R1(config-if)# ipv6 address 2001:DB8:CAFE:10::FE/126
```

Watch out for these wrong answers:

- `2001:DB8:CAFE:10::FFFF` is outside the /120. Four F's need 16 host bits, and a /120 only has 8.
- `::FC` is the first address of that block (the subnet-router anycast), not the last.
- Using /120 on the interface instead of /126 puts the whole 256-address range on one link, which is what the company wanted to avoid.

To find the /126 block an address is in, use the last hex digit: blocks start at 0, 4, 8 and C. For example, `::2E` is in the block `::2C`–`::2F`, so its prefix is `::2C/126`.

? [l31-p2p-count] How many addresses are in one IPv6 /126 block? = 4 | four

? [l31-p2p-last] A company's range is 2001:DB8:BEEF:4::/120. What is the last address in the range?
( ) 2001:DB8:BEEF:4::FFFF
(x) 2001:DB8:BEEF:4::FF
( ) 2001:DB8:BEEF:4::FE
( ) 2001:DB8:BEEF:4::FC

? [l31-p2p-why] Why can the last address of an IPv6 /126 go on a router interface, when the last address of an IPv4 /30 can't?
( ) IPv6 routers ignore the last address of every subnet
(x) IPv6 has no broadcasts, so the last address isn't reserved
( ) The last IPv6 address is always the subnet-router anycast address
( ) IPv6 uses /127 instead, so the rule doesn't apply

## Lesson Summary

### What to remember

- IPv6 addresses are **128 bits**, written as **eight groups of four hex digits**.
- **Drop leading zeros** in any group; replace **one** run of all-zero groups with `::`.
- IPv6 has **no broadcasts and no ARP**: it uses multicast and **NDP**.
- The **prefix length** marks the network part. LANs use **/64**: a 64-bit prefix and a 64-bit **interface ID**.
- With a /48 from the provider, the fourth group is your **subnet ID**, giving 65,536 /64 subnets.
- **2001:DB8::/32** is the documentation range used in examples.
- Router links can use longer prefixes: host bits = 128 − prefix, so a **/126 has 4 addresses** and a **/120 has 256** (`::0`–`::FF`). IPv6 has **no broadcast**, so the **last address is usable**.

---
key: 2.3
title: Understanding IPv4 Addresses
description: How a 32-bit IPv4 address is written, how to convert between decimal and binary, and how the network and host portions, address classes and special addresses work.
lab: none
objectives: 1.6
---

## The Structure of an IPv4 Address

### 32 bits in four octets

An **IPv4 address** is a 32-bit number. Because 32 ones and zeros are hard for people to read, it is written in **dotted decimal**: four groups of 8 bits, called **octets**, each shown as a decimal number from 0 to 255 and separated by dots.

For example, `192.168.10.25` is really:

```text
11000000.10101000.00001010.00011001
   192      168       10       25
```

Routers and hosts work with the binary form, and subnetting, the skill at the heart of the CCNA, is much easier once you can move between binary and decimal quickly. So that's where we start.

? [l23-octet-range] What is the largest value a single octet can hold? = 255

? [l23-bits] How many bits are in an IPv4 address? = 32 | 32 bits

## Binary and Decimal

### Place values

Each bit in an octet has a **place value**, doubling from right to left:

```text
128   64   32   16    8    4    2    1
```

To turn binary into decimal, add the place values where the bit is `1`. For `10101000`:

```text
1    0    1    0    1    0    0    0
128  .    32   .    8    .    .    .    = 128 + 32 + 8 = 168
```

To turn decimal into binary, work from the left: if the place value fits into what's left, write a `1` and subtract it; otherwise write a `0`. For **200**:

- 128 fits (200 − 128 = 72): **1**
- 64 fits (72 − 64 = 8): **1**
- 32 doesn't fit: **0**
- 16 doesn't fit: **0**
- 8 fits (8 − 8 = 0): **1**
- 4, 2 and 1: **0 0 0**

So 200 = `11001000`.

> Note: Memorize the values that appear in subnet masks: `10000000` = 128, `11000000` = 192, `11100000` = 224, `11110000` = 240, `11111000` = 248, `11111100` = 252, `11111110` = 254, `11111111` = 255.

? [l23-bin-192] What is 11000000 in decimal? = 192

? [l23-dec-10] What is 10 as an 8-bit binary number? = 00001010 | 0000 1010

Practice until conversions feel automatic. The questions below are generated fresh every time.

[drill binary 8]

## Network and Host Portions

### Two parts of every address

Every IPv4 address has two parts:

- The **network portion** (the leftmost bits) identifies which network the host is on. Every host on the same network has the same network portion.
- The **host portion** (the remaining bits) identifies the individual host on that network.

![An IPv4 address in decimal and binary, split into network and host portions](media/ccna-ipv4-structure.svg)

How many bits belong to the network is set by the **subnet mask** or **prefix length**, which you will study in the next lesson. In `192.168.10.25/24`, the `/24` means the first 24 bits (the first three octets) are the network portion and the last 8 bits are the host portion.

### Three kinds of address in every network

- The **network address** has **all host bits set to 0**, for example `192.168.10.0/24`. It names the network itself and can't be assigned to a host.
- The **broadcast address** has **all host bits set to 1**, for example `192.168.10.255/24`. A packet sent there reaches every host on that network.
- **Host addresses** are everything in between: `192.168.10.1` to `192.168.10.254`.

? [l23-network-address] What is the network address of 192.168.10.25/24? = 192.168.10.0

? [l23-broadcast-address] In any network, what is true of the broadcast address?
( ) All network bits are set to 0
( ) All host bits are set to 0
(x) All host bits are set to 1
( ) It is always 255.255.255.255

## Address Classes and Special Addresses

### Classful addressing (historical)

Early IPv4 divided addresses into **classes** by the first octet, each with a fixed network size:

- **Class A**: first octet **1–126**, default mask `/8` (255.0.0.0).
- **Class B**: first octet **128–191**, default mask `/16` (255.255.0.0).
- **Class C**: first octet **192–223**, default mask `/24` (255.255.255.0).
- **Class D**: **224–239**, reserved for **multicast**.
- **Class E**: **240–255**, reserved for experimental use.

Fixed class sizes wasted enormous numbers of addresses, so today's networks use **classless** addressing (**CIDR**), where any prefix length can be used. You still need to recognize the classes: questions about default masks and multicast ranges rely on them.

### Special addresses

- **127.0.0.0/8** is reserved for **loopback**. `127.0.0.1` always means "this host", which is useful for testing a host's own TCP/IP stack.
- **169.254.0.0/16** is **link-local** (APIPA). Windows gives itself one of these when it can't reach a DHCP server, which is a classic sign of a DHCP problem.
- **255.255.255.255** is the **limited broadcast**: every host on the local network, never forwarded by routers.
- **0.0.0.0** means "this host, no address yet", and in routing it represents the **default route**.

? [l23-class-b] To which historical class does 172.16.5.4 belong? = B | class B

? [l23-apipa] A Windows PC shows the address 169.254.33.10. What is the most likely cause?
( ) The PC is on the internet
(x) The PC could not reach a DHCP server
( ) The PC is configured for multicast
( ) The PC is using a loopback address

? [l23-multicast-range] Which range of first-octet values is reserved for multicast? = 224-239 | 224 to 239 | 224–239

## Lesson Summary

### What to remember

- IPv4 addresses are **32 bits**, written as four **octets** in dotted decimal (0–255 each).
- Binary place values: **128 64 32 16 8 4 2 1**. Learn the mask values 128, 192, 224, 240, 248, 252, 254, 255 by heart.
- Every address has a **network portion** and a **host portion**, divided by the prefix length.
- **Network address** = all host bits 0; **broadcast address** = all host bits 1; hosts are in between.
- Classes A (1–126), B (128–191), C (192–223), D multicast (224–239), E experimental (240–255) are history, but still tested.
- Special addresses: **127.0.0.1** loopback, **169.254.x.x** APIPA (DHCP failed), **255.255.255.255** limited broadcast.

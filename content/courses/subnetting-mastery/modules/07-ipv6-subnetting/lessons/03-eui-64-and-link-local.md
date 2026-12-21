---
key: 7.3
title: EUI-64 and Link-Local Addresses
description: Building a 64-bit interface ID from a MAC address, and the FE80 address every IPv6 interface gives itself.
objectives: 7.3
---

## EUI-64

### From 48-bit MAC to 64-bit interface ID

A /64 leaves 64 bits for the interface ID. One way to fill them automatically is **EUI-64**, which stretches the 48-bit MAC address:

1. Split the MAC in half.
2. Insert **FFFE** in the middle.
3. Flip the **7th bit** of the first byte (the universal/local bit). In hex, that adds or removes **2** in the second digit: 00 → 02, 02 → 00, 1c → 1e, a4 → a6.

```cli
MAC            0050.56ab.cdef
Split          005056 | abcdef
Insert FFFE    005056 fffe abcdef
Flip 7th bit   00 → 02
Interface ID   0250:56ff:feab:cdef
With prefix    2001:db8:acad:1:250:56ff:feab:cdef
```

On a Cisco router: `ipv6 address 2001:db8:acad:1::/64 eui-64`.

? [sm73-insert] Which four hex digits are inserted into the middle of the MAC in EUI-64? = fffe | FFFE

? [sm73-flip] The first byte of a MAC is 00. What does it become after the 7th bit is flipped? = 02

? [sm73-flip2] The first byte of a MAC is 1e. What does it become after the 7th bit is flipped? = 1c

## Link-Local Addresses

### FE80::/10

Every IPv6 interface automatically gets a **link-local** address in **FE80::/10** (written with the prefix FE80::/64). It only works on the local link; routers never forward it. Routers use link-local addresses as next hops and for routing protocol neighbours. Cisco builds the interface ID with EUI-64 unless you set one by hand.

```cli
MAC 0050.56ab.cdef → link-local fe80::250:56ff:feab:cdef
```

? [sm73-ll] Which prefix do link-local addresses use? = fe80::/10 | fe80 | fe80::/64 | FE80::/10

[drill eui64, link-local 4]

## Address Types at a Glance

### Know them on sight

- **Global unicast** 2000::/3 (starts with 2 or 3): routable on the internet.
- **Unique local** FC00::/7, in practice FD: the private range.
- **Link-local** FE80::/10: this link only.
- **Multicast** FF00::/8: for example FF02::1 (all nodes) and FF02::2 (all routers).
- **Loopback** ::1.

[drill ipv6-type 4]

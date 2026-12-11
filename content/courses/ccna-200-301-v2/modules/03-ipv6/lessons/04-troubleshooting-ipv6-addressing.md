---
key: 3.4
title: Troubleshooting IPv6 Addressing
description: Find the IPv6 faults that stop hosts getting addresses or reaching their router: no router advertisements, the wrong prefix, the wrong prefix length, EUI-64 mistakes and duplicate addresses.
lab: ts-ipv6
labTasks: 1, 2, 3
objectives: 1.4
labObjectives:
- Read router and host IPv6 addresses with show ipv6 interface brief and ipconfig
- Find out why a PC has only a link-local address and fix it
- Replace a router address that is in the wrong /64 prefix
---

## Where IPv6 Goes Wrong

### What a working host has

A working IPv6 host on a LAN normally has three things, and `ipconfig` (or `ip -6 address` on Linux) shows them all:

- A **link-local** address (`fe80::/10`), which it makes by itself and always has.
- A **global unicast** address in the LAN's `/64`, from SLAAC, DHCPv6 or static configuration.
- A **default gateway**, which is the router's **link-local** address, learned from router advertisements.

```cli
C:\> ipconfig
   IPv6 Address. . . . . . . . . . . : 2001:db8:acad:1:260:2fff:fe81:4ab1
   Link-local IPv6 Address . . . . . : fe80::260:2fff:fe81:4ab1%12
   Default Gateway . . . . . . . . . : fe80::1%12
```

The `%12` after a link-local address is Windows' number for the network adapter it belongs to. You can ignore it.

A host that has the link-local address but **nothing else** never heard a router advertisement. That single observation points straight at the router.

In this lesson's lab, R1 and R2 each route one IPv6 LAN. PC2 has no global address at all, and PC1 can't reach anything beyond R1. Gather the evidence first: `show ipv6 interface brief` and `show ipv6 route` on both routers, and `ipconfig` on both PCs.

[task 1]

? [l34v6-gw] On an IPv6 LAN, which address does a host normally use as its default gateway?
( ) The router's global unicast address
(x) The router's link-local address
( ) FF02::2
( ) The DNS server's address

## No Router Advertisements

### The router isn't routing

A Cisco router only sends **router advertisements** (RAs) when it is an IPv6 router, which takes one global command:

```cli
R2(config)# ipv6 unicast-routing
```

Without it, the interfaces still have their addresses and the router answers pings on the LAN, but hosts using SLAAC never learn a prefix or a gateway. They are left with only a link-local address. Other causes of the same symptom:

- `ipv6 nd ra suppress all` on the LAN interface (RAs turned off on purpose).
- The router interface has **no global address** in the LAN's prefix, so there is no prefix to advertise.
- **RA guard** on the switch is blocking the router's port by mistake (Module 14).

Check R2's configuration for the command, then add it:

```cli
R2# show running-config | include ipv6
R2# configure terminal
R2(config)# ipv6 unicast-routing
R2(config)# end
```

- `show running-config | include ipv6`: show only the lines of the configuration that contain the word `ipv6`. The `|` (pipe) filters the output, so you don't have to scroll through the whole configuration. If `ipv6 unicast-routing` isn't in the list, it's missing.
- `ipv6 unicast-routing`: turn on IPv6 routing, which also starts the router advertisements PC2 is waiting for.

[task 2]

? [l34v6-ra] A PC has only an fe80:: address and no default gateway. What is the most likely cause?
(x) The router on its LAN isn't sending router advertisements
( ) The DNS server is down
( ) The PC's MAC address is invalid
( ) The router's static routes are wrong

? [l34v6-cmd] Which global command makes a Cisco router route IPv6 and send router advertisements? = ipv6 unicast-routing

## The Wrong Prefix or Prefix Length

### One wrong digit

SLAAC hosts take their prefix from the router, so if the router's LAN address is in the wrong `/64`, every host builds addresses in the wrong network, and replies to them get routed somewhere else. Compare the router's prefix with the addressing plan:

```cli
R1# show ipv6 interface brief
GigabitEthernet0/0     [up/up]
    FE80::1
    2001:DB8:ACAD:10::1
```

The plan says R1's LAN is `2001:db8:acad:1::/64`, but the interface is in `2001:db8:acad:10::/64`. Remove the wrong address and add the right one:

```cli
R1(config)# interface gigabitethernet0/0
R1(config-if)# no ipv6 address 2001:db8:acad:10::1/64
R1(config-if)# ipv6 address 2001:db8:acad:1::1/64
```

- `no ipv6 address 2001:db8:acad:10::1/64`: delete the wrong address. Putting `no` in front of a command removes it.
- `ipv6 address 2001:db8:acad:1::1/64`: add the correct one.

The order matters less than doing both: an interface can hold **several** IPv6 addresses, so adding the right one without removing the wrong one leaves the router advertising both prefixes.

[task 3]

### Prefix sizing

Getting the **length** wrong breaks things too:

- **LANs use /64.** SLAAC needs a 64-bit interface ID, so a `/80` or `/56` on a LAN interface stops hosts building addresses (the router may still advertise the prefix, but hosts ignore it).
- **Point-to-point links** often use **/64** too, or **/127** to save space. Both ends must use the same length.
- An organisation typically receives a **/48** from its provider, which leaves 16 bits for subnets: **65,536 /64 LANs**. A home user often gets a **/56** (256 LANs).

? [l34v6-slaac80] A router's LAN interface has 2001:db8:acad:5::1/80. What happens to SLAAC hosts on that LAN?
( ) They build addresses normally
(x) They can't build addresses, because SLAAC needs a /64
( ) They get /80 addresses by SLAAC
( ) They fall back to IPv4

? [l34v6-48] How many /64 subnets fit in a /48? = 65536 | 65,536

## Configuration Mistakes on the Router

### EUI-64 and typos

- **Forgetting `eui-64`**: `ipv6 address 2001:db8:acad:3::/64` without the keyword configures the address `2001:db8:acad:3::` itself, which is the subnet-router anycast address, not the EUI-64 address you meant. Check with `show ipv6 interface` that the address ends in the interface ID you expect.
- **Two `::` in one address**: `2001:db8::1::5` is invalid, and IOS rejects it. `::` may appear only once.
- **Leading zeros dropped from the wrong place**: `2001:db8:acad:1::a` is not the same as `2001:db8:acad:1::a000`. Only leading zeros in a group may be left out.

### Duplicate addresses

Before using a new address, every IPv6 host runs **Duplicate Address Detection (DAD)**: it sends a neighbor solicitation for its own address and waits. If anyone answers, the address is a duplicate and is not used. On a Cisco router:

```cli
%IPV6_ND-4-DUPLICATE: Duplicate address 2001:DB8:ACAD:1::1 on GigabitEthernet0/0
R1# show ipv6 interface gigabitethernet0/0
  2001:DB8:ACAD:1::1, subnet is 2001:DB8:ACAD:1::/64 [DUP]
```

The first line is a log message: "duplicate address `2001:DB8:ACAD:1::1` found on Gi0/0". Then `show ipv6 interface` confirms it by marking the address **[DUP]**.

Windows marks the address **Duplicate** in `ipconfig` and doesn't use it.

? [l34v6-eui] A router has ipv6 address 2001:db8:acad:3::/64 with no eui-64 keyword. Which address does the interface get?
(x) 2001:db8:acad:3::
( ) An EUI-64 address built from its MAC
( ) 2001:db8:acad:3::1
( ) No address: the command is rejected

? [l34v6-dad] What does IOS show next to an IPv6 address that failed duplicate address detection? = DUP | [DUP]

> Note: The lab's last two tasks fix the routers' IPv6 static routes, which you will learn in Module 9. Come back and finish it then.

## Lesson Summary

### What to remember

- A working host has a **link-local** address, a **global** address in the LAN's /64, and the router's **link-local** address as its gateway.
- **Only fe80::** on a host means **no router advertisements**: check `ipv6 unicast-routing`, `ipv6 nd ra suppress`, the router's LAN address, and RA guard.
- A router address in the **wrong prefix** puts every SLAAC host in the wrong network; remove it with `no ipv6 address`.
- **LANs are /64** (SLAAC needs it); point-to-point links /64 or /127; a site often gets a **/48** (65,536 LANs).
- Without `eui-64` you configure the prefix address itself; `::` only once; **DAD** marks duplicates **[DUP]**.

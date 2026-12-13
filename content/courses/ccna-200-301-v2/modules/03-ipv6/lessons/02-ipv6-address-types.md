---
key: 3.2
title: IPv6 Address Types
description: Global unicast, unique local and link-local addresses, the multicast groups IPv6 relies on, anycast, and the special loopback and unspecified addresses.
lab: none
labTasks: all
objectives: 1.4
---

## Three Kinds of Traffic

### Unicast, multicast and anycast

IPv6 defines three ways to address a packet:

- **Unicast**: to **one** interface.
- **Multicast**: to **every** interface that has joined a group.
- **Anycast**: to the **nearest** of several interfaces that share the same address.

There is no broadcast. Anything that needed "everyone on this LAN" in IPv4 is sent to a multicast group instead, so only devices that care have to process it.

You can recognise most address types from the first few hex digits:

```text
2000::/3     Global unicast       starts with 2 or 3
FC00::/7     Unique local         starts with FC or FD
FE80::/10    Link-local           starts with FE80 (to FEBF)
FF00::/8     Multicast            starts with FF
::1/128      Loopback
::/128       Unspecified
```

![Unicast, multicast and anycast delivery, and the IPv6 address type prefixes](media/ccna-ipv6-types.svg)

? [l32-ff] What type of IPv6 address begins with FF? = multicast | a multicast address

## Unicast Addresses

### Global unicast (GUA)

**Global unicast addresses** are the IPv6 equivalent of public IPv4 addresses: unique on the whole internet and routable everywhere. They come from **2000::/3**, so today they all begin with **2** or **3**. Your provider assigns you a prefix (often a /48 or /56), and you subnet it into /64s.

### Unique local (ULA)

**Unique local addresses** (**FC00::/7**, in practice always **FD00::/8**) are for use inside an organization and are **not routed on the internet**, much like RFC 1918 private IPv4 addresses. The 40 bits after `FD` should be chosen at random, so two companies that merge are unlikely to clash.

> Note: The older **site-local** range FEC0::/10 was deprecated years ago. If you see it in an exam answer, it is a distractor.

### Link-local

Every IPv6-enabled interface **always** has a **link-local address** in **FE80::/10**. It is created automatically the moment IPv6 is enabled, even when no other address is configured.

Link-local addresses are only valid on **one link**: routers never forward packets with a link-local source or destination. They are used for everything that stays on the local segment:

- NDP messages (finding neighbors and routers).
- The **default gateway** a host uses is the router's **link-local** address.
- Routing protocol neighbors (OSPFv3, EIGRPv6) talk to each other from link-local addresses.

Because the address only has to be unique on that link, a router can use the same link-local address on every interface. Engineers often set it to something easy to read, like **FE80::1**, which you will do in the next lab.

? [l32-gua-range] Which range contains global unicast addresses?
(x) 2000::/3
( ) FC00::/7
( ) FE80::/10
( ) FF00::/8

? [l32-ula] Which prefix do unique local addresses use in practice? = fd00::/8 | fd | fd00::/8 range

? [l32-gateway] A Windows PC learns its IPv6 default gateway from a router. Which address of the router does it use?
( ) The router's global unicast address
(x) The router's link-local address
( ) The router's loopback address
( ) FF02::2

? [l32-ll-forward] Will a router forward a packet whose destination is a link-local address? = no

### Loopback and unspecified

- **::1** is the **loopback** address, like 127.0.0.1. `ping ::1` tests the local IPv6 stack.
- **::** is the **unspecified** address, all zeros. A host uses it as its source address before it has any address of its own, for example while checking that a new address is not already in use.

## Multicast

### Well-known groups

Multicast addresses start with **FF**. The ones you must know all start with **FF02**, which means "link-local scope": they never leave the local link.

- **FF02::1**: **all nodes** on the link. Every IPv6 device joins it. It is the closest thing to a broadcast.
- **FF02::2**: **all routers** on the link. A Cisco router joins it once you enable `ipv6 unicast-routing`.
- **FF02::5** and **FF02::6**: OSPFv3 routers and DR/BDR.
- **FF02::A**: EIGRP routers.
- **FF02::1:2**: DHCPv6 servers and relay agents.

### Solicited-node multicast

For every unicast address it has, an interface also joins a **solicited-node multicast** group. The group is formed from **FF02::1:FF** followed by the **last 24 bits** (last six hex digits) of the unicast address:

```text
Unicast:          2001:DB8:ACAD:1::1
Solicited-node:   FF02::1:FF00:1

Unicast:          FE80::201:64FF:FE05:1A02
Solicited-node:   FF02::1:FF05:1A02
```

This is how IPv6 replaces ARP's broadcast. To find the MAC address of 2001:DB8:ACAD:1::1, a host sends a **Neighbor Solicitation** to FF02::1:FF00:1. Only the few devices whose addresses end in the same 24 bits (normally just the one) receive and process it, instead of every device on the LAN.

You will see these groups on a real interface with `show ipv6 interface`:

```cli
R1# show ipv6 interface g0/0
GigabitEthernet0/0 is up, line protocol is up
  IPv6 is enabled, link-local address is FE80::1
  Global unicast address(es):
    2001:DB8:ACAD:1::1, subnet is 2001:DB8:ACAD:1::/64
  Joined group address(es):
    FF02::1
    FF02::2
    FF02::1:FF00:1
```

`show ipv6 interface g0/0` shows the full IPv6 details of one interface: its link-local address, its global addresses with their subnets, and under **Joined group address(es)** the multicast groups it listens to.

? [l32-all-nodes] Which multicast address reaches all IPv6 nodes on the local link? = ff02::1

? [l32-all-routers] Which multicast group does a router join after ipv6 unicast-routing is enabled?
( ) FF02::1:2
(x) FF02::2
( ) FF02::A
( ) FF05::1

? [l32-solicited] What is the solicited-node multicast address for 2001:db8::12:3456? = ff02::1:ff12:3456

## Anycast

### Same address, nearest device

An **anycast** address is an ordinary unicast address configured on **more than one device**. Routing delivers each packet to the **nearest** one, the one with the best route. There is no special anycast range; the address simply exists in several places.

Anycast is how the internet's DNS root servers and large content networks work: thousands of servers answer to a few addresses, and each user reaches the closest. On a Cisco router you add the `anycast` keyword: `ipv6 address 2001:DB8:1::1/64 anycast`.

? [l32-anycast] A packet is sent to an address configured on three routers. Which one receives it?
( ) All three
( ) The one with the highest router ID
(x) The nearest one, according to routing
( ) The first one that was configured

### Practice identifying address types

[drill ipv6-type 6]

## Lesson Summary

### What to remember

- **Unicast** (one), **multicast** (a group), **anycast** (the nearest of many). **No broadcast.**
- **Global unicast**: 2000::/3, starts with 2 or 3, routable on the internet.
- **Unique local**: FC00::/7 (FD in practice), private, not routed on the internet.
- **Link-local**: FE80::/10, on every IPv6 interface automatically, never routed; hosts use the router's link-local as their **default gateway**.
- **FF02::1** all nodes, **FF02::2** all routers, **FF02::1:FFxx:xxxx** solicited-node (last 24 bits of the unicast address).
- **::1** is loopback, **::** is unspecified.

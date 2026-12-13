---
key: 3.3
title: Configuring IPv6 Addressing
description: Turn on IPv6 routing, configure addresses manually and with modified EUI-64, set link-local addresses, and see how hosts use NDP and SLAAC to configure themselves.
lab: ipv6-addressing
labTasks: all
objectives: 1.4
labObjectives:
- Enable IPv6 unicast routing on a router
- Configure a static IPv6 global unicast address and prefix
- Configure an address with the modified EUI-64 interface ID
- Configure a static link-local address
- Verify SLAAC on a Windows host and test end-to-end IPv6 connectivity
---

## Turning On IPv6 Routing

### One global command

A Cisco router forwards IPv4 by default, but **not IPv6**. Until you enable it, the router can have IPv6 addresses and answer pings, but it won't route IPv6 packets between interfaces or send **Router Advertisements** to hosts:

```cli
R1(config)# ipv6 unicast-routing
```

`ipv6 unicast-routing` switches on IPv6 routing for the whole router. "Unicast" means normal one-to-one traffic. It's typed once, in global configuration mode (`(config)#`), not on an interface.

After this command, the router also joins the all-routers group **FF02::2** on every IPv6 interface.

The lab for this lesson is already running. R1 connects two IPv6-only LANs: G0/0 to S1 and PC1, and G0/1 to S2 and PC2. The PCs are set to configure themselves automatically, but right now they have nothing to work with. Open R1 and turn on IPv6 routing.

[task 1]

? [l33-routing-cmd] Which global command lets a Cisco router forward IPv6 packets? = ipv6 unicast-routing

## Configuring Addresses

### Static global unicast

The simplest method is to type the whole address and prefix length on the interface:

```cli
R1(config)# interface g0/0
R1(config-if)# ipv6 address 2001:db8:acad:1::1/64
R1(config-if)# no shutdown
```

- `interface g0/0`: choose the router port facing LAN 1 (`g0/0` is short for GigabitEthernet0/0).
- `ipv6 address 2001:db8:acad:1::1/64`: give the port this IPv6 address. `2001:db8:acad:1::` is the network (the prefix), `1` at the end is the router's own number in it, and `/64` is the prefix length.
- `no shutdown`: turn the port on.

Notice there is no separate mask: the `/64` is part of the address. An interface can have **several** IPv6 addresses; each `ipv6 address` command adds one. Use `no ipv6 address 2001:db8:acad:1::1/64` to remove a specific one.

Configure G0/0 on R1 now.

[task 2]

### Modified EUI-64

Instead of choosing the interface ID yourself, you can let the router build it from the interface's **MAC address**. Give only the /64 prefix and the `eui-64` keyword:

```cli
R1(config-if)# ipv6 address 2001:db8:acad:2::/64 eui-64
```

![Modified EUI-64 in six steps: split the MAC, insert FFFE, flip the seventh bit, add the prefix](media/ccna-eui64.svg)

- `ipv6 address 2001:db8:acad:2::/64`: the network part only, with the last 64 bits left empty.
- `eui-64`: tell the router to fill in those last 64 bits itself, from its MAC address, using the steps below.

The **modified EUI-64** process turns a 48-bit MAC address into a 64-bit interface ID in three steps. Take the MAC address `0001.6405.1A02`:

- **Split** the MAC in half: `000164` and `051A02`.
- **Insert FFFE** in the middle: `000164` `FFFE` `051A02`, giving `0001:64FF:FE05:1A02`.
- **Flip the 7th bit** of the first byte (the Universal/Local bit). `00` is `0000 0000` in binary; flipping the 7th bit gives `0000 0010`, which is `02`.

The interface ID is **0201:64FF:FE05:1A02**, so the full address is **2001:DB8:ACAD:2:201:64FF:FE05:1A02**.

> Note: Flipping the 7th bit means `00` becomes `02`, `02` becomes `00`, `0C` becomes `0E`, `A8` becomes `AA`. Think of it as adding or removing 2 in the second hex digit.

Configure G0/1 with EUI-64, bring it up, and look at the address the router built:

```cli
R1# show ipv6 interface brief
GigabitEthernet0/0     [up/up]
    FE80::201:64FF:FE05:1A01
    2001:DB8:ACAD:1::1
GigabitEthernet0/1     [up/up]
    FE80::201:64FF:FE05:1A02
    2001:DB8:ACAD:2:201:64FF:FE05:1A02
```

`show ipv6 interface brief` is the IPv6 version of `show ip interface brief`: each interface, whether it's up (`[up/up]`), and its IPv6 addresses underneath.

The first line under each interface is its **link-local** address, which uses the same EUI-64 interface ID behind FE80.

[task 3]

? [l33-eui-insert] Which four hex digits does modified EUI-64 insert in the middle of the MAC address? = fffe

? [l33-eui-example] What interface ID does modified EUI-64 build from MAC address 0060.2F81.4AB1?
( ) 0060:2FFF:FE81:4AB1
(x) 0260:2FFF:FE81:4AB1
( ) 0060:2FFE:FF81:4AB1
( ) 0260:2FFE:FF81:4AB1

### Practice EUI-64

[drill eui64, link-local 4]

### Static link-local addresses

The automatic link-local address is long and hard to read, and hosts see it as their default gateway. You can replace it with a short one:

```cli
R1(config)# interface g0/0
R1(config-if)# ipv6 address fe80::1 link-local
R1(config-if)# interface g0/1
R1(config-if)# ipv6 address fe80::1 link-local
```

- `ipv6 address fe80::1 link-local`: replace the long automatic link-local address with the short, easy one `fe80::1`. The word `link-local` at the end is what tells the router which kind of address this is.
- `interface g0/1` straight from `(config-if)#`: you can jump from one interface to the next without typing `exit` first.

Using **FE80::1** on both interfaces is fine, because a link-local address only has to be unique **on its own link**.

[task 4]

? [l33-ll-keyword] Which keyword at the end of ipv6 address sets a link-local address? = link-local

### Other interface options

Two more interface commands are worth knowing:

- `ipv6 enable` turns on IPv6 with **only** a link-local address. It is used on links where routing protocols only need link-local neighbors.
- `ipv6 address autoconfig` makes the router interface act like a host and build its own address with SLAAC from another router's advertisement.

## How Hosts Get an Address

### Neighbor Discovery

IPv6 hosts and routers talk to each other with **NDP (Neighbor Discovery Protocol)**, five ICMPv6 messages:

- **Router Solicitation (RS)**: a host asks "are there any routers?" It is sent to **FF02::2**.
- **Router Advertisement (RA)**: a router announces itself, its link-local address and the prefix of the link. Sent to **FF02::1** every 200 seconds, and in reply to an RS.
- **Neighbor Solicitation (NS)**: "who has this IPv6 address? Tell me your MAC." Sent to the target's solicited-node group. This replaces the ARP request.
- **Neighbor Advertisement (NA)**: the reply with the MAC address. This replaces the ARP reply.
- **Redirect**: a router tells a host about a better first hop.

NS and NA are also used for **DAD (Duplicate Address Detection)**: before using a new address, a host sends an NS for it from the unspecified address `::`. If anyone answers, the address is already taken.

You can see the results of NDP, the IPv6 equivalent of the ARP table, with `show ipv6 neighbors`.

![SLAAC: router solicitation, router advertisement, the host building its address, and duplicate address detection](media/ccna-slaac.svg)

? [l33-ns] Which NDP message replaces the ARP request?
( ) Router Solicitation
( ) Router Advertisement
(x) Neighbor Solicitation
( ) Redirect

? [l33-dad] What does a host do to make sure no one else is already using its new IPv6 address? = DAD | duplicate address detection

### Three ways to configure a host

A host can get its IPv6 address in three ways, and the router's RA tells it which to use:

- **SLAAC (Stateless Address Autoconfiguration)**: the host takes the **/64 prefix from the RA** and adds its own interface ID. No server keeps track of the addresses. This is the default.
- **SLAAC + stateless DHCPv6**: the address comes from SLAAC, and a DHCPv6 server supplies extras such as DNS servers.
- **Stateful DHCPv6**: a DHCPv6 server assigns the address, like DHCP for IPv4. The host still learns its default gateway from the RA, because DHCPv6 does not give out a gateway.

In every method, the default gateway is the **link-local address of the router that sent the RA**.

> Note: Windows normally builds its SLAAC interface ID from random numbers rather than the MAC address, for privacy. The PCs in this course's labs use EUI-64, like Packet Tracer does, so you can predict their addresses.

### See SLAAC working

R1 is now sending RAs on both LANs. Open PC1 and run `ipconfig`:

```cli
C:\> ipconfig

Ethernet adapter Ethernet:

   Connection-specific DNS Suffix  . : 
   IPv6 Address. . . . . . . . . . . : 2001:db8:acad:1:260:2fff:fe81:4ab1
   Link-local IPv6 Address . . . . . : fe80::260:2fff:fe81:4ab1%12
   Default Gateway . . . . . . . . . : fe80::1%12
```

PC1 took the prefix 2001:DB8:ACAD:1::/64 from R1's RA, added its EUI-64 interface ID, and uses **fe80::1** (R1's link-local) as its gateway. The `%12` is the **zone index**, Windows's number for the network adapter: link-local addresses need it because the same address could exist on several adapters.

Run `ipconfig` on PC2 to find its address, then ping it from PC1. On R1, `show ipv6 neighbors` now lists both PCs.

[task 5]

? [l33-slaac-gw] With SLAAC, where does a host get its default gateway address from?
( ) A DHCPv6 server
(x) The router advertisement, which comes from the router's link-local address
( ) It is calculated from the host's own MAC address
( ) It must always be typed in manually

? [l33-dhcpv6-gw] Does stateful DHCPv6 give hosts a default gateway address? = no

## Lesson Summary

### What to remember

- `ipv6 unicast-routing` is required before a router forwards IPv6 or sends RAs.
- `ipv6 address 2001:db8:acad:1::1/64` sets a static address; add `eui-64` (with only the prefix) to build the interface ID from the MAC.
- **Modified EUI-64**: split the MAC, insert **FFFE**, flip the **7th bit**.
- `ipv6 address fe80::1 link-local` sets a readable link-local address; it may repeat on every interface.
- **NDP**: RS/RA find routers and prefixes, NS/NA replace ARP and perform **DAD**.
- **SLAAC** builds an address from the RA's /64 prefix; **stateful DHCPv6** assigns addresses but not the gateway.
- Verify with `show ipv6 interface brief`, `show ipv6 interface`, `show ipv6 neighbors` and, on Windows, `ipconfig`.

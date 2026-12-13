---
key: 12.1
title: NAT Concepts, Static NAT and PAT
description: Why NAT exists, the four NAT address terms, static NAT for servers, and PAT (overload) so a whole office shares one public address.
lab: nat-pat
labTasks: all
objectives: 4.3
labObjectives:
- Address an edge router with a default route to the ISP
- Mark NAT inside and outside interfaces
- Configure PAT so all inside hosts share the outside address
- Publish an internal server with static NAT
- Verify the translation table
---

## Why NAT?

### Private addresses can't cross the internet

Offices use **private** IPv4 addresses (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16), which internet routers won't route. **NAT (Network Address Translation)** on the edge router rewrites the source address of outgoing packets to a **public** address, and reverses the change for replies. It conserves public IPv4 addresses (one address can serve a whole office) and hides the internal addressing.

The downsides: NAT breaks true end-to-end addressing, complicates some protocols (such as IPsec and VoIP) and troubleshooting, and adds a little delay. IPv6 doesn't need it.

### The four address terms

NAT terms describe an address by **which side of the router** it belongs to (inside or outside) and **which side it is seen from** (local or global):

- **Inside local**: an inside host's real, private address, as seen inside. Example: 192.168.1.10.
- **Inside global**: the public address that represents the inside host to the outside. Example: 203.0.113.2.
- **Outside global**: the outside host's real address. Example: 8.8.8.8.
- **Outside local**: the outside host's address as seen from inside. Usually the same as outside global.

![Inside local, inside global, outside global and outside local addresses around a NAT router](media/ccna-nat-terms.svg)

? [l121-il] What is the private address of an inside host called in NAT terms? = inside local

? [l121-ig] What is the public address that represents an inside host on the internet called?
( ) Inside local
(x) Inside global
( ) Outside local
( ) Outside global

## Inside and Outside

### Telling the router which side is which

Every NAT configuration starts by marking the interfaces:

```cli
R1(config)# interface g0/0
R1(config-if)# ip nat inside
R1(config-if)# interface g0/1
R1(config-if)# ip nat outside
```

Translation happens only to traffic moving between an inside and an outside interface.

In this lesson's lab, the office uses 192.168.1.0/24 and the ISP has assigned 203.0.113.0/29. The ISP doesn't know about the private range, so PCs can reach the ISP's own interface but not the internet behind it.

[task 1]

[task 2]

## PAT (NAT Overload)

### Many hosts, one address

**PAT (Port Address Translation)**, also called **NAT overload**, translates many inside addresses to **one** public address, keeping the conversations apart by **source port number**. It is what almost every home and office router does.

![PAT translating two inside hosts to one public address](media/ccna-nat-pat.svg)

```cli
R1(config)# access-list 1 permit 192.168.1.0 0.0.0.255
R1(config)# ip nat inside source list 1 interface g0/1 overload
```

- The **access list** selects which inside addresses are translated. Its wildcard mask matches the inside subnet.
- `interface g0/1 overload` uses the outside interface's own address, and lets it be shared.

Follow two PCs through R1 and watch the addresses and ports change:

```walkthrough PAT on the way out and back
devices: PC1 | R1 | ISP | WEB
---
at: PC1 > R1
title: PC1 sends a request from its private address
IP: 192.168.1.10 > 198.51.100.80
TCP: port 49200 > port 443
text: The packet arrives on G0/0, an ip nat inside interface. Its source matches access list 1, so it will be translated.
---
at: R1
title: R1 rewrites the source address
IP: 203.0.113.2 > 198.51.100.80
TCP: port 49200 > port 443
NAT table: 192.168.1.10:49200 = 203.0.113.2:49200
text: The inside local address becomes the inside global address, the one on g0/1. R1 keeps the source port if it is free and records the pair in its translation table.
---
at: R1 > ISP
title: Out to the internet
IP: 203.0.113.2 > 198.51.100.80
TCP: port 49200 > port 443
text: Nothing outside ever sees 192.168.1.10. To the internet, the whole office is 203.0.113.2.
---
at: ISP > WEB
title: The server receives it
IP: 203.0.113.2 > 198.51.100.80
TCP: port 49200 > port 443
text: The server will reply to 203.0.113.2, port 49200.
---
at: WEB > R1
title: The reply comes back to the public address
IP: 198.51.100.80 > 203.0.113.2
TCP: port 443 > port 49200
text: Source and destination are swapped for the reply.
---
at: R1
title: R1 looks up the port and translates back
IP: 198.51.100.80 > 192.168.1.10
TCP: port 443 > port 49200
NAT table: 192.168.1.10:49200 = 203.0.113.2:49200
text: Destination 203.0.113.2:49200 matches the entry, so R1 puts PC1's private address back.
---
at: R1 > PC1
title: Delivered to PC1
IP: 198.51.100.80 > 192.168.1.10
TCP: port 443 > port 49200
text: PC1 never knew it was translated.
---
at: R1
title: PC2 happens to pick the same source port
IP: 203.0.113.2 > 198.51.100.80
TCP: port 1024 > port 443
NAT table: 192.168.1.11:49200 = 203.0.113.2:1024
text: 203.0.113.2:49200 is already taken by PC1, so R1 gives PC2's conversation a different port. The port number is what keeps the two PCs apart, and why one address can serve thousands of conversations.
```

[task 3]

? [l121-pat-keyword] Which keyword makes many inside hosts share one public address? = overload

? [l121-pat-how] How does PAT keep translations for different inside hosts apart?
( ) By MAC address
(x) By source port number
( ) By TTL
( ) By VLAN

## Static NAT

### Reaching an inside server

PAT only works for connections started from **inside**. A web server that people on the internet must reach needs a permanent **one-to-one** mapping:

```cli
R1(config)# ip nat inside source static 192.168.1.100 203.0.113.5
```

Anyone on the internet can now reach the server at 203.0.113.5, and the server's own outgoing traffic always uses that address. Static and dynamic NAT can run at the same time.

[task 4]

![Static NAT mapping a public address to an inside web server](media/ccna-static-nat.svg)

? [l121-static] Which command permanently maps inside server 192.168.1.50 to public address 203.0.113.6?
( ) ip nat outside source static 203.0.113.6 192.168.1.50
(x) ip nat inside source static 192.168.1.50 203.0.113.6
( ) ip nat inside source static 203.0.113.6 192.168.1.50
( ) ip nat pool SERVER 192.168.1.50 203.0.113.6

## Verifying NAT

### The translation table

```cli
R1# show ip nat translations
Pro Inside global      Inside local       Outside local      Outside global
icmp 203.0.113.2:1     192.168.1.10:1     8.8.8.8:1          8.8.8.8:1
icmp 203.0.113.2:2     192.168.1.11:1     8.8.8.8:2          8.8.8.8:2
--- 203.0.113.5        192.168.1.100      ---                ---
```

The static entry (`---`) is always there; PAT entries appear while traffic flows and age out. Also useful:

- `show ip nat statistics`: interfaces, rules, hits and misses.
- `clear ip nat translation *`: removes the dynamic entries.
- `debug ip nat`: shows each translation as it happens.

Common faults: inside and outside swapped, the ACL not matching the inside subnet, or the ISP having no route to the public address.

[task 5]

? [l121-show] Which command shows the active NAT translations? = show ip nat translations

## Lesson Summary

### What to remember

- NAT rewrites private addresses to public ones at the edge; it conserves IPv4 and hides internal addresses.
- **Inside local** (private), **inside global** (public for the inside host), **outside global** (the remote host), **outside local**.
- Mark interfaces with `ip nat inside` and `ip nat outside`.
- **PAT**: `ip nat inside source list ACL interface INTF overload`, many hosts per address, separated by port.
- **Static NAT**: `ip nat inside source static LOCAL GLOBAL`, one-to-one, for servers.
- Verify with `show ip nat translations` and `show ip nat statistics`.

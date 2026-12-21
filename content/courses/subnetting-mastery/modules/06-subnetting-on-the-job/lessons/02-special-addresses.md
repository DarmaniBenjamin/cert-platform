---
key: 6.2
title: Private, Special and Reserved Addresses
description: The address ranges with special meanings that every network engineer recognises on sight.
objectives: 6.2
---

## Private Addresses

### Not routed on the internet

RFC 1918 reserves three ranges for private networks. Anyone can use them inside their own network, and internet routers don't route them, so NAT translates them on the way out:

```cli
10.0.0.0/8          10.0.0.0    – 10.255.255.255
172.16.0.0/12       172.16.0.0  – 172.31.255.255
192.168.0.0/16      192.168.0.0 – 192.168.255.255
```

The middle one catches people out: 172.16.0.0/12 covers **172.16 to 172.31** only. Use the block-size method: /12 is block size 16 in the second octet, so 16 to 31. **172.32.1.1 is a public address.**

? [sm62-172] Is 172.32.1.1 a private address? = no

? [sm62-range] What is the last private address in the 172.16.0.0/12 range? = 172.31.255.255

## Special Ranges

### Addresses you shouldn't give a host

- **127.0.0.0/8**: loopback. 127.0.0.1 always means "this device".
- **169.254.0.0/16**: APIPA (link-local). A Windows PC gives itself one of these when it can't reach a DHCP server, which is a strong clue when troubleshooting.
- **0.0.0.0**: "this network" or "any". As a route, 0.0.0.0/0 is the default route.
- **255.255.255.255**: limited broadcast to everyone on the local network (DHCP uses it).
- **224.0.0.0 – 239.255.255.255**: multicast (class D), for example OSPF's 224.0.0.5.

? [sm62-apipa] A PC shows the address 169.254.33.10. What has most likely failed? = DHCP | the DHCP server | dhcp

? [sm62-loop] Which address range is reserved for loopback? = 127.0.0.0/8 | 127.0.0.0

## Classes

### The old way, still on the exam

Before CIDR, the first octet decided the mask. You still see these names:

```cli
Class A   1 – 126     default mask /8   (255.0.0.0)
Class B   128 – 191   default mask /16  (255.255.0.0)
Class C   192 – 223   default mask /24  (255.255.255.0)
Class D   224 – 239   multicast
Class E   240 – 255   experimental
```

(127 is left out of class A because it is loopback.)

? [sm62-class] What class is 150.10.1.1? = B | class B

? [sm62-default] What is the default (classful) mask of 10.20.30.40?
(x) 255.0.0.0
( ) 255.255.0.0
( ) 255.255.255.0
( ) 255.255.255.252

## Subnet, Host or Broadcast?

### The final sort

[drill address-type 4]

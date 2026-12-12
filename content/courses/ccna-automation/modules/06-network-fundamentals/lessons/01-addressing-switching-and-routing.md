---
key: 6.1
title: Addressing, Switching, Routing and Topologies
description: MAC addresses and VLANs, IP addresses, masks, gateways and routes, what switches, routers, firewalls and load balancers do, and how to read a topology diagram with its port values.
objectives: 6.1, 6.2, 6.3, 6.4
---

## Layer 2: MAC Addresses and VLANs

### Local delivery

- A **MAC address** is a 48-bit hardware address (`00:1A:2B:3C:4D:5E`); the first half identifies the manufacturer (OUI). Switches use it to deliver **frames within one network**, learning which port each MAC is on.
- A **VLAN** splits one switch into separate broadcast domains: hosts in VLAN 10 and VLAN 20 can't talk without a router. VLANs separate users, voice, servers and guests for security and to limit broadcasts. **Trunks** (802.1Q) carry several VLANs on one link with a tag in each frame.

## Layer 3: IP Addressing and Routing

### Getting between networks

- An **IPv4 address** (`192.168.10.25`) plus a **subnet mask** or **prefix** (`255.255.255.0` = `/24`) identifies the host and its network. Hosts on the same subnet talk directly; anything else goes to the **default gateway**, a router on the subnet.
- **Routers** forward packets between networks using a **routing table**: each route is a destination prefix and a next hop; the **longest prefix match** wins; a **default route** (`0.0.0.0/0`) catches the rest.
- **IPv6** addresses are 128 bits (`2001:db8:10::25/64`).

```python Subnet facts with the ipaddress module
#! expect: 192.168.10.0/26 has 62 usable hosts
import ipaddress

host = ipaddress.ip_interface("192.168.10.25/26")
net = host.network
print(f"{net} has {net.num_addresses - 2} usable hosts")
print("Mask:", net.netmask, " Broadcast:", net.broadcast_address)
print("Gateway is probably", next(net.hosts()))
print("Is 192.168.10.70 local?", ipaddress.ip_address("192.168.10.70") in net)
```

Python's built-in `ipaddress` module does subnet maths for automation scripts.

? [a61-gateway] A host sends a packet to an address outside its own subnet. Where does it send it? = default gateway | the default gateway | gateway | its default gateway

## Network Components

### Who does what

| Component | Layer | Job |
|---|---|---|
| **Switch** | 2 (and 3 for multilayer) | Forwards frames by MAC within VLANs |
| **Router** | 3 | Forwards packets between networks by IP route; often NAT, VPN |
| **Firewall** | 3-7 | Permits or denies traffic by rules (addresses, ports, applications), stateful |
| **Load balancer** | 4-7 | Spreads client connections across servers, health checks |

## Reading a Topology

### Follow the path

```text
  Internet
     |
  [FW1]  outside 203.0.113.2  allows TCP 443 to 10.10.20.10
     |  inside 10.10.0.1
  [R1]  ---- 10.10.20.0/24 ---- [LB1 VIP 10.10.20.10:443] --> web1 10.10.20.11:8443
     |                                                     --> web2 10.10.20.12:8443
  [SW1] VLAN 10 users 10.10.10.0/24, gateway 10.10.10.1
```

A user's HTTPS request reaches the firewall's outside address, is allowed to the **load balancer's virtual IP** on port **443**, and the load balancer forwards it to web1 or web2 on port **8443**. To troubleshoot, check each hop and each **port value**: the firewall rule must allow 443, the load balancer's health checks must reach 8443.

? [a61-vip] In the diagram, which address and port do clients connect to? = 10.10.20.10:443 | 10.10.20.10 port 443 | 10.10.20.10 443

? [a61-fw] Which component permits or denies traffic based on rules about addresses and ports?
( ) Switch
( ) Load balancer
(x) Firewall
( ) Hub

## Lesson Summary

### What to remember

- **MAC** (48-bit, local delivery by switches); **VLANs** separate broadcast domains; trunks carry many VLANs.
- **IP + mask/prefix** define host and network; off-subnet traffic goes to the **default gateway**; routers use **longest prefix match** and default routes.
- **Switch** (L2), **router** (L3), **firewall** (rules), **load balancer** (distribution, VIP, health checks).
- Read topologies hop by hop, checking addresses and **port values**.

---
key: 13.4
title: DHCP Snooping and Dynamic ARP Inspection
description: Stop rogue DHCP servers with DHCP snooping, then use its binding table to block ARP spoofing with dynamic ARP inspection.
lab: dhcp-snooping
labTasks: all
objectives: 4.7, 4.7.a, 4.7.b
labObjectives:
- See a rogue DHCP server hand out a fake default gateway
- Enable DHCP snooping and trust only the real server's port
- Check the DHCP snooping binding table
- Enable dynamic ARP inspection and prove a static-address host is blocked
---

## The Rogue DHCP Server

### Who answers first wins

DHCP clients take the **first offer** they hear. If someone plugs a small router or a laptop running a DHCP server into an access port, it can answer before the real server and hand out **itself** as the default gateway or DNS server. Every packet the users send to the internet now goes through the attacker: a **man-in-the-middle** attack. Even an accidental home router plugged in by a staff member breaks the network for everyone it answers.

In this lab, the real gateway and DHCP server is R1 (192.168.1.1) on S1's G0/1. A router called ROGUE on Fa0/5 is handing out 192.168.1.66 as the gateway. Renew PC1's address and see which one answers:

[task 1]

? [l134-first] Which DHCP offer does a client normally accept? = the first | first | the first one | first offer | the first offer | first one | the first offer received | first received | the first one received | first to arrive | the first to arrive | the first one to arrive | earliest | the earliest | the earliest offer

## DHCP Snooping

### Trusted and untrusted ports

**DHCP snooping** makes the switch inspect DHCP messages and decide per port:

- **Trusted** ports: where the real DHCP server (or the uplink towards it) is. Every DHCP message is allowed.
- **Untrusted** ports: every other port, which is all ports by default once snooping is on. Clients may send DISCOVER and REQUEST, but server messages (**OFFER** and **ACK**) arriving there are **dropped**.

```cli
S1(config)# ip dhcp snooping
S1(config)# ip dhcp snooping vlan 1
S1(config)# no ip dhcp snooping information option
S1(config)# interface g0/1
S1(config-if)# ip dhcp snooping trust
```

- Snooping must be enabled **globally** and **per VLAN**.
- By default the switch inserts **option 82** (relay information) into requests. Many servers, including a Cisco router acting as DHCP server, drop those requests, so it's common to turn insertion off when the server is on the same subnet.
- Untrusted ports can also be rate limited (`ip dhcp snooping limit rate 10`) to stop DHCP starvation attacks.

[task 2]

![DHCP snooping trusting the uplink and dropping offers from a rogue server on an untrusted port](media/ccna-dhcp-snooping.svg)

? [l134-untrusted] What happens to a DHCP OFFER that arrives on an untrusted port?
( ) It is forwarded normally
(x) It is dropped
( ) It is sent only to the trusted port
( ) The port is err-disabled immediately

? [l134-trust] Which interface command marks the port to the real DHCP server as trusted? = ip dhcp snooping trust

### The binding table

As leases pass through, the switch records each one in the **DHCP snooping binding table**: MAC address, IP address, lease time, VLAN and port. That table is what the next feature uses.

```cli
S1# show ip dhcp snooping binding
MacAddress          IpAddress      Lease(sec)  Type           VLAN  Interface
0050.7966.6801      192.168.1.10   86400       dhcp-snooping   1    FastEthernet0/1
0050.7966.6802      192.168.1.11   86400       dhcp-snooping   1    FastEthernet0/2
```

[task 3]

## Dynamic ARP Inspection

### Stopping ARP spoofing

ARP has no security: any host can reply "192.168.1.1 is at my MAC address", and others will believe it and send their traffic to the attacker. That's **ARP spoofing** (or ARP poisoning).

**Dynamic ARP inspection (DAI)** checks every ARP message on **untrusted** ports against the DHCP snooping binding table. If the IP-to-MAC pair in the ARP message isn't in the table for that port, the ARP is **dropped**. Trusted ports (uplinks, routers) are not checked.

```cli
S1(config)# ip arp inspection vlan 1
S1(config)# interface g0/1
S1(config-if)# ip arp inspection trust
```

A side effect: a host with a manually typed **static address** has no binding, so its ARP requests are dropped too. That's often exactly what you want, but real servers with static addresses need either a trusted port or a static entry (an **ARP ACL**).

[task 4]

[task 5]

![An attacker sending fake ARP replies, stopped by Dynamic ARP Inspection](media/ccna-dai.svg)

? [l134-dai-table] What does dynamic ARP inspection compare ARP messages against?
( ) The MAC address table
( ) The routing table
(x) The DHCP snooping binding table
( ) The port security sticky addresses

? [l134-static] Why is the STATIC PC blocked after DAI is enabled?
(x) Its address has no entry in the DHCP snooping binding table
( ) Its port is trusted
( ) Its MAC address is too old
( ) DAI blocks all ICMP traffic

## Lesson Summary

### What to remember

- A rogue DHCP server can hand out a fake gateway: a man-in-the-middle attack.
- **DHCP snooping**: enable globally and per VLAN; **trust** only ports towards the real server; server messages on untrusted ports are dropped.
- It builds the **binding table** (MAC, IP, VLAN, port).
- **DAI** drops ARP messages on untrusted ports that don't match the binding table, stopping ARP spoofing; trust uplinks and router ports.
- Static-address hosts need a trusted port or an ARP ACL once DAI is on.

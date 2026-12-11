---
key: 5.1
title: Plan Before You Build
description: Turn a customer's request into an addressing plan, decide which devices get fixed addresses, and set up a router as a DHCP server.
objectives: 5.1
---

## The Customer

### What they asked for

A small accounting firm is moving into a new office. The owner's request, as it usually arrives:

- "Our staff computers need to get on the internet."
- "We don't want to set up every laptop by hand."
- "Our IT person needs to be able to log in to the equipment."

The kit: one Cisco router, one Cisco switch, two staff PCs to start with, and an internet line. The provider has sent an email: *Your link is 203.0.113.0/30. Your router is 203.0.113.2, ours is 203.0.113.1.*

Professionals don't start typing commands yet. They start with a plan.

## The Addressing Plan

### Pick the networks

Two networks are involved:

- **Staff LAN**: a private range we choose. `192.168.10.0/24` gives 254 usable addresses, plenty for a growing office.
- **Internet link**: `203.0.113.0/30`, chosen by the provider. A /30 has exactly **two** usable addresses, one for each end of the link, which is all a link between two routers needs.

? [s51-slash30] How many usable addresses does a /30 network have? = 2 | two

### Who gets a fixed address

Devices other people need to find stay put; everything else gets DHCP. Write it down before you build:

| Device | Interface | Address | How |
|---|---|---|---|
| OFFICE-R1 | G0/0 (staff) | 192.168.10.1/24 | Static, the staff gateway |
| OFFICE-R1 | G0/1 (internet) | 203.0.113.2/30 | Static, given by the provider |
| OFFICE-SW | VLAN 1 | 192.168.10.2/24 | Static, for management |
| Reserved | | 192.168.10.3 to .20 | Future printers and servers |
| Staff PCs | | 192.168.10.21 and up | DHCP from the router |

That table is the **documentation**. When something breaks at 8 a.m., it's what the next technician reaches for.

? [s51-switch] Why does the switch get a static address instead of one from DHCP?
( ) Switches can't use DHCP
(x) So the IT person always knows where to find it
( ) Static addresses are faster
( ) DHCP only works for PCs

## The Router as DHCP Server

### Three parts

In Module 2 a router was already handing out addresses. Now you'll configure it yourself:

```cli
OFFICE-R1(config)# ip dhcp excluded-address 192.168.10.1 192.168.10.20
OFFICE-R1(config)# ip dhcp pool STAFF
OFFICE-R1(dhcp-config)# network 192.168.10.0 255.255.255.0
OFFICE-R1(dhcp-config)# default-router 192.168.10.1
OFFICE-R1(dhcp-config)# dns-server 8.8.8.8
```

- `ip dhcp excluded-address` keeps a range out of the pool, so DHCP never hands out the router's, switch's or printers' addresses. Set it **first**.
- `network` is the range the pool hands out from.
- `default-router` is the gateway the PCs receive, and `dns-server` is the DNS server they receive.

The pool name (`STAFF`) is just a label.

? [s51-exclude] Which command stops the router handing out 192.168.10.1 to 192.168.10.20? = ip dhcp excluded-address 192.168.10.1 192.168.10.20

? [s51-defrouter] Inside a DHCP pool, which command sets the default gateway the PCs receive?
( ) ip default-gateway
(x) default-router
( ) network
( ) gateway

### The build order

Build in an order that lets you test as you go:

- **1.** Name and secure both devices.
- **2.** Address the router's interfaces and bring them up.
- **3.** DHCP, then renew the PCs and check they got the right settings.
- **4.** The default route to the provider, then test the internet.
- **5.** The switch's management address, then save everything.

Test after every step. If step 3 fails, you know the problem is in step 3, not somewhere in fifty commands.

## Lesson Summary

### What to remember

- Plan first: networks, which devices get **static** addresses, a range for **DHCP**, and write it down.
- A **/30** has two usable addresses, perfect for a link between two routers.
- Router DHCP: `ip dhcp excluded-address` first, then `ip dhcp pool` with `network`, `default-router` and `dns-server`.
- Build in small steps and test after each one.

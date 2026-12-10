---
key: 2.2
title: DHCP: Settings on Autopilot
description: How DHCP gives devices their IP address, mask, gateway and DNS server automatically, and what it means when it fails.
objectives: 2.2
---

## Why DHCP Exists

### Nobody types addresses by hand

Every device needs four settings: an **IP address**, a **subnet mask**, a **default gateway** and a **DNS server**. Typing them by hand into hundreds of laptops and phones would be slow, and one typo breaks a device.

**DHCP** (Dynamic Host Configuration Protocol) does it automatically. A **DHCP server** holds a pool of addresses and hands one out, with all the other settings, to each device that asks. In a small office the router is usually the DHCP server; in a big company it is often a dedicated server.

Devices that must always keep the same address, such as routers, switches, printers and servers, normally get a **static** address typed in by hand instead.

? [s22-what] Which settings can DHCP give a PC? (choose the best answer)
( ) Only an IP address
( ) Only the default gateway
(x) The IP address, subnet mask, default gateway and DNS server
( ) The PC's MAC address

## The Four Steps: DORA

### Discover, Offer, Request, Acknowledge

When a device joins the network with DHCP turned on, four messages go back and forth:

- **Discover**: the device broadcasts "Is there a DHCP server out there?" It has no address yet, so it can't ask anyone directly.
- **Offer**: the server replies with an address it can lend.
- **Request**: the device says "Yes, I'd like that one."
- **Acknowledge**: the server confirms, and the device starts using the settings.

The address is only lent, for a time called the **lease**. Before the lease runs out, the device renews it, normally getting the same address again.

? [s22-dora] What is the first message a device sends when it asks for an address with DHCP? = discover | dhcp discover | dhcpdiscover

? [s22-lease] How long a device may keep an address from DHCP before renewing it is called the: = lease | the lease | lease time

## DHCP on a Windows PC

### Checking and renewing

`ipconfig /all` shows whether DHCP is on and which server answered:

```cli
   DHCP Enabled. . . . . . . . . . . : Yes
   IPv4 Address. . . . . . . . . . . : 192.168.1.21(Preferred)
   Subnet Mask . . . . . . . . . . . : 255.255.255.0
   Default Gateway . . . . . . . . . : 192.168.1.1
   DHCP Server . . . . . . . . . . . : 192.168.1.1
   DNS Servers . . . . . . . . . . . : 192.168.2.53
```

Two commands every technician uses:

- `ipconfig /release` gives the address back.
- `ipconfig /renew` asks for a new one, running DORA again.

### When DHCP fails: 169.254.x.x

If a Windows PC set to DHCP gets no answer, it gives itself an address starting with **169.254**. This is called **APIPA**. It lets the PC talk to other PCs in the same situation, but it has no gateway, so it can't reach anything else.

So if you ever see a `169.254.x.x` address, the PC is asking for an address and nobody is answering: check the cable, the switch port, and whether the DHCP server is running.

? [s22-apipa] A PC set to DHCP shows the address 169.254.37.12. What does that tell you?
( ) The PC is working normally
(x) The PC asked for an address and no DHCP server answered
( ) The PC has a static address
( ) The PC is connected to the internet

## Lesson Summary

### What to remember

- **DHCP** gives devices their IP address, mask, default gateway and DNS server automatically; routers, switches, printers and servers usually get **static** addresses.
- The four DHCP steps are **DORA**: Discover, Offer, Request, Acknowledge.
- An address is lent for a **lease** and renewed before it runs out.
- `ipconfig /all` shows the DHCP server; `ipconfig /release` and `ipconfig /renew` give the address back and ask again.
- A **169.254.x.x** (APIPA) address means DHCP failed: no server answered.

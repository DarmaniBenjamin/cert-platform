---
key: 2.1
title: MAC Addresses, Switches and ARP
description: How a switch learns where every device is, and how a PC finds the hardware address of the device it wants to talk to.
objectives: 2.1
---

## The Hardware Address

### What a MAC address looks like

Every network card has a **MAC address**: 48 bits, written as 12 hexadecimal digits. Windows writes it with dashes, Cisco devices with dots, and many other systems with colons, but it is the same address:

```cli
00-60-2F-82-4A-B2     (Windows)
0060.2f82.4ab2        (Cisco)
00:60:2F:82:4A:B2     (Linux, phones)
```

The first half is the **OUI** (organizationally unique identifier), which tells you who made the card. The second half is a serial number chosen by the manufacturer, so no two cards should ever share an address.

On a Windows PC, `getmac` or `ipconfig /all` (look for **Physical Address**) shows it.

? [s21-bits] How many bits long is a MAC address? = 48 | 48 bits

? [s21-oui] What does the first half of a MAC address (the OUI) identify?
( ) The network the device is on
(x) The company that made the network card
( ) The device's IP address
( ) The switch port the device uses

## How a Switch Learns

### The MAC address table

A switch starts with an empty **MAC address table**. Every time a frame arrives, the switch reads its **source** MAC address and notes which port it came in on. After a few seconds of normal traffic, the switch knows where every active device is.

When a frame arrives for a destination the switch already knows, it sends it out of that one port only. That is what makes a switch efficient: PC-A's traffic to the printer doesn't bother anyone else.

### Flooding

What if the switch doesn't know the destination yet, or the frame is a **broadcast** meant for everyone? Then it **floods** the frame: it sends a copy out of every port except the one it came in on. The right device answers, the switch learns where it is from that reply, and from then on it delivers directly.

? [s21-learn] Which address does a switch read to learn where a device is connected?
(x) The source MAC address of frames it receives
( ) The destination MAC address of frames it receives
( ) The device's IP address
( ) The device's default gateway

? [s21-flood] What does a switch do with a frame for a MAC address it hasn't learned yet? = flood it | floods it | flood | floods | sends it out every port | out every port

## ARP: From IP Address to MAC Address

### Asking the network

Applications work with IP addresses, but on the local network the frame needs a MAC address. **ARP** (Address Resolution Protocol) bridges the gap:

- PC-A wants to reach `192.168.1.1`. It sends an ARP request as a broadcast: "Who has 192.168.1.1? Tell 192.168.1.10."
- Every device hears it, but only the owner of `192.168.1.1` replies, directly to PC-A, with its MAC address.
- PC-A stores the answer in its **ARP table** for a few minutes, so it doesn't have to ask again.

To reach a device on **another** network, a PC never ARPs for that device. It ARPs for its **default gateway** instead, because the gateway is the next stop.

```walkthrough PC-A finds its gateway's MAC address
devices: PC-A | S1 | R1
---
at: PC-A
title: PC-A needs the gateway's MAC address
ARP table: (empty)
text: PC-A wants to send something to the internet, so it has to send it to 192.168.1.1 first. It doesn't know the router's MAC address yet.
---
at: PC-A > S1
title: PC-A asks everyone
MAC: PC-A > everyone (FFFF.FFFF.FFFF)
ARP: Who has 192.168.1.1? Tell 192.168.1.10
text: This is a broadcast. S1 sends it out of every port, so every device on the network hears it.
---
at: S1 > R1
title: Only the router answers
MAC: PC-A > everyone (FFFF.FFFF.FFFF)
ARP: Who has 192.168.1.1? Tell 192.168.1.10
text: Other PCs see the question, see it's not their address and ignore it.
---
at: R1 > PC-A
title: R1 replies directly to PC-A
MAC: R1 > PC-A
ARP: 192.168.1.1 is at R1's MAC address
text: The reply is sent only to PC-A, not to everyone.
---
at: PC-A
title: PC-A remembers the answer
ARP table: 192.168.1.1 = R1's MAC address
text: Now PC-A can send to the gateway straight away, and it won't ask again for a few minutes.
```

### Seeing the ARP table

On Windows, `arp -a` shows what the PC has learned:

```cli
C:\> arp -a

Interface: 192.168.1.10 --- 0xb
  Internet Address      Physical Address      Type
  192.168.1.1           00-01-64-06-1a-01     dynamic
```

? [s21-arp-remote] PC-A (192.168.1.10) wants to reach a server at 10.5.5.5 on another network. Whose MAC address does PC-A ask for with ARP?
( ) The server's
(x) Its default gateway's
( ) The switch's
( ) Nobody's: ARP isn't used

? [s21-arp-cmd] Which Windows command shows the PC's ARP table? = arp -a | arp

## Lesson Summary

### What to remember

- A **MAC address** is 48 bits (12 hex digits); the first half, the **OUI**, identifies the manufacturer.
- A switch learns from the **source** MAC address of each frame and builds its **MAC address table**.
- Frames for unknown destinations, and broadcasts, are **flooded** out of every other port.
- **ARP** finds the MAC address for an IP address on the same network, with a broadcast request and a direct reply.
- For other networks, a PC ARPs for its **default gateway**. `arp -a` shows the ARP table.

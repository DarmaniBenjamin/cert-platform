---
key: 2.1
title: Ethernet and MAC Addressing
description: How Ethernet frames are built, how MAC addresses identify devices, and how a switch learns, forwards, floods and ages entries in its MAC address table.
lab: mac-learning
labTasks: all
objectives:
labObjectives:
- Read an empty and a populated MAC address table
- Generate traffic and watch the switch learn source addresses
- Count learned addresses with show mac address-table count
- Clear the table and watch the switch learn again
- Find the MAC address aging time
---

## The Ethernet Frame

### What travels on the wire

On a LAN, data is carried inside **Ethernet frames**. Whatever a host sends, whether a web request or a ping, gets wrapped in a frame at Layer 2 before it leaves the network card. Every frame has the same basic layout:

![The fields of an Ethernet II frame](media/ccna-ethernet-frame.svg)

- **Preamble and SFD** (8 bytes): a pattern of bits that lets the receiver synchronize, ending with the Start Frame Delimiter that says "the frame begins now".
- **Destination MAC address** (6 bytes): who the frame is for.
- **Source MAC address** (6 bytes): who sent it.
- **Type** (2 bytes): which protocol is inside, for example `0x0800` for IPv4, `0x86DD` for IPv6 and `0x0806` for ARP.
- **Data** (46 to 1500 bytes): the packet being carried. 1500 bytes is the standard Ethernet **MTU**.
- **FCS** (4 bytes): the Frame Check Sequence, a CRC value the receiver recalculates. If the values don't match, the frame was damaged on the way and is discarded.

Notice that the destination comes **before** the source. A switch can start deciding where to send a frame as soon as it has read the first few bytes.

? [l21-fcs] Which field lets a receiver detect that a frame was damaged in transit?
( ) Type
( ) Preamble
(x) FCS
( ) Source MAC address

? [l21-type-ipv4] What value in the Type field means the frame carries an IPv4 packet? = 0x0800 | 0800 | 0x800

## MAC Addresses

### 48 bits that identify an interface

A **MAC address** is a 48-bit address assigned to every Ethernet interface, usually burned in by the manufacturer. It is written as 12 hexadecimal digits, in different styles depending on the system:

- Cisco IOS: `0060.2f81.4ab1`
- Windows: `00-60-2F-81-4A-B1`
- Linux and macOS: `00:60:2f:81:4a:b1`

All three are the same address. The first 24 bits are the **OUI (Organizationally Unique Identifier)**, which identifies the manufacturer; the last 24 bits are assigned by that manufacturer to make the address unique.

### Unicast, broadcast and multicast

- A **unicast** address identifies one interface. Most frames are unicast.
- The **broadcast** address `FFFF.FFFF.FFFF` means "every device on this LAN". ARP requests and DHCP discovery messages use it.
- A **multicast** address targets a group of interfaces that have joined it. IPv4 multicast frames use MAC addresses beginning `0100.5e`.

? [l21-mac-bits] How many bits long is a MAC address? = 48 | 48 bits

? [l21-broadcast-mac] Which destination MAC address means a frame is for every device on the LAN?
( ) 0000.0000.0000
(x) FFFF.FFFF.FFFF
( ) 0100.5E00.0001
( ) The router's MAC address

? [l21-oui] What does the first half of a MAC address (the OUI) identify? = manufacturer | the manufacturer | vendor | the vendor

## How a Switch Learns

### The MAC address table

A switch keeps a **MAC address table** (also called the CAM table) that maps each MAC address to the port where that device is connected. When a switch first powers on, the table is empty.

Open the lab on the right, select **S1** and look at the table before any traffic has flowed:

```cli
S1> enable
S1# show mac address-table
```

- `enable`: move to privileged mode (`#`), where the `show` commands live.
- `show mac address-table`: display the table. Right now it should be nearly empty.

[task 1]

### Learning from the source address

A switch learns by reading the **source MAC address** of every frame it receives. If a frame from `0060.2f81.4ab1` arrives on port Fa0/1, the switch now knows that this address lives on Fa0/1, and records it as a **DYNAMIC** entry.

![A switch learning source MAC addresses, flooding an unknown destination and forwarding a known one](media/ccna-mac-learning.svg)

Make some traffic: select **PC1** and ping PC2.

```cli
C:\> ping 192.168.20.12
```

[task 2]

Now run `show mac address-table` on S1 again. The switch has learned PC1 and PC2, each on its own port. Count the entries with:

```cli
S1# show mac address-table count
```

Adding `count` to the end shows only how many addresses the switch has learned, instead of listing them all.

[task 3]

? [l21-learn-from] Which address does a switch read to learn where a device is connected?
(x) The source MAC address
( ) The destination MAC address
( ) The source IP address
( ) The destination IP address

## Forwarding, Flooding and Filtering

### Three possible decisions

When a frame arrives, the switch looks up the **destination** MAC address and makes one of three decisions:

- **Forward**: the destination is in the table, on a different port. The frame goes out of that one port only. This is called **frame switching** of a known unicast.
- **Flood**: the destination is **not** in the table (an *unknown unicast*), or it is a broadcast or multicast. The switch sends the frame out of **every port except the one it arrived on**, within the same VLAN, so the destination will receive it wherever it is.
- **Filter**: the destination is on the **same port** the frame arrived on. The switch drops the frame, because the destination has already received it.

Flooding is not an error. It is how a switch reaches a device it hasn't heard from yet. As soon as that device replies, the switch learns its address and future frames are forwarded directly.

? [l21-unknown-unicast] A frame arrives for a destination MAC address that is not in the switch's table. What does the switch do?
( ) Drops the frame
( ) Sends it back out of the port it arrived on
(x) Floods it out of every port except the one it arrived on
( ) Sends it to the default gateway

? [l21-broadcast-flood] What does a switch do with a frame sent to FFFF.FFFF.FFFF? = flood | floods it | flood it | flooding

### Aging and clearing entries

Devices move, unplug or shut down, so a switch doesn't keep entries forever. Each dynamic entry has an **aging timer**; if no frame from that address arrives for **300 seconds** (the default), the entry is removed. Every new frame from the device resets its timer.

You can also clear the table by hand. Do that now, generate new traffic and watch the switch learn again:

```cli
S1# clear mac address-table dynamic
```

`clear` empties something; here it deletes every **dynamic** (learned) entry from the MAC address table. Then ping from a PC so the switch has new traffic to learn from:

```cli
C:\> ping 192.168.20.13
```

[task 4]

Finally, check the aging timer:

```cli
S1# show mac address-table aging-time
```

`aging-time` shows how many seconds an entry stays in the table without hearing from that device.

[task 5]

? [l21-aging] What is the default MAC address aging time on a Cisco switch, in seconds? = 300 | 300 seconds

## Collision and Broadcast Domains

### Where frames can reach

Two terms describe how far traffic spreads:

- A **collision domain** is the set of devices whose transmissions could collide. On a hub, every port shares one collision domain. On a switch, **every port is its own collision domain**, and with full duplex there are no collisions at all.

![A hub shares one collision domain between all its ports, while a switch gives every port its own](media/ccna-collision-domains.svg)

- A **broadcast domain** is the set of devices that receive each other's broadcasts. A switch floods broadcasts out of all ports, so **all ports in the same VLAN form one broadcast domain**. Routers do not forward broadcasts, so each router interface marks the edge of a broadcast domain.

![A router splits two LANs into two broadcast domains; the switches flood broadcasts only inside their own](media/ccna-broadcast-domains.svg)

> Note: A 24-port switch with all ports in VLAN 1 has 24 collision domains but only one broadcast domain. VLANs, which you will meet in Module 6, are how switches split one big broadcast domain into several smaller ones.

? [l21-broadcast-domains] A switch has 24 ports, all in VLAN 1. How many broadcast domains does it have? = 1 | one

? [l21-router-boundary] Which device marks the boundary of a broadcast domain?
( ) A hub
( ) A Layer 2 switch
(x) A router
( ) A repeater

### Counting them in a diagram

Exam questions often show a topology and ask how many of each there are. Count them separately:

- **Collision domains:** count the links. Every link on a **switch or router port** is one. All the links on a **hub** (and on hubs cabled to it) are just **one** between them, because a hub repeats every frame out of every port.
- **Broadcast domains:** count the LANs that routers separate. Every **router interface** starts a new one, including a link between two routers. Switches and hubs never split a broadcast domain (switches only do with VLANs, coming in a later module).

![Counting a router with a switch and a hub: 5 collision domains and 2 broadcast domains](media/ccna-domains-count.svg)

Practise until it's quick. Each question is a new network, and the working is shown after you answer.

[drill domains-basic 5]

## Lesson Summary

### What to remember

- An Ethernet frame carries the **destination MAC, source MAC, Type, data and FCS**; the FCS detects damaged frames.
- A **MAC address** is 48 bits, written as 12 hex digits; the first 24 bits are the manufacturer's **OUI**.
- Switches **learn** from the **source** MAC address and record it against the incoming port.
- They **forward** known unicasts out of one port, **flood** unknown unicasts, broadcasts and multicasts, and **filter** frames whose destination is on the incoming port.
- Dynamic entries **age out after 300 seconds** of silence; `clear mac address-table dynamic` empties the table.
- Every switch port is its own **collision domain**; all ports in a VLAN share one **broadcast domain**, which routers bound.

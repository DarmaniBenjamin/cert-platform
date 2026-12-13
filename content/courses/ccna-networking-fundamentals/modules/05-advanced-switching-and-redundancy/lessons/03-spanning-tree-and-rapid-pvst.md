---
key: 5.3
title: Spanning Tree and Rapid PVST+
description: Why redundant switch links cause loops, how spanning tree elects a root bridge and chooses root, designated and alternate ports, the port states and roles of STP and RSTP, and how to control the root with Rapid PVST+.
lab: stp-root
labTasks: all
objectives: 2.5, 2.5.a, 2.5.b, 2.5.c
labObjectives:
- Make a chosen switch the root bridge with root primary
- Make a second switch the backup root with root secondary
- Predict and confirm which port spanning tree blocks
- Change the spanning tree mode to Rapid PVST+
- Protect PC ports with PortFast and BPDU guard
---

## The Problem: Layer 2 Loops

### Why redundancy is dangerous

Good networks have redundant links between switches, so one failed cable doesn't cut anyone off. But redundant links create **loops**, and Ethernet frames have **no TTL** field, so nothing stops a looping frame. A single loop causes three problems within seconds:

- **Broadcast storms**: a broadcast is flooded around the loop, copied at every switch, again and again, until links and CPUs are saturated.
- **MAC address table instability**: the same source MAC arrives on different ports as copies circle, so the table keeps changing (MAC flapping).
- **Duplicate frames**: hosts receive several copies of the same frame.

**STP (Spanning Tree Protocol, IEEE 802.1D)** prevents this. Switches exchange **BPDUs (Bridge Protocol Data Units)**, agree on a loop-free tree, and **block** just enough ports to break every loop. If an active link fails, a blocked port is unblocked.

![A broadcast looping forever around three switches without spanning tree](media/ccna-stp-loop.svg)

? [l53-ttl] Why does a Layer 2 loop never stop by itself?
( ) Switches don't forward broadcasts
(x) Ethernet frames have no TTL field
( ) BPDUs are sent every 2 seconds
( ) MAC addresses are flooded

? [l53-bpdu] What are the messages switches exchange to build the spanning tree called? = bpdu | bpdus | bridge protocol data units

## Electing the Root Bridge

### The bridge ID

Every switch has a **bridge ID (BID)**, made of two parts:

- **Bridge priority**: 0–61440 in steps of 4096, **32768 by default**. Cisco's PVST+ adds the VLAN number (the **extended system ID**), so in VLAN 10 the default priority shows as **32778**.
- **MAC address**: the switch's base MAC address, used as a tie-breaker.

The switch with the **lowest** bridge ID becomes the **root bridge**: lowest priority first, then lowest MAC. With all priorities left at the default, the oldest switch (lowest MAC) usually wins, which is often an access switch in a corner, not the powerful distribution switch you would choose. That's why you always set the root yourself.

### Choosing the root

Two ways to set the priority for one or more VLANs:

```cli
SW3(config)# spanning-tree vlan 1,10,20 root primary
SW2(config)# spanning-tree vlan 1,10,20 root secondary
```

- `root primary` sets the priority to **24576**, or 4096 below the current root if that is already lower.
- `root secondary` sets **28672**, so this switch takes over if the root fails.

You can also set the value directly: `spanning-tree vlan 10 priority 4096`.

The lab for this lesson is three switches in a triangle. Check who is root now with `show spanning-tree root` on any switch. Then make SW3 the root for VLANs 1, 10 and 20, and SW2 the backup.

[task 1]

[task 2]

? [l53-default-priority] What is the default bridge priority, before the VLAN number is added? = 32768

? [l53-sys-id] A switch with default priority shows priority 32788 for a VLAN. Which VLAN is it? = 20 | vlan 20

? [l53-tie] Two switches have the same priority. Which becomes root?
( ) The one with the most ports
(x) The one with the lowest MAC address
( ) The one with the highest MAC address
( ) The one that booted first

## Choosing Port Roles

### Root ports

Every **non-root** switch picks **one root port**: the port with the best path to the root. The comparison, in order:

- Lowest **root path cost**: the sum of the port costs along the path to the root.
- Lowest **neighbor bridge ID** (the switch on the other end).
- Lowest **neighbor port ID** (port priority, default 128, then port number).

Default port costs (short method):

- 10 Mb/s: **100**
- 100 Mb/s: **19**
- 1 Gb/s: **4**
- 10 Gb/s: **2**

### Designated and alternate ports

On every **link**, one port is the **designated port**: the one on the switch with the lower cost to the root (then lower bridge ID). It forwards frames onto that link. **All ports on the root bridge are designated.**

![Root, designated and alternate ports in a three-switch triangle](media/ccna-stp-roles.svg)

Any port that is neither root nor designated becomes an **alternate port** and is **blocked**. A **backup port** is a blocked port that connects to the same segment as another port on the same switch, which only happens with hubs.

### Walk through the lab

With SW3 as root, SW1 and SW2 each reach it directly over a 1 Gb/s link at cost **4**, so those are their root ports. On the SW1–SW2 link, both switches have cost 4 to the root, so the tie-breaker is the **bridge ID**: SW2 has priority 28672 (backup root) and SW1 has the default 32768, so **SW2's** port is designated and **SW1 G0/1** becomes the **alternate (blocking)** port.

```cli
SW1# show spanning-tree vlan 10
...
Interface           Role Sts Cost      Prio.Nbr Type
------------------- ---- --- --------- -------- --------------------------------
Fa0/1               Desg FWD 19        128.1    P2p
Gi0/1               Altn BLK 4         128.25   P2p
Gi0/2               Root FWD 4         128.26   P2p
```

[task 3]

? [l53-cost-gig] What is the default STP cost of a 1 Gb/s port? = 4

? [l53-root-ports] Which statement is true about the root bridge?
( ) It has one root port
(x) All its active ports are designated ports
( ) It blocks one port per VLAN
( ) It has the highest bridge ID

? [l53-altn] What is a port that is neither root nor designated called in Rapid PVST+? = alternate | alternate port | altn

## STP Versions, States and Timers

### Classic 802.1D

In the original STP, a port moves through **five states**:

- **Blocking**: receives BPDUs only.
- **Listening**: sends and receives BPDUs, building the topology (15 s).
- **Learning**: learns MAC addresses but doesn't forward yet (15 s).
- **Forwarding**: sends and receives data.
- **Disabled**: administratively shut.

Its timers are **hello 2 s**, **max age 20 s** and **forward delay 15 s**. After a failure a blocked port can take **30 to 50 seconds** to start forwarding, which is far too slow for modern networks.

### RSTP and Rapid PVST+

**RSTP (Rapid Spanning Tree, IEEE 802.1w)** converges in about a second. It simplifies the states to three:

- **Discarding** (replaces blocking, listening and disabled)
- **Learning**
- **Forwarding**

and uses the roles **root, designated, alternate and backup**. An alternate port is a pre-calculated replacement root port that takes over almost instantly.

Cisco runs a separate spanning tree **per VLAN**:

- **PVST+**: per-VLAN 802.1D. The default on many Catalyst switches.
- **Rapid PVST+**: per-VLAN RSTP. The one the CCNA expects you to configure.

Running one tree per VLAN lets you make different switches root for different VLANs and use every link for some VLANs.

```cli
SW1(config)# spanning-tree mode rapid-pvst
```

Configure it on all three switches.

[task 4]

![Classic STP port states and timers compared with RSTP's discarding, learning and forwarding](media/ccna-stp-states.svg)

? [l53-rstp-states] Which state does RSTP use in place of blocking and listening? = discarding

? [l53-stp-timers] What are the default STP hello, max age and forward delay timers?
(x) 2, 20 and 15 seconds
( ) 1, 10 and 5 seconds
( ) 5, 30 and 15 seconds
( ) 10, 40 and 30 seconds

? [l53-rapid-cmd] Which command enables Rapid PVST+? = spanning-tree mode rapid-pvst

## Edge Ports

### PortFast

A port connected to a PC can never create a loop, so waiting for spanning tree to converge only delays the user (and can make DHCP time out). **PortFast** makes an access port go straight to forwarding. In RSTP terms it is an **edge port**, shown as **P2p Edge** in `show spanning-tree`.

```cli
SW1(config)# interface fa0/1
SW1(config-if)# switchport mode access
SW1(config-if)# spanning-tree portfast
%Warning: portfast should only be enabled on ports connected to a single
 host. Connecting hubs, concentrators, switches, bridges, etc... to this
 interface  when portfast is enabled, can cause temporary bridging loops.
 Use with CAUTION

%Portfast has been configured on FastEthernet0/1 but will only
 have effect when the interface is in a non-trunking mode.
SW1(config-if)# spanning-tree bpduguard enable
```

IOS prints both messages every time, so they are not errors. The second one is a reminder: PortFast is ignored on a trunk. That is why the port is made an access port first with `switchport mode access`. A port left on its default dynamic mode could become a trunk through DTP, and PortFast would then do nothing.

PortFast should only be used on ports to end devices. **BPDU guard** protects it: if a BPDU ever arrives (someone plugs in a switch), the port is **err-disabled**. You'll explore it, with root guard and the other protections, in the next lesson.

[task 5]

? [l53-portfast] Which feature lets an access port start forwarding immediately when a PC connects? = portfast

## Lesson Summary

### What to remember

- Loops cause **broadcast storms, MAC flapping and duplicate frames**; frames have **no TTL**.
- **Root bridge**: lowest **bridge ID** (priority, then MAC). Default priority **32768 + VLAN ID**.
- `spanning-tree vlan X root primary` (24576) and `root secondary` (28672).
- **Root port**: best path to the root (lowest cost, then neighbor BID, then neighbor port ID). Costs: **100 / 19 / 4 / 2**.
- One **designated** port per link; all root bridge ports are designated; the rest are **alternate** (blocking).
- 802.1D: blocking, listening, learning, forwarding; timers **2 / 20 / 15 s**. RSTP: **discarding, learning, forwarding**.
- **Rapid PVST+** = RSTP per VLAN: `spanning-tree mode rapid-pvst`. **PortFast** for edge ports.

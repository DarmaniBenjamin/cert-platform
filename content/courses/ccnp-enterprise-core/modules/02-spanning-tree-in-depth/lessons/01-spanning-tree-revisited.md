---
key: 2.1
title: Spanning Tree Revisited
description: The 802.1D algorithm at CCNP depth - bridge IDs and the extended system ID, the election tie-breakers, port states and timers, topology changes, and how Cisco's PVST+ runs one tree per VLAN.
lab: none
objectives: 3.1.c
---

## Why Revisit Spanning Tree?

### Loops at Layer 2

Ethernet frames have no time-to-live field. If switches are cabled in a loop with nothing to stop it, a broadcast circles forever, each switch floods it out of every other port, and within seconds the links are saturated (a **broadcast storm**), MAC tables flap between ports and the network stops. The **Spanning Tree Protocol (STP, IEEE 802.1D)** prevents this by blocking enough ports to turn the physical mesh into a loop-free tree, and unblocking them if the active path fails.

You met spanning tree at CCNA level. ENCOR expects you to predict exactly which port will block, to tune the result, and to understand the faster variants (RSTP and MST) that build on the same algorithm. This lesson rebuilds the foundations precisely.

? [l21-storm] Why can a Layer 2 loop take down a network within seconds?
(x) Ethernet frames have no TTL, so broadcasts circle and multiply forever
( ) Switches reboot when they see their own frames
( ) Routers stop routing when a loop forms
( ) The MAC table becomes read-only

## The Bridge ID

### Priority, system ID extension and MAC

Every switch has a **bridge ID (BID)** of 8 bytes:

- **Bridge priority** (4 bits): configurable in steps of **4096**, from 0 to 61440. Default 32768.
- **Extended system ID** (12 bits): the **VLAN number** (or, in MST, the instance number). This lets one switch have a different BID in every VLAN while using a single MAC address.
- **MAC address** (6 bytes): the switch's base MAC, used as the tie-breaker.

The priority you see in show spanning-tree is the configured priority **plus** the extended system ID. That is why VLAN 10 on a default switch shows priority **32778** (32768 + 10), and why the priority can only be set in multiples of 4096: the lower 12 bits are taken by the VLAN number.

```cli
DSW1# show spanning-tree vlan 10
...
  Bridge ID  Priority    32778  (priority 32768 sys-id-ext 10)
             Address     00d0.d302.7f00
```

? [l21-sysid] A switch has the default priority. What bridge priority does show spanning-tree display for VLAN 20? = 32788

? [l21-step] Why must the bridge priority be a multiple of 4096?
( ) Because BPDUs are 4096 bytes
(x) Because the lower 12 bits of the priority field carry the extended system ID (the VLAN)
( ) Because there are 4096 switches in a domain
( ) Because of the 802.1Q tag size

## The Election

### Four steps

Spanning tree builds the tree in a fixed order. Every comparison uses **lowest wins**.

- **Elect the root bridge**: the switch with the lowest BID (priority first, then MAC).
- **Choose a root port on every other switch**: the port with the lowest **root path cost**, the sum of the costs of the ports a BPDU enters on the way from the root.
- **Choose a designated port on every segment**: the port that offers the lowest cost to the root on that link. All ports on the root bridge are designated.
- **Block everything else**: the remaining ports are non-designated (802.1D) or alternate/backup (RSTP) and discard frames.

### Tie-breakers

When two paths have the same root path cost, the switch compares, in order:

- the lowest **sender bridge ID** (which neighbour is sending the BPDU);
- the lowest **sender port ID** (port priority, then port number, on the neighbour);
- the lowest **local port ID** (only matters when two ports connect to the same segment, for example through a hub).

The port ID tie-breaker uses the **neighbour's** port priority. That is the reason port priority is configured on the upstream switch: it changes which of your ports the switch below picks as its root port.

### Port costs

The default cost comes from the link speed. Cisco switches running PVST+ use the **short** (16-bit) values; MST and newer IOS releases can use **long** (32-bit) costs with spanning-tree pathcost method long.

- 10 Mb/s: 100 short, 2,000,000 long
- 100 Mb/s: 19 short, 200,000 long
- 1 Gb/s: 4 short, 20,000 long
- 10 Gb/s: 2 short, 2,000 long

? [l21-root] Which switch becomes the root bridge?
( ) The one with the highest priority
( ) The one with the most ports
(x) The one with the lowest bridge ID
( ) The one with the lowest IP address

? [l21-cost] What is the short (PVST+) default cost of a 1 Gb/s port? = 4 | four

? [l21-tiebreak] A switch has two equal-cost paths to the root through the same neighbour. What breaks the tie?
( ) Its own port numbers
(x) The neighbour's sender port ID (port priority, then port number)
( ) The MAC addresses of the PCs
( ) The VLAN number

## Port States and Timers

### 802.1D port states

A port moving from blocking to forwarding goes through:

- **Blocking**: receives BPDUs, sends no data, learns no MACs.
- **Listening**: takes part in the election, still no data, no learning (lasts the **forward delay**, 15 s).
- **Learning**: learns MAC addresses but doesn't forward data (another 15 s).
- **Forwarding**: normal operation.
- **Disabled**: administratively down.

### Timers

- **Hello** (2 s): the root sends a BPDU every hello time; the others relay it.
- **Max age** (20 s): how long a switch keeps the last BPDU it received on a port before deciding the path is gone.
- **Forward delay** (15 s): the time spent in listening and again in learning.

When an indirect link fails, a blocked port has to wait for max age (20 s) and then listening and learning (30 s): up to **50 seconds** of outage. Those timers are the reason RSTP was invented.

? [l21-states] Which 802.1D state learns MAC addresses but doesn't forward data? = learning

? [l21-50] Roughly how long can classic 802.1D take to unblock a port after an indirect failure? = 50 seconds | 50 | fifty seconds

## Topology Changes

### TCNs and MAC aging

When a port goes to forwarding or from forwarding to blocking, the MAC tables may point the wrong way. In 802.1D the switch sends a **topology change notification (TCN)** up its root port; the root then sets the **topology change** flag in its BPDUs for max age + forward delay, and every switch shortens its MAC aging time from 300 seconds to **forward delay (15 s)** so stale entries disappear.

Ports to end devices going up and down would trigger TCNs constantly, which is one reason to configure **PortFast** on them: PortFast ports don't generate TCNs.

? [l21-tcn] What does a switch do to its MAC table while the topology change flag is set?
( ) Clears it completely every second
(x) Ages entries out after the forward delay (15 s) instead of 300 s
( ) Stops learning new addresses
( ) Copies it to the root bridge

## PVST+ and Rapid PVST+

### One tree per VLAN

The IEEE originally defined one spanning tree for the whole switch (**CST**, common spanning tree). Cisco's **PVST+** runs a separate instance for **every VLAN**, each with its own root, costs and blocked ports. That allows **load sharing**: make DSW1 root for VLAN 10 and DSW2 root for VLAN 20, and the access switch forwards VLAN 10 on one uplink and VLAN 20 on the other.

The cost is CPU and bandwidth: a switch with 500 VLANs and 50 trunk ports processes 500 sets of BPDUs on each of them. **MST** (lesson 2.5) solves that by mapping many VLANs to a few instances.

**Rapid PVST+** is the same per-VLAN idea using RSTP's fast convergence, and is the recommended mode on Catalyst switches:

```cli
DSW1(config)# spanning-tree mode rapid-pvst
```

? [l21-pvst] What does PVST+ allow that a single common spanning tree does not?
( ) Faster convergence than RSTP
(x) A different root bridge, and so different blocked ports, per VLAN for load sharing
( ) Running without BPDUs
( ) Routing between VLANs

## Summary

### What to remember

- BID = priority (multiples of 4096) + extended system ID (VLAN) + MAC. Displayed priority = configured priority + VLAN.
- Election: lowest BID is root; each switch picks the root port with the lowest root path cost; each segment gets one designated port; the rest block.
- Tie-breakers: sender BID, then **sender port ID** (the neighbour's port priority and number), then local port ID.
- 802.1D states: blocking, listening, learning, forwarding; timers hello 2 s, max age 20 s, forward delay 15 s; up to 50 s to converge.
- PVST+ runs one tree per VLAN (load sharing); Rapid PVST+ does the same with RSTP.

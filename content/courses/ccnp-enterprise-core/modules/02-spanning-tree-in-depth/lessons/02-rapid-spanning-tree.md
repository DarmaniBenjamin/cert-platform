---
key: 2.2
title: Rapid Spanning Tree (802.1w)
description: How RSTP converges in about a second - new port roles and states, edge and point-to-point link types, the proposal and agreement handshake, and its faster topology change handling.
lab: none
objectives: 3.1.c
---

## From Timers to Handshakes

### What RSTP changes

**Rapid Spanning Tree (RSTP, IEEE 802.1w)**, now part of 802.1D-2004, keeps the same election as 802.1D: lowest BID root, lowest cost root port, designated ports, tie-breakers. What changes is **how fast** ports move to forwarding. Instead of waiting for timers, RSTP switches **negotiate** directly with their neighbours, and pre-calculate backup paths so they can switch to them immediately.

On point-to-point links between RSTP switches, convergence takes well under a second instead of up to 50 seconds. On Cisco switches you get it per VLAN with **Rapid PVST+**, or per instance with **MST**, which is built on RSTP.

? [l22-same] Which part of spanning tree does RSTP keep unchanged from 802.1D?
(x) The root bridge, root port and designated port election
( ) The 50-second convergence
( ) The listening state
( ) The use of TCNs sent only towards the root

## Port States

### Three states instead of five

RSTP merges blocking, listening and disabled into one state:

- **Discarding**: doesn't forward frames or learn MAC addresses.
- **Learning**: learns MAC addresses, doesn't forward yet.
- **Forwarding**: learns and forwards.

In show spanning-tree, Cisco still prints BLK for a discarding port and FWD for forwarding.

? [l22-states] Which RSTP state replaces 802.1D blocking, listening and disabled? = discarding

## Port Roles

### Root and designated, plus two backups

- **Root port**: this switch's best path to the root (same as 802.1D).
- **Designated port**: the best port on a segment towards the root (same as 802.1D).
- **Alternate port**: a discarding port that receives a better BPDU from **another switch**. It is a ready-made backup for the **root port**: if the root port fails, the alternate becomes the root port immediately, with no timers.
- **Backup port**: a discarding port that receives a better BPDU from **the same switch**, which only happens when two ports of one switch connect to a shared segment (a hub). It backs up a designated port.

```cli
DSW1# show spanning-tree vlan 20
...
Interface           Role Sts Cost      Prio.Nbr Type
------------------- ---- --- --------- -------- --------------------------------
Gi1/0/1             Desg FWD 4         128.1    P2p
Gi1/0/23            Altn BLK 4         128.23   P2p
Gi1/0/24            Root FWD 4         128.24   P2p
```

Here Gi1/0/24 is the root port and Gi1/0/23, a second link to the same upstream switch, is the alternate: if Gi1/0/24 fails, Gi1/0/23 takes over at once.

? [l22-altn] What is an RSTP alternate port?
( ) A port that connects to an end device
(x) A discarding port that provides a ready backup path to the root bridge
( ) A backup for a designated port on a shared segment
( ) A port disabled by root guard

? [l22-backup] When does a switch have an RSTP backup port?
( ) When it has two uplinks to two different switches
(x) When two of its own ports connect to the same shared segment
( ) When it is the root bridge
( ) When PortFast is enabled

## Link Types

### Edge, point-to-point and shared

How quickly a port can move to forwarding depends on what it connects to:

- **Edge port**: connects to an end device. It goes straight to forwarding and never causes a topology change. On Cisco switches an edge port is one configured with **PortFast**. If it ever receives a BPDU it loses its edge status (and BPDU guard, if configured, err-disables it).
- **Point-to-point**: a full-duplex link to another switch. Rapid convergence works here through the proposal and agreement handshake.
- **Shared**: a half-duplex link (for example through a hub). RSTP falls back to 802.1D timers.

The link type is derived from the duplex, and shown in the Type column (P2p, Shr, Edge). You can override it with spanning-tree link-type point-to-point if a port is full duplex but auto-detected wrongly.

? [l22-edge] What does Cisco configure to make a port an RSTP edge port? = portfast | spanning-tree portfast

? [l22-shared] On which link type does RSTP fall back to timer-based convergence? = shared | half-duplex

## Proposal and Agreement

### Synchronizing one link at a time

On a point-to-point link, a port that wants to become designated and forwarding doesn't wait. It sends a BPDU with the **proposal** flag set. The neighbour then:

- **Syncs**: puts all of its own non-edge designated ports into discarding, so no loop can form below it while it changes;
- sends an **agreement** back on the port that received the proposal (which becomes its root port);
- then sends proposals out of its own designated ports, so the handshake ripples down the tree one switch at a time.

When the agreement arrives, the proposing port goes straight to forwarding. Edge ports are not affected by the sync, which is why PortFast on access ports matters so much for RSTP's speed.

? [l22-sync] What does a switch do with its non-edge designated ports when it receives a proposal on its new root port?
(x) Puts them into discarding (sync) before sending the agreement
( ) Shuts them down
( ) Makes them edge ports
( ) Leaves them forwarding

## Topology Changes in RSTP

### Faster and more targeted

In RSTP only a **non-edge** port moving to forwarding counts as a topology change (a port going to discarding doesn't). The switch that detects it:

- floods BPDUs with the **TC** flag set out of all its non-edge designated ports and its root port, so the news spreads in every direction at once rather than travelling up to the root first;
- **flushes** the MAC addresses learned on all its other non-edge ports straight away, instead of reducing the aging timer.

Neighbours receiving the TC flag do the same. The result is that the whole tree relearns paths in a second or two.

### Compatibility

RSTP is backward compatible with 802.1D. If a port receives an 802.1D BPDU, it drops back to 802.1D behaviour on that port, with the old timers. Mixing the two works, but loses RSTP's speed where they meet.

? [l22-tc] In RSTP, which event is treated as a topology change?
( ) An edge port going up
( ) Any port going to discarding
(x) A non-edge port moving to forwarding
( ) A BPDU arriving on the root port

## Summary

### What to remember

- RSTP keeps the 802.1D election but converges by **negotiation**, not timers.
- States: **discarding, learning, forwarding**. Roles: **root, designated, alternate** (backup root port, from another switch) and **backup** (backup designated, same switch).
- Link types: **edge** (PortFast, immediate forwarding, no TC), **point-to-point** (full duplex, proposal/agreement), **shared** (half duplex, timers).
- **Proposal and agreement** with **sync** brings each point-to-point link to forwarding in turn.
- TCs are flooded in all directions and MAC addresses are flushed immediately. RSTP falls back to 802.1D on ports that hear 802.1D BPDUs.

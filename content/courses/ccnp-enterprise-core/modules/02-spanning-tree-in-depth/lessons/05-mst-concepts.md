---
key: 2.5
title: Multiple Spanning Tree Concepts
description: Why MST (802.1s) maps many VLANs to a few spanning tree instances, how regions, the IST, the CIST and MSTIs fit together, and what happens at a region boundary.
lab: none
objectives: 3.1.c
---

## The Problem with One Tree per VLAN

### PVST+ doesn't scale forever

Rapid PVST+ runs a separate spanning tree for every VLAN. That is what makes per-VLAN load sharing easy, but it has a cost:

- A switch with 500 VLANs on 48 trunk ports maintains 500 instances and sends and processes BPDUs for each of them every 2 seconds.
- Many of those instances are identical: in a typical design there are only **two** different topologies (left uplink forwarding or right uplink forwarding).
- PVST+ is Cisco-specific, which matters when other vendors' switches are in the network.

**Multiple Spanning Tree (MST, IEEE 802.1s)**, now part of 802.1Q, keeps the load sharing but builds only as many trees as there are different topologies. You **map** VLANs to a small number of **instances**; each instance has its own root and its own blocked ports, and every VLAN in an instance follows that instance's tree. MST uses RSTP's rapid convergence for every instance.

? [l25-why] What is the main reason to use MST instead of Rapid PVST+ in a large network?
( ) MST converges faster than RSTP
(x) Many VLANs share a few instances, so there are far fewer trees to compute and fewer BPDUs
( ) MST doesn't use BPDUs
( ) MST allows more than 4094 VLANs

? [l25-load] Can MST share traffic between two uplinks the way PVST+ does? = yes

## Regions

### Switches that agree

An **MST region** is a group of interconnected switches with the **same MST configuration**. Three things must match exactly:

- the region **name** (case-sensitive);
- the **revision** number;
- the **VLAN-to-instance mapping** table (all 4094 VLANs).

Switches compare a digest of this configuration in their BPDUs. If anything differs, even one VLAN mapped differently or a revision of 2 instead of 1, the switches are in **different regions**.

> Note: The revision number is not incremented automatically. It's just a value you set, and it must match. A common mistake is changing the mapping on one switch and the revision on another.

? [l25-match] Which three settings must match for two switches to be in the same MST region?
( ) Hostname, VTP domain and native VLAN
(x) Region name, revision number and VLAN-to-instance mapping
( ) Bridge priority, port cost and port priority
( ) Hello time, max age and forward delay

? [l25-case] Two switches use region names Campus and CAMPUS. Are they in the same region? = no

## Instances: IST, MSTIs and the CIST

### Instance 0 and the others

- **Instance 0, the IST** (Internal Spanning Tree): always exists. Every VLAN that isn't mapped to another instance belongs to it. It is the only instance that sends BPDUs: one MST BPDU carries the IST information plus a record (**M-record**) for each other instance.
- **MSTIs** (Multiple Spanning Tree Instances): instances 1 and up (Catalyst switches support instance 0 plus up to 64 MSTIs, numbered 1 to 4094). Each has its own root bridge and topology, but exists **only inside the region**.
- **CIST** (Common and Internal Spanning Tree): the single tree that connects all regions, and any 802.1D/RSTP/PVST+ switches, together. Inside a region the IST is the region's part of the CIST.

The bridge ID uses the **instance number** as the extended system ID, so DSW1 with priority 24576 shows 24577 for MST1 and 24578 for MST2. Priorities are set per instance:

```cli
DSW1(config)# spanning-tree mst 0-1 priority 24576
DSW1(config)# spanning-tree mst 2 priority 28672
```

? [l25-ist] Which MST instance always exists and carries the BPDUs? = 0 | instance 0 | the ist | ist

? [l25-unmapped] VLAN 50 isn't mapped to any instance. Which instance does it follow? = 0 | instance 0 | the ist

? [l25-sysid] DSW2 has priority 24576 for MST instance 2. What priority does show spanning-tree mst 2 display? = 24578

## Region Boundaries

### What the outside world sees

To switches outside, a whole MST region looks like **one big switch**: only the CIST crosses the boundary. A port that connects to another region, or to a PVST+ or RSTP switch, is a **boundary port**.

That has an important consequence: **MSTIs never cross a region boundary**. On a boundary port, every VLAN follows the CIST's decision for that port. If a switch that should be in your region is accidentally in a region of its own, your instance 1 and instance 2 load-sharing design simply disappears on its links: all its VLANs follow instance 0.

The simulator shows boundary ports in show spanning-tree mst with Bound(RSTP) (another MST region) or Bound(PVST) (a PVST+ neighbour).

### Working with PVST+

MST and PVST+ interoperate, with rules:

- The CIST root should be inside the MST region (the **MST region is the root** for every VLAN as seen from the PVST+ side), or the PVST+ switch's VLAN root priorities must all be consistent, otherwise the boundary port goes into a **PVST simulation inconsistent** state and blocks.
- The simplest design is to migrate a whole switched domain at once, starting from the core/distribution, and make the distribution switches the CIST root.

? [l25-boundary] What happens to MST instance 1 at a region boundary?
( ) It is extended into the other region
(x) It stops: only the CIST crosses the boundary, so all VLANs follow instance 0 there
( ) It is converted to PVST+
( ) The boundary port is err-disabled

? [l25-revision] ASW1 has the right region name and mapping but revision 2, while the distribution switches use revision 1. What is the effect?
(x) ASW1 is in a different region, its uplinks are boundary ports, and per-instance load sharing is lost on them
( ) Nothing, the revision is only a comment
( ) ASW1 becomes the root for every instance
( ) The uplinks are err-disabled

## Planning an MST Design

### A typical campus

A simple, robust MST design for a pair of distribution switches:

- One region for the whole switched domain, with a clear name and revision 1.
- **Instance 1** for half of the user VLANs, **instance 2** for the other half. Leave instance 0 for VLAN 1 and unused VLANs.
- DSW1: root for instances 0 and 1, backup for instance 2. DSW2: root for instance 2, backup for instances 0 and 1.
- **Map every VLAN** you might use in future too (for example instance 1 vlan 10-19, 100-199), because changing the mapping later means changing it on every switch at the same time.
- Keep the FHRP active router aligned with the instance root, exactly as with PVST+.

## Summary

### What to remember

- MST (802.1s) maps many VLANs to a few instances, each with its own root and topology, using RSTP convergence.
- A **region** is defined by **name, revision and VLAN-to-instance mapping**; all three must match exactly.
- **Instance 0 (IST)** always exists, holds unmapped VLANs and sends the BPDUs; **MSTIs** exist only inside a region; the **CIST** joins regions and non-MST switches.
- The extended system ID is the **instance number**.
- At a **boundary port** only the CIST applies, so a misconfigured switch silently loses per-instance load sharing.

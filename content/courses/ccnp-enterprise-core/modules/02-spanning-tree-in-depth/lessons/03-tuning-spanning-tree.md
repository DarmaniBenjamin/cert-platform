---
key: 2.3
title: Tuning the Spanning Tree Topology
description: Decide where the root bridges go and steer which ports forward, using bridge priority, root primary and secondary, port cost and port priority, and verify the result.
lab: none
objectives: 3.1.c
---

## Design First, Then Configure

### Never leave the root to chance

With default settings every switch has priority 32768, so the root bridge is simply the switch with the **lowest MAC address**, often the oldest or cheapest switch in the building, sometimes an access switch in a cupboard. Traffic between distribution switches may then detour through it.

Decide the topology deliberately:

- Put the **root bridge** for each VLAN on a **distribution** (or collapsed core) switch, and the **backup root** on its partner.
- In a Layer 2 access design, make the root for a VLAN the **same switch** that is the **active FHRP gateway** for that VLAN, so traffic to the gateway takes the shortest path.
- Share the load: DSW1 root for half of the VLANs, DSW2 root for the other half.
- Then use **port cost** and **port priority** only where you need to steer a specific link.

? [l23-default] With every switch at the default priority, which switch becomes root? = lowest mac | the lowest mac address | lowest mac address

## Bridge Priority

### Setting it directly

```cli
DSW1(config)# spanning-tree vlan 1,10 priority 24576
DSW1(config)# spanning-tree vlan 20 priority 28672
```

Priorities must be a multiple of 4096. The lower value wins.

### root primary and root secondary

The macro commands work the value out for you:

```cli
DSW1(config)# spanning-tree vlan 1,10 root primary
DSW1(config)# spanning-tree vlan 20 root secondary
```

- **root primary** sets the priority to **24576**, or, if the current root already has a priority of 24576 or lower, to **4096 less than the current root's** priority. It is calculated once, when you enter the command; it doesn't keep adjusting later.
- **root secondary** sets **28672**, so this switch becomes root if the primary fails (assuming the others are left at 32768).

The running configuration stores the resulting number, not the macro:

```cli
DSW1# show running-config | include spanning-tree vlan
spanning-tree vlan 1,10 priority 24576
spanning-tree vlan 20 priority 28672
```

> Note: Because root primary only looks at the current root once, a switch added later with a lower priority can still take over. Protect the design with **root guard** (lesson 2.4).

? [l23-primary] The current root bridge for VLAN 10 has priority 32768. What priority does spanning-tree vlan 10 root primary set? = 24576

? [l23-secondary] Which priority does root secondary configure? = 28672

? [l23-once] What happens to a root primary priority if a switch with priority 4096 is added to the network later?
( ) root primary automatically lowers the priority again
(x) Nothing changes: the value was calculated once, so the new switch becomes root
( ) The new switch is err-disabled
( ) Both switches become root

## Port Cost

### Changing which path is cheapest

Port cost changes the **root path cost**, so it influences which port a switch chooses as its **root port** and which port wins as **designated** on a segment. It is set on the interface, either for all VLANs or per VLAN:

```cli
ASW1(config)# interface gigabitethernet0/2
ASW1(config-if)# spanning-tree cost 10
ASW1(config-if)# spanning-tree vlan 20 cost 2
```

Cost is added when a BPDU is **received**, so it affects the switch where you configure it (and the switches below it), not the switch upstream.

? [l23-cost] Which switch's root port choice does spanning-tree cost on ASW1 Gi0/2 influence directly?
(x) ASW1's
( ) The neighbour's at the other end of Gi0/2
( ) Only the root bridge's
( ) None, cost is informational

## Port Priority

### Steering between parallel links

When a switch has two links to the **same** neighbour with the same cost, the tie is broken by the **sender port ID**: the port priority and port number of the **neighbour's** port. So to change which of its links the downstream switch uses, you change the port priority on the **upstream** switch:

```cli
DSW2(config)# interface gigabitethernet1/0/24
DSW2(config-if)# spanning-tree port-priority 64
```

Port priority is 0 to 240 in steps of **16** (default 128), and lower is better. It is shown with the port number in the Prio.Nbr column: 128.23 is priority 128, port 23.

Before the change, DSW1 uses Gi1/0/23 towards DSW2 for VLAN 20, because DSW2 sends 128.23 on that link and 128.24 on the other. After setting 64 on DSW2 Gi1/0/24, DSW2 sends 64.24, which is lower, so DSW1 moves its root port:

```cli
DSW1# show spanning-tree vlan 20
...
Interface           Role Sts Cost      Prio.Nbr Type
------------------- ---- --- --------- -------- --------------------------------
Gi1/0/1             Desg FWD 4         128.1    P2p
Gi1/0/23            Altn BLK 4         128.23   P2p
Gi1/0/24            Root FWD 4         128.24   P2p
```

Notice that the Prio.Nbr column on DSW1 still shows its **own** ports at 128: the 64 is on DSW2's side of the link.

? [l23-prio-where] To make DSW1 use its second link to DSW2 as its root port, on which switch do you lower the port priority? = dsw2 | the upstream switch | upstream

? [l23-prio-step] Which of these is a valid port priority?
( ) 100
(x) 96
( ) 130
( ) 250

## Verifying the Tree

### The commands to know

- **show spanning-tree vlan** *id*: root ID, your bridge ID, and each port's role, state, cost and port ID.
- **show spanning-tree root**: one line per VLAN with the root, the root cost and the root port. Good for checking a design at a glance.
- **show spanning-tree summary**: mode and which features (PortFast default, BPDU guard default, loop guard) are on.
- **show spanning-tree interface** *x* **detail**: everything about one port, including BPDUs sent and received.

When you check a design, work from the root outwards: is the right switch root for each VLAN? Is each access switch's root port the uplink you intended? Are the expected ports Alternate?

? [l23-rootcmd] Which command shows the root bridge, root cost and root port for every VLAN, one line each? = show spanning-tree root

## Summary

### What to remember

- Always place the root deliberately: distribution switch as root, its partner as backup, aligned with the FHRP active router; split VLANs for load sharing.
- **root primary** = 24576 (or 4096 below the current root), **root secondary** = 28672, calculated once.
- **Port cost** affects the switch where it is configured (its root port). **Port priority** (steps of 16, default 128) is configured upstream and breaks ties between parallel links to the same neighbour.
- Verify with **show spanning-tree vlan**, **show spanning-tree root** and **show spanning-tree summary**.

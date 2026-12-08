---
key: 2.4
title: Protecting Spanning Tree
description: Which guard goes on which port - PortFast, BPDU guard, BPDU filter, root guard and loop guard - applied in a lab where a rogue switch has taken over as root bridge.
lab: rstp-tuning
labTasks: all
objectives: 3.1.c
labObjectives:
- Move three switches to Rapid PVST+
- Cut off a rogue root bridge with root guard
- Place the root and backup root for each VLAN
- Steer a VLAN onto a parallel link with port priority
- Protect the access port with PortFast and BPDU guard
---

## Spanning Tree Trusts Every BPDU

### The risk

Spanning tree has no authentication. Any device that sends BPDUs takes part in the election. Plug in a switch with priority 0, or run a tool on a laptop that sends BPDUs, and it can become root for every VLAN. At best traffic between the distribution switches then flows through an access-layer switch; at worst through an attacker who can see it all.

Cisco provides a set of protection features. The skill is knowing **which feature belongs on which kind of port**:

- **Edge ports** (to end devices): **PortFast** and **BPDU guard** (or BPDU filter in special cases).
- **Ports facing switches that must never become root** (distribution downlinks, links to other teams' switches): **root guard**.
- **Ports that should receive BPDUs** (root and alternate ports, the switch-to-switch links): **loop guard**, and UDLD.

## The Lab

### A rogue root

In the lab, DSW1 and DSW2 are distribution switches with two links between them, and ASW1 is an access switch with an uplink to each. Someone has connected a switch called ROGUE, with priority 0 for every VLAN, to ASW1 Fa0/24. Look at the tree from DSW1:

```cli
DSW1# show spanning-tree vlan 10
VLAN0010
  Spanning tree enabled protocol ieee
  Root ID    Priority    10
             Address     000a.4105.7c01
             Cost        23
             Port        1 (GigabitEthernet1/0/1)
...
```

The root has priority 10 (0 + VLAN 10) and DSW1 reaches it at cost 23 through its **downlink** Gi1/0/1: 4 to ASW1, plus 19 for ASW1's FastEthernet port to ROGUE. The root is now under a desk.

First move the three company switches to Rapid PVST+ (leave ROGUE as it is):

```cli
ASW1(config)# spanning-tree mode rapid-pvst
```

[task 1]

## Root Guard

### Keep the root where it belongs

**Root guard** is configured on ports where a superior BPDU should **never** arrive, meaning ports that must never become root ports. If such a port receives a BPDU that would make it the root port, the switch puts it in the **root-inconsistent** state (blocking) for that VLAN instead. When the superior BPDUs stop, the port recovers on its own.

Put it on ASW1's port towards ROGUE:

```cli
ASW1(config)# interface fastethernet0/24
ASW1(config-if)# spanning-tree guard root
%SPANTREE-2-ROOTGUARD_BLOCK: Root guard blocking port FastEthernet0/24 on VLAN0001.
%SPANTREE-2-ROOTGUARD_BLOCK: Root guard blocking port FastEthernet0/24 on VLAN0010.
%SPANTREE-2-ROOTGUARD_BLOCK: Root guard blocking port FastEthernet0/24 on VLAN0020.
```

```cli
ASW1# show spanning-tree inconsistentports
Name                 Interface                Inconsistency
-------------------- ------------------------ ------------------
VLAN0001             FastEthernet0/24         Root Inconsistent
VLAN0010             FastEthernet0/24         Root Inconsistent
VLAN0020             FastEthernet0/24         Root Inconsistent
```

[task 2]

In a real campus, root guard usually goes on the **distribution switches' downlinks** to the access layer, so no access switch or anything connected to one can ever become root. Here it is on the access port because that is where the unauthorized switch is.

? [l24-rootguard] What does root guard do when a guarded port receives a superior BPDU?
( ) Err-disables the port permanently
(x) Blocks the port in the root-inconsistent state until the superior BPDUs stop
( ) Makes the sending switch the root
( ) Removes the VLAN from the trunk

? [l24-where-root] Where is root guard typically configured in a hierarchical campus?
(x) On distribution switch ports facing the access layer
( ) On the access switches' uplinks to distribution
( ) On the root bridge's root port
( ) On every port of every switch

## Placing the Roots

### Nobody planned the root

ROGUE is cut off, but look at who won the election now:

```cli
ASW1# show spanning-tree vlan 10
VLAN0010
  Spanning tree enabled protocol rstp
  Root ID    Priority    32778
             Address     000a.4104.7c01
             This bridge is the root
...
```

With every company switch at the default priority, ASW1 has the lowest MAC address, so the **access switch** is root. Now apply the design from lesson 2.3: DSW1 root for VLANs 1 and 10 and backup for VLAN 20; DSW2 the opposite.

```cli
DSW1(config)# spanning-tree vlan 1,10 root primary
DSW1(config)# spanning-tree vlan 20 root secondary
DSW2(config)# spanning-tree vlan 20 root primary
DSW2(config)# spanning-tree vlan 1,10 root secondary
```

[task 3]

? [l24-primary-rogue] Why should you cut off the rogue switch before using root primary?
(x) root primary would try to go 4096 below the rogue's priority 0, which is impossible
( ) root primary only works in PVST+ mode
( ) root guard must be enabled before any priority is set
( ) The rogue would copy the priority

## Steering a Link with Port Priority

### Using the second link

DSW1 now reaches the VLAN 20 root (DSW2) over two links of equal cost. It picks Gi1/0/23 because DSW2 sends the lower port ID (128.23) on that link, so Gi1/0/24 sits idle as an alternate. To move VLAN 20 onto the second link, lower the port priority on **DSW2's** end:

```cli
DSW2(config)# interface gigabitethernet1/0/24
DSW2(config-if)# spanning-tree port-priority 64
```

```cli
DSW1# show spanning-tree vlan 20
...
Gi1/0/23            Altn BLK 4         128.23   P2p
Gi1/0/24            Root FWD 4         128.24   P2p
```

[task 4]

VLAN 10's root is DSW1, so DSW2 picks its root port from DSW1's port IDs, which haven't changed: VLAN 10 still uses Gi1/0/23. Each link now carries one VLAN.

## BPDU Guard, BPDU Filter and PortFast

### Edge ports

**PortFast** makes a port an edge port: it forwards immediately and never triggers topology changes. Only use it on ports to **one end device**.

**BPDU guard** err-disables a port the moment it receives any BPDU, because a BPDU on an edge port means someone connected a switch. Recover with shutdown / no shutdown, or automatically with errdisable recovery cause bpduguard.

```cli
ASW1(config)# interface fastethernet0/1
ASW1(config-if)# spanning-tree portfast
ASW1(config-if)# spanning-tree bpduguard enable
```

Or enable both for every access port at once with the global commands spanning-tree portfast default and spanning-tree portfast bpduguard default.

[task 5]

**BPDU filter** stops BPDUs being sent and received:

- Enabled **globally** (spanning-tree portfast bpdufilter default), it applies to PortFast ports: they don't send BPDUs, but if one is received the port loses PortFast and filtering and acts normally. Fairly safe.
- Enabled **on an interface** (spanning-tree bpdufilter enable), the port ignores BPDUs completely, which effectively disables spanning tree on it. A loop through that port would never be detected. Use it only where you must, such as a link to another organization that must not join your spanning tree.

? [l24-bpduguard] What does BPDU guard do when a BPDU arrives on the port? = err-disables the port | err-disable | errdisable

? [l24-filter] Why is interface-level BPDU filter dangerous?
( ) It err-disables the port
(x) The port ignores all BPDUs, so spanning tree can't detect a loop through it
( ) It makes the switch the root bridge
( ) It stops PortFast working

## Loop Guard and UDLD

### When BPDUs stop arriving

Spanning tree assumes that a port which stops receiving BPDUs has no switch behind it any more. If the BPDUs stop because of a **unidirectional link** (a fibre strand that transmits but doesn't receive, or a software fault on the neighbour), a blocked port ages out the old BPDU, becomes designated and starts forwarding, creating a loop.

- **Loop guard** (spanning-tree guard loop, or spanning-tree loopguard default) goes on **root and alternate ports**. If such a port stops receiving BPDUs, it moves to the **loop-inconsistent** state (blocking) instead of forwarding, and recovers when BPDUs return.
- **UDLD** (UniDirectional Link Detection, Cisco) checks at Layer 2 that both directions of a fibre or copper link work. In **normal** mode it logs a problem; in **aggressive** mode it err-disables the port.

Root guard and loop guard can't be enabled on the same port: one is for ports that must never become root ports, the other for ports that are (or might become) root ports.

? [l24-loopguard] On which ports is loop guard configured?
( ) Edge ports to PCs
(x) Root and alternate ports, which should keep receiving BPDUs
( ) Ports with root guard
( ) Only on the root bridge

? [l24-udld] Which feature detects a fibre link that transmits in only one direction? = udld | unidirectional link detection

## Summary

### What to remember

- **PortFast + BPDU guard** on edge ports; BPDU guard err-disables on any BPDU.
- **Root guard** on ports that must never lead to the root (distribution downlinks); a superior BPDU puts the port root-inconsistent until it stops.
- **BPDU filter** on an interface disables spanning tree on that port; globally it is a safer PortFast feature.
- **Loop guard** on root and alternate ports, and **UDLD**, protect against unidirectional links.
- Place the roots after removing any rogue: root primary can't beat priority 0.

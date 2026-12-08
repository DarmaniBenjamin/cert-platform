---
key: 2.6
title: Configuring and Verifying MST
description: Build an MST region step by step, find a switch that has fallen out of the region, set the instance roots for load sharing and verify it all with show spanning-tree mst.
lab: mst-region
labTasks: all
objectives: 3.1.c
labObjectives:
- Configure an MST region with two instances on the distribution switches
- Find why an access switch isn't part of the region and fix it
- Set the root bridge and backup root for each instance
- Confirm with show spanning-tree mst that each instance uses a different uplink
- Test connectivity and save the configuration
---

## The Configuration Steps

### Four steps on every switch

- Define the region in the **MST configuration submode**: name, revision and instance mapping.
- Turn MST on with **spanning-tree mode mst**.
- On the distribution switches, set the **instance priorities** (root and backup root).
- Verify the region and the topology.

The order of the first two steps doesn't matter much in a lab. In production, configure the region first on every switch, then change the mode switch by switch, starting at the distribution layer, so each switch joins an already-defined region.

### The MST configuration submode

```cli
DSW1(config)# spanning-tree mst configuration
DSW1(config-mst)# name CAMPUS
DSW1(config-mst)# revision 1
DSW1(config-mst)# instance 1 vlan 10,20
DSW1(config-mst)# instance 2 vlan 30,40
DSW1(config-mst)# show pending
Name      [CAMPUS]
Revision  1     Instances configured 3

Instance  Vlans mapped
--------  ---------------------------------------------------------------------
0         1-9,11-19,21-29,31-39,41-4094
1         10,20
2         30,40
-------------------------------------------------------------------------------
DSW1(config-mst)# exit
DSW1(config)# spanning-tree mode mst
```

The submode works like an editing buffer:

- **show pending** displays the configuration you are building; **show current** the one in use.
- **exit** (or end) **applies** the changes. **abort** leaves the submode and throws them away.
- instance 1 vlan 50 **adds** VLAN 50 to instance 1 (and removes it from any other instance); no instance 1 vlan 50 removes it.

Changing the region is disruptive: the switch recalculates every instance, and if you change one switch before the others it is briefly in a different region. Plan mapping changes for a maintenance window and apply them everywhere.

? [l26-apply] Which command leaves the MST configuration submode and discards your changes? = abort

? [l26-pending] Which command in the MST submode shows the configuration you are about to apply? = show pending

## The Lab

### Build the region on the distribution switches

DSW1 and DSW2 are the distribution switches; ASW1 connects to DSW1 with Gi0/1 and to DSW2 with Gi0/2. PC1 is in VLAN 10 and PC2 in VLAN 30. Configure both distribution switches exactly as above: region CAMPUS, revision 1, instance 1 for VLANs 10 and 20, instance 2 for VLANs 30 and 40, mode MST.

[task 1]

## Troubleshooting the Region

### Is ASW1 really in it?

A colleague migrated ASW1 earlier. Check its uplinks:

```cli
ASW1# show spanning-tree mst

##### MST0    vlans mapped:   1-9,11-19,21-29,31-39,41-4094
Bridge        address 000a.4105.7c01  priority      32768 (32768 sysid 0)
Root          this switch for the CIST
...
Interface        Role Sts Cost      Prio.Nbr Type
---------------- ---- --- --------- -------- --------------------------------
Gi0/1            Desg FWD 20000     128.25   P2p Bound(RSTP)
Gi0/2            Desg FWD 20000     128.26   P2p Bound(RSTP)
```

Two warning signs: only **MST0** is listed, and both uplinks are **boundary** ports (Bound(RSTP)), meaning the neighbour is an MST switch in a **different region**. Compare the region configuration with DSW1's:

```cli
ASW1# show spanning-tree mst configuration
Name      [CAMPUS]
Revision  2     Instances configured 3

Instance  Vlans mapped
--------  ---------------------------------------------------------------------
0         1-9,11-19,21-29,31-39,41-4094
1         10,20
2         30,40
-------------------------------------------------------------------------------
```

The name and mapping match, but the **revision** is 2. Fix it:

```cli
ASW1(config)# spanning-tree mst configuration
ASW1(config-mst)# revision 1
ASW1(config-mst)# exit
```

[task 2]

? [l26-bound] Uplinks on an access switch show Bound(RSTP) in show spanning-tree mst. What does that tell you?
( ) The uplinks are err-disabled
(x) The neighbours run MST but in a different region
( ) The neighbours run PVST+
( ) The ports are edge ports

## Root Bridges per Instance

### Split the load

With every switch at the default priority, the CIST and both instances choose their roots by lowest MAC address. Set them deliberately:

```cli
DSW1(config)# spanning-tree mst 0-1 priority 24576
DSW1(config)# spanning-tree mst 2 priority 28672
DSW2(config)# spanning-tree mst 2 priority 24576
DSW2(config)# spanning-tree mst 0-1 priority 28672
```

spanning-tree mst *instances* root primary and root secondary work just like the PVST+ versions.

[task 3]

> Note: Instance 0 (the CIST) matters even if no users are in it: it carries the BPDUs and decides the topology at region boundaries. Give it the same root as your main instance.

## Verifying Load Sharing

### show spanning-tree mst

```cli
ASW1# show spanning-tree mst

##### MST0    vlans mapped:   1-9,11-19,21-29,31-39,41-4094
Bridge        address 000a.4105.7c01  priority      32768 (32768 sysid 0)
Root          address 00d0.d303.7f00  priority      24576 (24576 sysid 0)
              port    Gi0/1            cost          20000
...
##### MST1    vlans mapped:   10,20
Bridge        address 000a.4105.7c01  priority      32769 (32768 sysid 1)
Root          address 00d0.d303.7f00  priority      24577 (24576 sysid 1)
              port    Gi0/1            cost          20000

Interface        Role Sts Cost      Prio.Nbr Type
---------------- ---- --- --------- -------- --------------------------------
Fa0/1            Desg FWD 200000    128.1    P2p
Gi0/1            Root FWD 20000     128.25   P2p
Gi0/2            Altn BLK 20000     128.26   P2p

##### MST2    vlans mapped:   30,40
Bridge        address 000a.4105.7c01  priority      32770 (32768 sysid 2)
Root          address 00d0.d304.7f00  priority      24578 (24576 sysid 2)
              port    Gi0/2            cost          20000

Interface        Role Sts Cost      Prio.Nbr Type
---------------- ---- --- --------- -------- --------------------------------
Fa0/2            Desg FWD 200000    128.2    P2p
Gi0/1            Altn BLK 20000     128.25   P2p
Gi0/2            Root FWD 20000     128.26   P2p
```

What to check:

- **MST1**: root is DSW1 (sysid 1, priority 24577), root port **Gi0/1**, Gi0/2 alternate.
- **MST2**: root is DSW2, root port **Gi0/2**, Gi0/1 alternate. Each uplink carries one instance.
- No **Bound** flags on the uplinks: all three switches are in one region.
- The costs are MST's **long** path costs: 20,000 for Gigabit Ethernet, 200,000 for Fast Ethernet.

show spanning-tree vlan 30 also works in MST mode: it shows the instance that VLAN 30 belongs to (MST2).

[task 4]

### Test and save

PC1 (VLAN 10) reaches its gateway on DSW1 through Gi0/1, and PC2 (VLAN 30) reaches its gateway on DSW2 through Gi0/2. Save all three switches; the running configuration now contains the region:

```cli
DSW1# show running-config | section spanning-tree mst
spanning-tree mst configuration
 name CAMPUS
 revision 1
 instance 1 vlan 10, 20
 instance 2 vlan 30, 40
spanning-tree mst 0-1 priority 24576
spanning-tree mst 2 priority 28672
```

[task 5]

? [l26-cost] What is the default MST port cost of a Gigabit Ethernet port? = 20000 | 20,000

? [l26-vlan] In MST mode, what does show spanning-tree vlan 30 display?
( ) An error, because VLANs have no trees in MST
(x) The MST instance that VLAN 30 is mapped to
( ) The CIST only
( ) The PVST+ tree for VLAN 30

## Summary

### What to remember

- Configure the region in **spanning-tree mst configuration** (name, revision, instance *n* vlan *list*); **exit** applies, **abort** discards; **show pending** checks before applying.
- Enable with **spanning-tree mode mst**; set roots with **spanning-tree mst** *list* **priority** or **root primary/secondary**.
- **show spanning-tree mst configuration** compares regions; **show spanning-tree mst** shows each instance's root, root port and port roles; **Bound** flags mean a region boundary.
- MST uses long path costs (20,000 for 1 Gb/s).

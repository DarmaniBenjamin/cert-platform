---
key: 1.4
title: Troubleshooting Trunks
description: A step-by-step method for finding trunk faults, applied to three real problems in the lab - a DTP auto/auto link, a native VLAN mismatch and a VLAN missing from the allowed list.
lab: trunk-troubleshoot
labTasks: all
objectives: 3.1.a
labObjectives:
- Diagnose a link that never trunks because both ends are dynamic auto
- Build static 802.1Q trunks with DTP disabled
- Find and fix a native VLAN mismatch from the CDP warnings
- Set the allowed VLAN list to exactly the VLANs in use
- Verify every trunk with show interfaces trunk
---

## A Method for Trunk Problems

### Work from the bottom up

When users in one VLAN lose connectivity but others are fine, a trunk is often to blame. Check in this order, and stop as soon as you find a fault:

- **Is the link up?** show interfaces status or show ip interface brief. A down or err-disabled port is a cabling, speed/duplex or security problem, not a trunking one.
- **Is the port trunking at all?** show interfaces trunk lists only ports that are trunking. If the port is missing, check show interfaces *x* switchport: compare the **administrative** and **operational** modes.
- **Do both ends agree on the native VLAN?** Look at the Native vlan column on both switches, and at CDP NATIVE_VLAN_MISMATCH messages.
- **Is the VLAN allowed?** Check Vlans allowed on trunk on **both** ends. A VLAN has to be allowed on each side.
- **Is the VLAN active and forwarding?** The VLAN must exist on the switch (show vlan brief), and spanning tree must be forwarding it (the last list in show interfaces trunk).

Always check **both ends** of the link. A trunk is an agreement between two switches, and most faults are a disagreement.

? [l14-missing] A port you expected to be a trunk doesn't appear in show interfaces trunk. What does that tell you?
(x) The port is not trunking at all
( ) The port is trunking but no VLANs are allowed
( ) The native VLAN is mismatched
( ) The port is an EtherChannel member

? [l14-both] Why must you check both ends of a trunk when troubleshooting?
( ) Because only one end stores the configuration
(x) Because a trunk only works when both switches agree on mode, native VLAN and allowed VLANs
( ) Because show interfaces trunk only works on the distribution switch
( ) Because DTP runs only on one end

## The Lab

### The scenario

DSW1 is the distribution switch and the gateway for VLAN 10 (192.168.10.1) and VLAN 20 (192.168.20.1). ASW1 connects to DSW1 Gi1/0/1, ASW2 to DSW1 Gi1/0/2. PC1 (VLAN 10) is on ASW1, and PC2 (VLAN 10) and PC3 (VLAN 20) are on ASW2. The company standard for trunks is: static trunk, DTP off, native VLAN 99, only VLANs 10, 20 and 99 allowed.

Start on DSW1 and look at the trunks:

```cli
DSW1# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi1/0/2     on           802.1q         trunking      99
...
```

Only Gi1/0/2 is listed. The link to ASW1 isn't trunking at all.

## Fault 1: The Link That Never Trunks

### Diagnose

```cli
DSW1# show interfaces gigabitethernet1/0/1 switchport
Name: Gi1/0/1
Switchport: Enabled
Administrative Mode: dynamic auto
Operational Mode: static access
...
```

Gi1/0/1 was never configured, so it is at the default, **dynamic auto**. ASW1 Gi0/1 is also dynamic auto. Neither side asks for a trunk, so the link comes up as an **access** link in VLAN 1. PC1's frames in VLAN 10 never reach DSW1, and pings to the gateway fail.

### Fix

Don't fix it by changing one side to desirable. That would work, but it leaves DTP running. Make both ends static trunks and turn DTP off:

```cli
DSW1(config)# interface gigabitethernet1/0/1
DSW1(config-if)# switchport trunk encapsulation dot1q
DSW1(config-if)# switchport mode trunk
DSW1(config-if)# switchport nonegotiate
```

```cli
ASW1(config)# interface gigabitethernet0/1
ASW1(config-if)# switchport mode trunk
ASW1(config-if)# switchport nonegotiate
```

> Note: Set switchport mode trunk **before** switchport nonegotiate. IOS refuses nonegotiate on a port that is still in a dynamic mode, because a dynamic port has to negotiate.

[task 1]

? [l14-fault1] Both ends of a link are dynamic auto. What is the cleanest fix that matches best practice?
( ) Set one end to dynamic desirable
(x) Configure both ends as static trunks with switchport nonegotiate
( ) Set both ends to access mode
( ) Disable CDP on both ends

## Fault 2: Native VLAN Mismatch

### Diagnose

The console on DSW1 and ASW2 keeps showing:

```cli
%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet1/0/2 (99), with ASW2 GigabitEthernet0/1 (1).
```

The message gives everything you need: DSW1 Gi1/0/2 uses native VLAN 99, ASW2 Gi0/1 uses native VLAN 1. Untagged frames sent by one switch would land in a different VLAN on the other.

### Fix

Set native VLAN 99 on both ends of both trunks. You can configure the DSW1 ports together with interface range:

```cli
DSW1(config)# interface range gigabitethernet1/0/1 - 2
DSW1(config-if-range)# switchport trunk native vlan 99
DSW1(config-if-range)# switchport nonegotiate
```

```cli
ASW2(config)# interface gigabitethernet0/1
ASW2(config-if)# switchport trunk native vlan 99
ASW2(config-if)# switchport nonegotiate
```

Do the same on ASW1 Gi0/1, so every trunk follows the standard.

[task 2]

? [l14-native] CDP reports a native VLAN mismatch on DSW1 Gi1/0/2 (99) with ASW2 Gi0/1 (1). Which command, on ASW2 Gi0/1, fixes it to company standard? = switchport trunk native vlan 99

## Fault 3: A VLAN That Isn't Allowed

### Diagnose

PC2 (VLAN 10) on ASW2 works, but PC3 (VLAN 20) on the same switch can't reach its gateway. On ASW2:

```cli
ASW2# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi0/1       on           802.1q         trunking      1

Port        Vlans allowed on trunk
Gi0/1       10
...
```

Only VLAN 10 is allowed. Someone probably typed switchport trunk allowed vlan 10 meaning to add it, and replaced the whole list instead.

### Fix

Set exactly the VLANs in use on all four trunk ports:

```cli
DSW1(config-if-range)# switchport trunk allowed vlan 10,20,99
ASW2(config-if)# switchport trunk allowed vlan 10,20,99
ASW1(config-if)# switchport trunk allowed vlan 10,20,99
```

[task 3]

> Note: Keep VLAN 99 in the allowed list even though no users are in it. A VLAN that isn't allowed doesn't cross the trunk at all, so anything you later put in the native VLAN, such as switch management, would be cut off.

? [l14-allowed] PC3 is in VLAN 20 on ASW2. Which line of show interfaces trunk on ASW2 shows the fault?
( ) Native vlan
( ) Mode
(x) Vlans allowed on trunk
( ) Encapsulation

## Verify

### End to end, then the tables

Now test from the hosts. PC1 should reach PC3 through DSW1 (routed between VLAN 10 and VLAN 20), and PC2 should reach PC1 across both trunks.

[task 4]

Finish by checking each trunk the way you would after any change: the mode is on, the native VLAN is 99 on both ends, and the three VLAN lists show 10, 20 and 99.

```cli
DSW1# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi1/0/1     on           802.1q         trunking      99
Gi1/0/2     on           802.1q         trunking      99

Port        Vlans allowed on trunk
Gi1/0/1     10,20,99
Gi1/0/2     10,20,99
...
```

[task 5]

## Summary

### What to remember

- Troubleshoot trunks bottom up: link up, trunking at all, native VLAN, allowed list, VLAN active and forwarding. Check **both ends**.
- A port missing from show interfaces trunk isn't trunking. **Administrative dynamic auto, operational static access** means an auto + auto link.
- **CDP NATIVE_VLAN_MISMATCH** messages name both ports and both native VLANs.
- switchport trunk allowed vlan *list* **replaces** the list; use add to extend it.
- The fix for DTP problems is static trunks with **switchport nonegotiate**, not more DTP.

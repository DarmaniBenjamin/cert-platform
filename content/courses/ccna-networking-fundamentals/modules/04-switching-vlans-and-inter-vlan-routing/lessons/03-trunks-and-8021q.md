---
key: 4.3
title: Trunks, 802.1Q and the Native VLAN
description: How 802.1Q tagging lets one link carry many VLANs, how to configure static trunks with a native VLAN and an allowed list, how DTP negotiates trunks, and how to verify them.
lab: vlans-trunks
labTasks: all
objectives: 2.1, 2.2, 2.2.a, 2.2.b, 2.2.c
labObjectives:
- Create matching VLANs on two switches
- Assign data access ports and a voice VLAN
- Configure a static 802.1Q trunk with a dedicated native VLAN
- Restrict the VLANs allowed on the trunk
- Verify the trunk and same-VLAN connectivity across both switches
---

## One Link, Many VLANs

### The problem

Sales has staff on S1 and S2, and so does Engineering. You could run one cable between the switches for each VLAN, but that doesn't scale: ten VLANs would need ten cables. Instead, one link carries **all** the VLANs, and each frame is marked with the VLAN it belongs to. That link is a **trunk**.

### 802.1Q tagging

**IEEE 802.1Q** is the standard for marking frames on a trunk. The sending switch inserts a **4-byte tag** into the Ethernet header, between the source MAC address and the Type field:

![Two switches carrying VLANs 10 and 20 across one 802.1Q trunk](media/ccna-vlans-trunk.svg)

```text
| Dest MAC | Src MAC | 802.1Q tag (4 bytes) | Type | Data | FCS |
                      |
                      +-- TPID 0x8100 (16 bits): "a tag follows"
                      +-- PCP (3 bits): priority, used for QoS (CoS)
                      +-- DEI (1 bit)
                      +-- VLAN ID (12 bits): 1-4094
```

The receiving switch reads the VLAN ID, removes the tag, and forwards the frame only to ports in that VLAN. Because the frame changed, the FCS is recalculated. End devices never see tags: they are added and removed by switches.

? [l43-tag-size] How many bytes does an 802.1Q tag add to a frame? = 4 | four | 4 bytes

? [l43-vid-bits] How many bits long is the VLAN ID field in the 802.1Q tag? = 12 | 12 bits

### ISL and choosing the encapsulation

Cisco's older trunking protocol, **ISL** (Inter-Switch Link), is obsolete, but some switches still support it alongside 802.1Q, such as the Catalyst **3560** and **3750**. Their trunk encapsulation defaults to **negotiate**, and IOS won't let you force a port to trunk until you pick one:

```cli
SW1(config)# interface gigabitethernet0/1
SW1(config-if)# switchport mode trunk
Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.
SW1(config-if)# switchport trunk encapsulation dot1q
SW1(config-if)# switchport mode trunk
```

Always choose `dot1q`. Switches that only support 802.1Q, such as the **2960** and **3650**, need no encapsulation command; a 2960 doesn't even accept it.

In `show interfaces trunk`, the **Encapsulation** column shows `802.1q` or `isl` when it was set, and `n-802.1q` or `n-isl` when it was **negotiated** (two ports both left on negotiate pick ISL). If one end is set to ISL and the other to 802.1Q, both ends can still say **trunking**, but no VLAN gets through. Practise all of this in the **Trunk encapsulation on a Catalyst 3560** lab.

? [l43-encap-auto] On a Catalyst 3560, switchport mode trunk is rejected because the encapsulation is "Auto". What must you configure first?
( ) switchport nonegotiate
(x) switchport trunk encapsulation dot1q
( ) switchport mode dynamic desirable
( ) encapsulation dot1Q 1

### The native VLAN

One VLAN on every trunk is sent **untagged**: the **native VLAN**. Frames that arrive on a trunk without a tag are put in the native VLAN. By default it is **VLAN 1**.

- The native VLAN must **match on both ends**. If one end uses VLAN 1 and the other VLAN 99, untagged frames jump from one VLAN to the other. CDP detects this and logs `%CDP-4-NATIVE_VLAN_MISMATCH`.
- For security, set the native VLAN to an **unused VLAN** that no user port is in. This defeats the **VLAN hopping (double-tagging)** attack, in which an attacker in the native VLAN sends a frame with two tags so the second switch delivers it into another VLAN.

![Tagged VLAN 10 frames and untagged native VLAN frames on an 802.1Q trunk](media/ccna-native-vlan.svg)

? [l43-native] Which VLAN's frames are sent without a tag on an 802.1Q trunk? = native | the native vlan | native vlan

? [l43-native-mismatch] What happens when two ends of a trunk use different native VLANs?
( ) The trunk stays down
(x) Untagged traffic leaks between the two VLANs, and CDP reports a mismatch
( ) Both switches change to VLAN 1
( ) All VLANs stop working

## Configuring a Trunk

### Before you trunk: the VLANs and access ports

The lab for this lesson starts fresh. Create the same VLANs as in Lesson 4.2 on both switches (10 SALES, 20 ENGINEERING, 99 NATIVE), assign the access ports, and add voice VLAN 150 on S1 Fa0/1.

[task 1]

[task 2]

[task 3]

### Static trunk configuration

On each end of the inter-switch link:

```cli
S1(config)# interface g0/1
S1(config-if)# switchport mode trunk
S1(config-if)# switchport trunk native vlan 99
S1(config-if)# switchport trunk allowed vlan 10,20,99,150
```

- `switchport mode trunk` makes the port a trunk unconditionally.
- `switchport trunk native vlan 99` moves the native VLAN off VLAN 1. Do it on **both** ends.
- `switchport trunk allowed vlan 10,20,99,150` limits which VLANs the trunk carries. By default a trunk allows **all** VLANs (1–4094).

Be careful when changing the allowed list later. `switchport trunk allowed vlan 30` **replaces** the whole list with just VLAN 30, cutting off every other VLAN. To add or remove one VLAN, use the `add` and `remove` keywords:

```cli
S1(config-if)# switchport trunk allowed vlan add 30
S1(config-if)# switchport trunk allowed vlan remove 150
```

Configure the trunk on both switches now.

[task 4]

? [l43-replace] Which keyword adds VLAN 30 to a trunk's allowed list without removing the others? = add | allowed vlan add

? [l43-default-allowed] Which VLANs does a new trunk allow by default?
( ) Only VLAN 1
( ) Only VLANs that have access ports
(x) All VLANs, 1 to 4094
( ) None until you configure the list

## Verifying Trunks

### show interfaces trunk

This is the most important trunk command. It answers four questions in four blocks:

```cli
S1# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi0/1       on           802.1q         trunking      99

Port        Vlans allowed on trunk
Gi0/1       10,20,99,150

Port        Vlans allowed and active in management domain
Gi0/1       10,20,99,150

Port        Vlans in spanning tree forwarding state and not pruned
Gi0/1       10,20,99,150
```

- **Block 1**: is the port trunking, how was it configured (`on` means `switchport mode trunk`), and what is the native VLAN?
- **Block 2**: the allowed list.
- **Block 3**: allowed VLANs that also **exist** on this switch. A VLAN missing here hasn't been created.
- **Block 4**: VLANs actually forwarding, not blocked by spanning tree (Module 5).

If a VLAN works on one switch but not across the trunk, walk through these blocks: is it allowed, does it exist on both switches, and is it forwarding?

Check the trunk, then ping across it: PC1 to PC3 (VLAN 10) and PC2 to PC4 (VLAN 20).

[task 5]

? [l43-block3] A VLAN appears in the allowed list of show interfaces trunk but not in the "allowed and active" block. What is the most likely reason?
( ) The trunk is down
(x) The VLAN has not been created on this switch
( ) Spanning tree is blocking it
( ) The native VLAN is mismatched

## Dynamic Trunking Protocol

### How trunks negotiate

Cisco switches can negotiate trunks automatically with **DTP (Dynamic Trunking Protocol)**. Each port has one of these modes:

- `switchport mode access`: never a trunk.
- `switchport mode trunk`: always a trunk, and still sends DTP messages.
- `switchport mode dynamic desirable`: **actively asks** the other end to trunk.
- `switchport mode dynamic auto`: becomes a trunk **only if the other end asks**. This is the default on most current Catalyst switches.

Which combinations form a trunk:

- **trunk** with trunk, desirable or auto: trunk.
- **desirable** with desirable or auto: trunk.
- **auto** with auto: **access**. Neither side asks, which is why two new switches don't trunk on their own.
- **access** with anything: access. (Access on one end and trunk on the other is a misconfiguration.)

`switchport nonegotiate` stops a port sending DTP messages. Because an attacker can use DTP to negotiate a trunk from a user port (a **switch spoofing** attack), best practice is: user ports `switchport mode access`; inter-switch links `switchport mode trunk` with `switchport nonegotiate`; never rely on DTP.

? [l43-auto-auto] Two connected ports are both in dynamic auto mode. What does the link become? = access | an access link | access port

? [l43-desirable] Which DTP mode actively tries to form a trunk?
( ) dynamic auto
(x) dynamic desirable
( ) access
( ) nonegotiate

## Lesson Summary

### What to remember

- A **trunk** carries many VLANs over one link; **802.1Q** inserts a **4-byte tag** with a **12-bit VLAN ID**.
- The **native VLAN** is untagged, defaults to **VLAN 1**, and must **match** on both ends. Use an unused VLAN to stop VLAN hopping.
- `switchport mode trunk`, `switchport trunk native vlan`, `switchport trunk allowed vlan` (use **add/remove** to change one VLAN).
- `show interfaces trunk`: mode and native VLAN, allowed, allowed and existing, and forwarding VLANs.
- **DTP**: desirable asks, auto waits; **auto + auto = access**. Turn DTP off with static modes and `nonegotiate`.

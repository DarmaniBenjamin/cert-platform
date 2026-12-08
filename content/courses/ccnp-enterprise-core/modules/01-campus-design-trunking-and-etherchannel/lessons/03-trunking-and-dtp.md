---
key: 1.3
title: 802.1Q Trunking and DTP in Depth
description: How 802.1Q tags frames, what the native VLAN really does, how the allowed list and VTP pruning control which VLANs cross a trunk, and exactly which DTP mode combinations form a trunk.
lab: none
objectives: 3.1.a
---

## 802.1Q Revisited

### The tag

A trunk carries frames for many VLANs over one link. **IEEE 802.1Q** inserts a 4-byte tag between the source MAC address and the EtherType field of each frame:

- **TPID** (16 bits): 0x8100, which tells the receiver a tag follows.
- **PCP** (3 bits): the priority code point, the Layer 2 QoS marking also called **CoS** (0 to 7).
- **DEI** (1 bit): drop eligible indicator.
- **VID** (12 bits): the VLAN ID. 12 bits allow 4096 values; 0 and 4095 are reserved, so VLANs 1 to 4094 are usable.

Adding 4 bytes changes the frame, so the switch recalculates the frame check sequence. A tagged frame can be up to 1522 bytes.

> Note: Cisco's older proprietary trunking protocol, ISL, encapsulated the whole frame instead of tagging it. Modern switches only support 802.1Q, but on some Catalyst models (such as the 3650 in the labs) you still type switchport trunk encapsulation dot1q before the port will accept switchport mode trunk.

? [l13-vid] How many bits of the 802.1Q tag carry the VLAN ID? = 12 | twelve

? [l13-pcp] Which field of the 802.1Q tag carries the Layer 2 QoS priority (CoS)?
( ) TPID
(x) PCP
( ) DEI
( ) VID

### The native VLAN

Frames in the **native VLAN** cross the trunk **untagged**. Both ends must agree on which VLAN is native: an untagged frame is simply put into whatever VLAN the receiving port considers native. If one side uses VLAN 1 and the other VLAN 99, frames leak between the two VLANs, and spanning tree may block the port for those VLANs.

Cisco switches detect the problem in two ways:

- **CDP** compares the native VLAN on both ends and logs it every minute:

```cli
%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet1/0/2 (99), with ASW2 GigabitEthernet0/1 (1).
```

- **PVST+** sends a BPDU for each VLAN tagged with that VLAN's ID. A switch that receives a BPDU for one VLAN in another puts the port in a **type-inconsistent** or **PVID-inconsistent** state for those VLANs.

Best practice: use an **unused VLAN** as the native VLAN on every trunk (for example VLAN 99, carrying no users), and optionally tag it too with vlan dot1q tag native. This also defeats **VLAN hopping** by double tagging, which only works when an attacker's access VLAN is the trunk's native VLAN.

? [l13-native] How do frames in the native VLAN cross an 802.1Q trunk? = untagged

? [l13-mismatch] Which protocol logs a native VLAN mismatch between two Cisco switches? = cdp | cisco discovery protocol

## Controlling Which VLANs Cross a Trunk

### The allowed VLAN list

By default a trunk carries **all** VLANs (1 to 4094). Limit it with the allowed list:

```cli
DSW1(config-if)# switchport trunk allowed vlan 10,20,99
DSW1(config-if)# switchport trunk allowed vlan add 30
DSW1(config-if)# switchport trunk allowed vlan remove 20
DSW1(config-if)# switchport trunk allowed vlan except 1
```

> Note: switchport trunk allowed vlan 30 on its own **replaces** the whole list. To add one VLAN to an existing list always use add. Forgetting it is one of the most common ways to cut off a building.

A VLAN only actually crosses a trunk when it is **allowed**, **exists and is active** on the switch, and the port is **forwarding** for it in spanning tree. show interfaces trunk shows each of those three steps.

### VTP pruning

**VTP** (VLAN Trunking Protocol) can propagate VLAN definitions from a server switch to client switches in the same VTP domain. With **VTP pruning**, a switch tells its neighbours which VLANs it has active ports in, and the neighbour stops flooding broadcasts and unknown unicasts for the other VLANs down that trunk. It saves bandwidth, but most enterprises run VTP in **transparent** mode (or VTP version 3 with a primary server) and prune trunks manually with the allowed list, because an accidental VTP update with a higher revision number can delete VLANs across the whole domain.

? [l13-add] Which keyword adds VLAN 30 to a trunk's existing allowed list without removing the others? = add

? [l13-forward] Which three conditions must be true for a VLAN to be forwarded over a trunk?
( ) The VLAN is allowed, VTP is in server mode and the port is an access port
(x) The VLAN is allowed, exists and is active on the switch, and spanning tree is forwarding on the port for that VLAN
( ) The VLAN is native, is tagged and has an SVI
( ) The VLAN is in the VTP domain and pruning is enabled

## Dynamic Trunking Protocol

### The modes

**DTP** is a Cisco protocol that lets two switch ports negotiate whether the link becomes a trunk. Each port has an administrative mode:

- **access**: never becomes a trunk, whatever the other end asks for.
- **trunk**: always a trunk, and sends DTP frames to invite the other side to trunk.
- **dynamic desirable**: actively asks to trunk. Becomes a trunk if the other side is trunk, desirable or auto.
- **dynamic auto**: passive. Becomes a trunk only if the other side asks (trunk or desirable). This is the default on many Catalyst switches.
- **nonegotiate**: combined with trunk (or access), stops the port sending DTP frames at all.

### The combination table

Think of desirable as "asks" and auto as "answers":

- **auto + auto**: neither asks, so the link stays **access**. This is the classic fault: two switches cabled together, both at the default, and no trunk forms.
- **auto + desirable**, **desirable + desirable**: trunk.
- **trunk + auto**, **trunk + desirable**, **trunk + trunk**: trunk.
- **access + anything**: access. **access + trunk** is a misconfiguration: one end tags and the other doesn't, so traffic is broken.
- **trunk with nonegotiate + auto/desirable**: no DTP frames arrive, so the dynamic side stays **access** while the other end is trunking. Also broken.

### Why turn DTP off

DTP is convenient but risky. An attacker who connects to a port left at dynamic desirable or dynamic auto can send DTP frames, form a trunk and reach every VLAN (**switch spoofing**). Best practice:

- **Access ports**: switchport mode access (DTP can't form a trunk).
- **Trunk ports**: switchport mode trunk plus switchport nonegotiate, so the trunk is static and no DTP frames are sent.
- Disable unused ports and put them in an unused VLAN.

```cli
ASW1(config)# interface gigabitethernet0/1
ASW1(config-if)# switchport mode trunk
ASW1(config-if)# switchport nonegotiate
```

? [l13-autoauto] Two switch ports connected to each other are both dynamic auto. What does the link become? = access | an access link | access port

? [l13-desirable] Which combination forms a trunk?
(x) dynamic desirable and dynamic auto
( ) dynamic auto and dynamic auto
( ) access and trunk
( ) trunk with nonegotiate and dynamic auto

? [l13-nonegotiate] Which interface command stops a port from sending DTP frames? = switchport nonegotiate

? [l13-spoof] Which attack uses DTP to turn an access port into a trunk? = switch spoofing | vlan hopping

## Verifying Trunks

### show interfaces trunk

```cli
DSW1# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi1/0/2     on           802.1q         trunking      99

Port        Vlans allowed on trunk
Gi1/0/2     1-4094

Port        Vlans allowed and active in management domain
Gi1/0/2     1,10,20,99

Port        Vlans in spanning tree forwarding state and not pruned
Gi1/0/2     1,10,20,99
```

- **Mode**: on (static trunk), desirable or auto (negotiated). A port that is not trunking doesn't appear at all, which is itself a clue.
- **Native vlan** must match the other end.
- The three VLAN lists show the three conditions from earlier: allowed, allowed and active, and forwarding.

### show interfaces switchport

This command shows both the **administrative** mode (what you configured) and the **operational** mode (what DTP negotiated):

```cli
DSW1# show interfaces gigabitethernet1/0/1 switchport
Name: Gi1/0/1
Switchport: Enabled
Administrative Mode: dynamic auto
Operational Mode: static access
Administrative Trunking Encapsulation: dot1q
Negotiation of Trunking: On
Access Mode VLAN: 1 (default)
Trunking Native Mode VLAN: 1 (default)
...
```

Administrative mode dynamic auto with operational mode static access is exactly the auto + auto fault: the port could trunk, but nobody asked.

? [l13-opmode] In show interfaces switchport, which line shows what DTP actually negotiated? = operational mode

## Summary

### What to remember

- 802.1Q adds a 4-byte tag (TPID 0x8100, PCP/CoS, DEI, 12-bit VLAN ID). The **native VLAN** is untagged and must match on both ends; use an unused VLAN.
- The **allowed list** controls which VLANs may cross; use add and remove to change it. A VLAN must be allowed, active and STP-forwarding to cross.
- **DTP** modes: desirable asks, auto answers; **auto + auto never trunks**. Use static trunks with **nonegotiate** and static access ports to prevent switch spoofing.
- Verify with **show interfaces trunk** (mode, native VLAN, VLAN lists) and **show interfaces switchport** (administrative versus operational mode).

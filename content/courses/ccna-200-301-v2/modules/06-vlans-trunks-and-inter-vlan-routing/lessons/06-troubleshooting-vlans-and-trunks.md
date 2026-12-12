---
key: 6.6
title: Troubleshooting VLANs and Trunks
description: A layer-by-layer method for VLAN problems, then find and fix a port in the wrong VLAN, a VLAN missing from a trunk's allowed list and a native VLAN mismatch, plus the faults that break inter-VLAN routing.
lab: ts-vlans-trunks
labTasks: all
objectives: 2.1, 2.1.b, 2.1.d, 2.4
labObjectives:
- Read the VLAN and trunk tables before changing anything
- Put an access port back in its VLAN
- Allow a missing VLAN across the trunk
- Fix a native VLAN mismatch
- Verify both departments can reach their colleagues on the other switch
---

## Where VLAN Problems Hide

### Same VLAN, different switches

When two hosts in the **same VLAN** can't reach each other, the fault is almost always at Layer 2, somewhere between the two access ports. A frame from PC-A to PC-B has to:

- Enter an access port that is in the **right VLAN**.
- Find that VLAN **created** on every switch along the way (a port in a VLAN that doesn't exist is inactive).
- Cross every trunk, which means the trunk must be **up**, **trunking** at both ends, and **allowing** the VLAN.
- Leave an access port in the **same** VLAN at the far end.

Work along that path with three commands, and you'll find nearly every fault before you touch the configuration:

```cli
SW1# show vlan brief
SW1# show interfaces trunk
SW1# show interfaces fa0/1 switchport
```

`show vlan brief` lists each VLAN and its access ports. `show interfaces trunk` shows which ports are trunking, their native VLAN, and the VLANs **allowed**, **active** and **forwarding** on each. `show interfaces switchport` shows one port's mode, access VLAN, voice VLAN and native VLAN, which is handy when a port seems to be missing from `show vlan brief`.

? [l66-first-cmd] Two PCs in VLAN 10 on different switches can't ping each other. Which command shows whether VLAN 10 is allowed across the link between the switches? = show interfaces trunk | sh int trunk | show interface trunk

### Different VLANs

When hosts in **different** VLANs can't reach each other but each can reach its own VLAN, the problem is in **inter-VLAN routing**, not in the VLANs themselves. Check the router or Layer 3 switch:

- **Router-on-a-stick**: each subinterface needs the right `encapsulation dot1Q` VLAN number and an address in that VLAN's subnet; the physical interface must be `no shutdown`; the switch port facing the router must be a **trunk** allowing those VLANs.
- **Layer 3 switch**: `ip routing` must be on; each SVI (`interface vlan 10`) needs an address and `no shutdown`, and it only comes **up** when the VLAN exists and at least one port in that VLAN is up and forwarding.
- **Hosts**: each PC's default gateway must be the router's address **in its own VLAN**.

```cli
DSW1# show ip interface brief
DSW1# show ip route connected
R1# show interfaces g0/0.10
```

? [l66-svi-down] An SVI for VLAN 30 shows down/down. VLAN 30 exists. What is the most likely reason?
( ) ip routing is not enabled
(x) No port in VLAN 30 is up and forwarding
( ) The SVI has no IP address
( ) The trunk's native VLAN is 30

## The Classic Faults

### Access port in the wrong VLAN

A port moved to the wrong VLAN, or never moved out of VLAN 1, puts its host in a different broadcast domain from its colleagues. `show vlan brief` gives it away: the port is listed under the wrong VLAN. Fix it with `switchport access vlan`. If the VLAN number doesn't exist yet, IOS creates it, so check the name afterwards.

### VLAN missing from the allowed list

`switchport trunk allowed vlan 10,99` **replaces** the whole list. An engineer who meant to add VLAN 20 often types `switchport trunk allowed vlan 20` and removes everything else. Use `add` and `remove` to change the list:

```cli
SW1(config-if)# switchport trunk allowed vlan add 20
SW1(config-if)# switchport trunk allowed vlan remove 30
```

In `show interfaces trunk`, a VLAN missing from the **allowed** block can't cross the trunk at all.

### Native VLAN mismatch

Each end of an 802.1Q trunk sends its native VLAN **untagged**. If one end uses native VLAN 99 and the other uses 1, untagged frames from one VLAN arrive in a different VLAN at the other end. Traffic leaks between VLANs, or simply disappears, and CDP reports it on both switches:

```cli
%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet0/1 (99), with SW2 GigabitEthernet0/1 (1).
```

Set the same native VLAN at both ends. Spanning tree may also put the port into a **type-inconsistent** state until the mismatch is fixed.

### The trunk that never formed

Two ports both left as `switchport mode dynamic auto` never become a trunk: each waits for the other to ask. Both stay **access** ports in VLAN 1, so only VLAN 1 crosses. Set at least one end to `switchport mode trunk`, or better, configure both ends statically and turn off DTP with `switchport nonegotiate`.

? [l66-auto-auto] Two switch ports are both set to switchport mode dynamic auto. What happens?
( ) They form a trunk
(x) They stay access ports
( ) They err-disable
( ) They form an EtherChannel

? [l66-allowed] Which command adds VLAN 40 to a trunk without removing the VLANs already allowed? = switchport trunk allowed vlan add 40

Watch what a native VLAN mismatch does to a single frame:

```walkthrough A native VLAN mismatch leaks a frame into the wrong VLAN
devices: PC-A | SW1 | SW2 | PC-B
---
at: PC-A > SW1
title: PC-A sends a frame in VLAN 99
Ethernet: PC-A MAC > broadcast
Port: SW1 Fa0/5, access VLAN 99
text: Hosts never tag their own frames. SW1 knows the frame is in VLAN 99 because of the port it arrived on.
---
at: SW1 > SW2
title: SW1 sends it untagged, because 99 is its native VLAN
Ethernet: PC-A MAC > broadcast
802.1Q tag: (none: native VLAN 99 on SW1)
text: On a trunk, frames in the native VLAN go without a tag. That works only if both ends agree on the native VLAN.
---
at: SW2
title: SW2 puts the untagged frame in its own native VLAN, 1
Ethernet: PC-A MAC > broadcast
802.1Q tag: (none: native VLAN 1 on SW2)
text: SW2 has no way to know the frame came from VLAN 99. It treats every untagged frame as its native VLAN, VLAN 1.
---
at: SW2 > PC-B
title: The frame comes out in the wrong VLAN
Ethernet: PC-A MAC > broadcast
Port: SW2 Fa0/8, access VLAN 1
text: PC-B, in VLAN 1, receives traffic that belongs to VLAN 99. That's a security problem as well as a connectivity one, and CDP logs %CDP-4-NATIVE_VLAN_MISMATCH on both switches.
```

## Fix the Contractor's Changes

### Gather first

In this lesson's lab, SALES-2 can't reach SALES-1, HR-1 can't reach HR-2, and SW1 keeps logging CDP messages. Before changing anything, read the VLAN table on SW2 and the trunk on SW1. Note which VLAN Fa0/1 is in, which VLANs the trunk allows, and the native VLAN at each end.

[task 1]

### One fault at a time

Fix the faults one by one, and test after each fix so you know which change made the difference. Start with SALES-2's access port on SW2.

[task 2]

HR is in VLAN 20, but the trunk on SW1 doesn't allow it. Add it back, keeping VLANs 10 and 99.

[task 3]

Finally, the company standard is native VLAN 99 on every trunk. SW2's end was left at the default.

[task 4]

### Verify

Ping SALES-1 from SALES-2 and HR-2 from HR-1. Both should succeed, and the CDP mismatch messages should stop.

[task 5]

## Lesson Summary

### What to remember

- Same VLAN, can't talk: follow the frame. **Access VLAN** at each end, VLAN **exists** on every switch, trunk **up**, **trunking** and **allowing** the VLAN.
- Different VLANs, can't talk: check the **router or SVI**: encapsulation, addresses, `no shutdown`, `ip routing`, and each host's **default gateway**.
- `show vlan brief`, `show interfaces trunk` and `show interfaces switchport` find most Layer 2 faults.
- `switchport trunk allowed vlan` **replaces** the list; use `add` and `remove`.
- A **native VLAN mismatch** leaks untagged frames into the wrong VLAN and logs **%CDP-4-NATIVE_VLAN_MISMATCH**.
- An SVI is up only when its VLAN exists and has at least one **up, forwarding** port.

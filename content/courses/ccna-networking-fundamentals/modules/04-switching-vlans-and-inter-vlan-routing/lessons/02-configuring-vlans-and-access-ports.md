---
key: 4.2
title: Configuring VLANs and Access Ports
description: Create and name VLANs, assign access ports, add a voice VLAN for an IP phone, and verify the result with show vlan brief and show interfaces switchport.
lab: vlans-trunks
labTasks: 1, 2, 3
objectives: 2.1, 2.1.a, 2.1.b
labObjectives:
- Create and name VLANs on two switches
- Assign static access ports to data VLANs
- Configure a voice VLAN for an IP phone and verify it
---

## Creating VLANs

### vlan and name

A VLAN is created in global configuration mode with `vlan <id>`, which drops you into VLAN configuration mode, where you can give it a name:

```cli
S1(config)# vlan 10
S1(config-vlan)# name SALES
S1(config-vlan)# vlan 20
S1(config-vlan)# name ENGINEERING
S1(config-vlan)# vlan 99
S1(config-vlan)# name NATIVE
S1(config-vlan)# end
```

If you don't name a VLAN, IOS calls it `VLAN0010`, `VLAN0020` and so on. Names are only labels: they must be identical on all switches only so people can read them, not for the VLAN to work. `no vlan 20` deletes a VLAN.

> Note: Deleting a VLAN doesn't move its ports. Any port that was in VLAN 20 stays assigned to VLAN 20, which no longer exists, so those ports stop forwarding until you put them in a VLAN that does exist.

This lesson's lab has two switches, S1 and S2, each with a Sales PC on Fa0/1 and an Engineering PC on Fa0/2. VLANs are local to each switch, so create all three VLANs on **both** switches.

[task 1]

? [l42-name-mode] In which configuration mode do you type the name command for a VLAN? = vlan configuration | config-vlan | vlan configuration mode

## Assigning Access Ports

### switchport mode access and switchport access vlan

An **access port** belongs to exactly one data VLAN and sends and receives **untagged** frames. End devices such as PCs, printers and servers connect to access ports. Two commands configure one:

```cli
S1(config)# interface fa0/1
S1(config-if)# switchport mode access
S1(config-if)# switchport access vlan 10
S1(config-if)# interface fa0/2
S1(config-if)# switchport mode access
S1(config-if)# switchport access vlan 20
```

- `switchport mode access` makes the port a **static** access port, so it never tries to become a trunk. Always set it on user ports.
- `switchport access vlan 10` chooses the VLAN. If VLAN 10 doesn't exist yet, the switch creates it and prints `% Access VLAN does not exist. Creating vlan 10`.

To apply the same settings to many ports at once, use `interface range`:

```cli
S1(config)# interface range fa0/1 - 12
S1(config-if-range)# switchport mode access
S1(config-if-range)# switchport access vlan 10
```

Configure the access ports on both switches now.

[task 2]

? [l42-static-access] Which command stops a user port from ever becoming a trunk? = switchport mode access

? [l42-access-vlan-missing] You assign a port to VLAN 30, which doesn't exist yet. What does the switch do?
( ) Rejects the command
( ) Assigns the port to VLAN 1 instead
(x) Creates VLAN 30 and assigns the port to it
( ) Shuts the port down

## The Voice VLAN

### switchport voice vlan

PC1's desk also has an IP phone. The phone connects to S1 Fa0/1 and PC1 connects to the phone. Keep the data VLAN as it is and add the voice VLAN:

```cli
S1(config)# interface fa0/1
S1(config-if)# switchport voice vlan 150
```

The switch now advertises VLAN 150 to the phone (with CDP), the phone tags its own frames with VLAN 150, and the PC's untagged frames stay in VLAN 10. If VLAN 150 doesn't exist, the switch creates it and says so: `% Voice VLAN does not exist. Creating vlan 150`.

`show interfaces switchport` shows both VLANs on the port:

```cli
S1# show interfaces fa0/1 switchport
Name: Fa0/1
Switchport: Enabled
Administrative Mode: static access
Operational Mode: static access
Administrative Trunking Encapsulation: dot1q
Negotiation of Trunking: Off
Access Mode VLAN: 10 (SALES)
Trunking Native Mode VLAN: 1 (default)
Administrative Native VLAN tagging: enabled
Voice VLAN: 150 (VLAN0150)
```

Notice **Operational Mode: static access**. The port is still an access port, not a trunk.

[task 3]

? [l42-voice-cmd] Which interface command sets the voice VLAN for an IP phone? = switchport voice vlan

? [l42-voice-mode] A port is configured with switchport access vlan 10 and switchport voice vlan 150. What is its operational mode? = static access | access

## Verifying VLANs

### show vlan brief

`show vlan brief` lists every VLAN, its name, its status and its access ports:

```cli
S1# show vlan brief

VLAN Name                             Status    Ports
---- -------------------------------- --------- -------------------------------
1    default                          active    Fa0/3, Fa0/4, Fa0/5, Fa0/6,
                                                Fa0/7, Fa0/8, Fa0/9, Fa0/10,
                                                Fa0/11, Fa0/12, Fa0/13, Fa0/14,
                                                Fa0/15, Fa0/16, Fa0/17, Fa0/18,
                                                Fa0/19, Fa0/20, Fa0/21, Fa0/22,
                                                Fa0/23, Fa0/24, Gi0/1, Gi0/2
10   SALES                            active    Fa0/1
20   ENGINEERING                      active    Fa0/2
99   NATIVE                           active    
150  VLAN0150                         active    Fa0/1
1002 fddi-default                     act/unsup 
```

Two things to notice:

- Fa0/1 appears in **both** VLAN 10 and VLAN 150, because it has a data and a voice VLAN.
- **Trunk ports are not listed** in `show vlan brief`. Gi0/1 appears under VLAN 1 here only because it hasn't become a trunk yet. You'll check trunks with `show interfaces trunk` in the next lesson.

Other useful commands:

- `show vlan id 10`: one VLAN in detail.
- `show interfaces status`: the VLAN column shows each port's access VLAN, or `trunk`.
- `show running-config interface fa0/1`: the port's configuration lines.

? [l42-trunk-missing] Which kind of port is NOT listed in the Ports column of show vlan brief?
( ) Access ports
( ) Ports with a voice VLAN
(x) Trunk ports
( ) Shut-down ports

### Can the PCs talk yet?

Try pinging PC3 (192.168.10.13, Sales on S2) from PC1. It fails: the link between the switches, G0/1, is still an access port in VLAN 1, so frames in VLAN 10 can't cross it. Carrying several VLANs over one link needs a **trunk**, which is the next lesson.

## Lesson Summary

### What to remember

- `vlan 10` and `name SALES` create and name a VLAN; VLANs must exist on **every switch** that uses them.
- `switchport mode access` plus `switchport access vlan 10` make a static access port; `interface range` configures many at once.
- `switchport voice vlan 150` adds a tagged voice VLAN for an IP phone; the port stays an access port.
- `show vlan brief` lists VLANs and their **access** ports (not trunks); `show interfaces switchport` shows a port's modes and VLANs.
- Deleting a VLAN leaves its ports orphaned until you reassign them.

---
key: 4.1
title: VLAN Concepts
description: What a VLAN is, why networks are split into VLANs, the default VLAN, data and voice VLANs, and the VLAN ranges a Catalyst switch supports.
lab: none
labTasks: all
objectives: 2.1, 2.1.a, 2.1.b
---

## Why Split a LAN?

### One switch, one broadcast domain

In Module 2 you saw that a switch floods broadcasts out of **every** port. Out of the box, every port on a Cisco switch is in the same VLAN, so the whole switch, and every switch connected to it, forms **one broadcast domain**. Every ARP request, every DHCP discovery and every broadcast from a misbehaving PC reaches every device.

That causes three problems as a network grows:

- **Performance**: hundreds of devices each sending broadcasts waste bandwidth and CPU on every host.
- **Security**: everyone is on the same Layer 2 segment. A guest laptop sits next to the finance server, and nothing but the hosts' own settings keeps them apart.
- **Management**: the network's structure is tied to where the cables are, not to who the users are.

### Virtual LANs

A **VLAN (Virtual LAN)** is a group of switch ports that form their own broadcast domain, as if they were on a separate switch. Ports in VLAN 10 never see frames from VLAN 20, even on the same switch.

- Each VLAN is a separate **broadcast domain**, and normally a separate **IP subnet** (VLAN 10 = 192.168.10.0/24, VLAN 20 = 192.168.20.0/24).
- Devices in **different VLANs can't talk to each other** without a **router** or a **Layer 3 switch**. This is called **inter-VLAN routing**, covered in Lessons 4.4 and 4.5.
- VLANs follow **people and roles**, not floors. Sales can be in VLAN 10 on every floor of the building.

> Note: Because traffic between VLANs must pass through a router or Layer 3 switch, that device becomes a natural place to apply security policy, such as the access control lists in Module 10.

![A switch without VLANs floods a broadcast to every PC; with VLANs 10 and 20 it stays inside one VLAN](media/ccna-vlan-concept.svg)

? [l41-broadcast] How many broadcast domains does a switch have if its ports are in VLANs 1, 10 and 20? = 3 | three

? [l41-inter-vlan] What device is needed for a PC in VLAN 10 to communicate with a PC in VLAN 20?
( ) A hub
( ) A Layer 2 switch
(x) A router or Layer 3 switch
( ) An access point

Now VLANs join the count: each VLAN in use is its own broadcast domain, a trunk carries all of them, and a router-on-a-stick subinterface sits inside its VLAN's domain rather than adding a new one. Collision domains don't change: still one per switch port.

[drill domains 5]

## Types of VLANs

### The default VLAN

**VLAN 1** is the **default VLAN**. Every port on a new switch is in VLAN 1, and it can't be deleted or renamed. By default VLAN 1 also carries control traffic such as CDP, VTP and STP, and it is the **native VLAN** on trunks.

Best practice is to **move everything out of VLAN 1**: put users in their own VLANs, use a separate management VLAN, and put unused ports into an unused VLAN and shut them down. An attacker who plugs into a forgotten port in VLAN 1 lands on the same segment as the switches' own management.

### Data, voice, management and native VLANs

- **Data VLAN**: carries user traffic. Most VLANs are data VLANs.
- **Voice VLAN**: a separate VLAN for **IP phones**, so voice traffic can be given priority (QoS) and kept apart from PC traffic.
- **Management VLAN**: the VLAN where the switch's own management address (an SVI such as `interface vlan 99`) lives.
- **Native VLAN**: the VLAN whose frames are sent **untagged** on an 802.1Q trunk (Lesson 4.3).
- **Black hole (parking) VLAN**: an unused VLAN for unused ports, as a security measure.

### Data and voice on one port

Many desks have a single network jack. The PC plugs into the back of the **IP phone**, and the phone plugs into the switch. One switch port then carries two VLANs:

- The PC's traffic is **untagged**, in the port's **access (data) VLAN**.
- The phone's traffic is **tagged** with the **voice VLAN**. The switch tells the phone which VLAN to use with CDP or LLDP.

The port is still an **access port**, not a trunk, even though it carries two VLANs. You will configure this in the next lesson with `switchport voice vlan`.

![An IP phone tagging voice traffic in VLAN 150 while the PC behind it sends untagged data in VLAN 10](media/ccna-voice-vlan.svg)

? [l41-default] Which VLAN is the default VLAN on a Cisco switch? = 1 | vlan 1

? [l41-phone] A PC is plugged into an IP phone, which is plugged into a switch port. How does the switch separate the two kinds of traffic?
( ) The port becomes an 802.1Q trunk
(x) PC traffic is untagged in the data VLAN, and phone traffic is tagged with the voice VLAN
( ) The phone uses a different MAC address table
( ) The PC and phone must be on separate switch ports

## VLAN Numbers

### Normal and extended ranges

VLAN IDs are 12 bits long, so they run from 0 to 4095. 0 and 4095 are reserved, leaving **1–4094**:

- **Normal range, 1–1005**: the range the CCNA focuses on. VLANs 1002–1005 are reserved for old Token Ring and FDDI networks and can't be deleted. Normal-range VLANs are stored in the **vlan.dat** file in flash, not in the running configuration.
- **Extended range, 1006–4094**: used by large service providers and data centres; stored in the running configuration.

> Note: Because VLANs are stored in vlan.dat, erasing the startup configuration alone does **not** remove them. To reset a switch completely, you also delete flash:vlan.dat.

? [l41-normal-range] What is the highest VLAN ID in the normal range? = 1005

? [l41-vlan-dat] In which file does a Catalyst switch store normal-range VLANs? = vlan.dat | flash:vlan.dat

### VLAN Trunking Protocol

You may still meet **VTP (VLAN Trunking Protocol)**, a Cisco protocol that copies the VLAN list from one switch to others. A wrong VTP update can delete every VLAN in a network at once, so many organizations set switches to **VTP transparent** mode, or turn VTP off, and create VLANs on each switch by hand. VTP is no longer on the CCNA exam topics.

## Lesson Summary

### What to remember

- A **VLAN** is a separate **broadcast domain**, normally its own **IP subnet**.
- Traffic between VLANs needs a **router or Layer 3 switch**.
- **VLAN 1** is the default VLAN: every port starts there and it can't be deleted. Move users and management out of it.
- Types: **data, voice, management, native** and **parking** VLANs.
- A port with a PC behind an IP phone carries an untagged **data VLAN** and a tagged **voice VLAN**, and is still an access port.
- **Normal range 1–1005** (stored in **vlan.dat**), **extended range 1006–4094**.

---
key: 7.1
title: EtherChannel with LACP
description: Bundle parallel links into one logical port-channel so spanning tree stops blocking them, using LACP, PAgP or static mode, and verify and troubleshoot the bundle.
lab: etherchannel-lacp
labTasks: all
objectives: 2.1.c, 2.2
labObjectives:
- Create a VLAN and access ports on two switches
- Bundle two links into Port-channel 1 with LACP active and passive modes
- Configure the port-channel as an 802.1Q trunk
- Confirm spanning tree sees one logical link
- Verify end-to-end connectivity across the bundle
---

## Why Bundle Links?

### Spanning tree wastes parallel links

Connecting two switches with two cables should double the bandwidth and survive one cable failing. But two parallel links make a **loop**, and **spanning tree** (Module 8) blocks one of them. You get redundancy, but only one link's bandwidth.

![Two parallel links with and without EtherChannel](media/ccna-etherchannel.svg)

**EtherChannel** (also called **link aggregation**, port-channel or LAG) bundles up to **8** active physical links into **one logical interface**, a **port-channel**:

- Spanning tree sees **one** port, so nothing is blocked and all links forward.
- Traffic is **load-balanced** across the member links.
- If one member fails, traffic moves to the others **without** spanning tree reconverging.

> Note: Load balancing is **per flow**, not per frame. The switch hashes fields such as source and destination MAC or IP addresses to choose a link, so one conversation always uses the same link and frames stay in order. A single flow never goes faster than one member link.

? [l71-max] How many active links can one EtherChannel bundle hold? = 8 | eight

? [l71-why] Why does EtherChannel increase usable bandwidth between two switches?
( ) It compresses frames
(x) Spanning tree sees one logical link, so no member link is blocked
( ) It sends every frame over all links at once
( ) It disables spanning tree on the switch

## Negotiation Protocols

### LACP, PAgP and on

A bundle can be formed in three ways:

- **LACP (Link Aggregation Control Protocol, IEEE 802.3ad, now 802.1AX)**: the open standard. Modes **active** (sends LACP messages to start a bundle) and **passive** (only responds).
- **PAgP (Port Aggregation Protocol)**: Cisco proprietary. Modes **desirable** (starts) and **auto** (responds).
- **Static (mode on)**: no protocol at all. Both ends must be `on`.

Which combinations form a channel:

- LACP: **active + active** and **active + passive** work. **passive + passive** doesn't: nobody starts.
- PAgP: **desirable + desirable** and **desirable + auto** work. **auto + auto** doesn't.
- **on** only works with **on**. It never bundles with LACP or PAgP modes.

Prefer **LACP**: it is a standard, and unlike mode on, it checks that both ends really belong to the same bundle before using a link, which prevents loops from cabling mistakes.

? [l71-passive] Two switches configure their ports with channel-group 1 mode passive. Does the bundle form? = no

? [l71-lacp-modes] Which pair of modes forms an LACP EtherChannel?
(x) active and passive
( ) desirable and auto
( ) on and active
( ) passive and passive

? [l71-pagp] Which EtherChannel protocol is Cisco proprietary? = pagp | port aggregation protocol

## Configuring EtherChannel

### Matching member ports

Every member port must have **identical** settings before it can join a bundle:

- the same **speed and duplex**;
- the same **switchport mode** (all access or all trunk);
- the same **access VLAN**, or the same **native VLAN and allowed VLANs** on trunks.

If one port differs, it is **suspended** (flag `s`) or stays **stand-alone** (flag `I`) instead of bundling.

### The lab

SW1 and SW2 are joined by Fa0/23 and Fa0/24. First create VLAN 10 on both switches and put each PC's port in it.

[task 1]

### channel-group

Select the member ports together and add them to a channel group. The group number is local to each switch, but using the same number on both ends keeps things clear:

```cli
SW1(config)# interface range fa0/23 - 24
SW1(config-if-range)# channel-group 1 mode active
Creating a port-channel interface Port-channel 1
```

```cli
SW2(config)# interface range fa0/23 - 24
SW2(config-if-range)# channel-group 1 mode passive
```

The switch creates **interface Port-channel 1** automatically.

[task 2]

### Configure the port-channel, not the members

After the bundle exists, configure Layer 2 settings on the **port-channel** interface. They are copied to all member ports, keeping them consistent:

```cli
SW1(config)# interface port-channel 1
SW1(config-if)# switchport mode trunk
```

[task 3]

? [l71-config-where] After a bundle is formed, where should you configure the trunk settings? = port-channel | the port-channel interface | interface port-channel

## Verifying EtherChannel

### show etherchannel summary

```cli
SW1# show etherchannel summary
Flags:  D - down        P - bundled in port-channel
        I - stand-alone s - suspended
        H - Hot-standby (LACP only)
        R - Layer3      S - Layer2
        U - in use      f - failed to allocate aggregator
...
Group  Port-channel  Protocol    Ports
------+-------------+-----------+-----------------------------------------------
1      Po1(SU)       LACP        Fa0/23(P) Fa0/24(P)
```

- **Po1(SU)**: a **Layer 2** (S) port-channel that is **in use** (U). `SD` would mean it is down.
- **(P)** after each member: **bundled**. `(I)` stand-alone, `(s)` suspended, `(D)` down.
- **Protocol** shows LACP, PAgP, or `-` for mode on.

Spanning tree now lists **Po1** as one port. Both physical links forward, and nothing is blocked:

```cli
SW1# show spanning-tree vlan 10
...
Interface           Role Sts Cost      Prio.Nbr Type
------------------- ---- --- --------- -------- --------------------------------
Fa0/1               Desg FWD 19        128.1    P2p
Po1                 Desg FWD 12        128.65   P2p
```

The port-channel's cost (12) is lower than a single FastEthernet link (19), because the bundle has more bandwidth.

[task 4]

[task 5]

? [l71-flag-p] In show etherchannel summary, which flag means a member port is bundled? = p | (p)

? [l71-su] What does Po1(SU) mean?
( ) Suspended and unused
(x) A Layer 2 port-channel that is in use
( ) A Layer 3 port-channel that is up
( ) Standby and unbundled

### Layer 3 EtherChannel

On a Layer 3 switch, a port-channel can also be a **routed** link: put `no switchport` on the member ports **before** adding them to the channel group, then configure the IP address on the port-channel interface. `show etherchannel summary` then shows `(RU)`.

## Lesson Summary

### What to remember

- EtherChannel bundles up to **8** links into one **port-channel**; STP sees **one** link, so none are blocked.
- Load balancing is **per flow**, based on a hash of addresses.
- **LACP** (802.3ad): active + active or active + passive. **PAgP** (Cisco): desirable + desirable or desirable + auto. **on** only with on.
- Members must match speed, duplex, mode and VLANs, or they are suspended.
- `channel-group 1 mode active`; then configure the **port-channel** interface.
- Verify with `show etherchannel summary`: **(SU)** in use, **(P)** bundled.

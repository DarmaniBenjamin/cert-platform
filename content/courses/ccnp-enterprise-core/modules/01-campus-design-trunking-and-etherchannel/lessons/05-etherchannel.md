---
key: 1.5
title: EtherChannel: LACP, PAgP and Static
description: How LACP and PAgP negotiate a bundle, which mode combinations work, LACP priorities and hot-standby links, load-balancing hashes and Layer 3 EtherChannels.
lab: none
objectives: 3.1.b
---

## EtherChannel Revisited

### One logical link

An **EtherChannel** (port-channel, LAG) bundles up to 8 active physical links between two switches into one logical interface. Spanning tree sees one port, so no member link is blocked; if a member fails, traffic moves to the others without spanning tree reconverging.

Static and dynamic EtherChannels are an ENCOR troubleshooting topic, so you need to know exactly how the negotiation works and what stops a port from joining.

### What every member must share

All member ports must match each other **and** the port-channel interface:

- speed and duplex;
- switchport mode (access or trunk), or no switchport on both for a Layer 3 channel;
- access VLAN, or native VLAN and allowed VLAN list on trunks;
- the same channel protocol (you can't mix LACP and PAgP in one group).

Configure Layer 2 settings on the **port-channel** interface after the bundle exists; IOS copies them to the members. A member whose settings differ is **suspended** (flag s) and carries no traffic.

? [l15-max] How many active member links can one EtherChannel have? = 8 | eight

? [l15-suspended] A member port's native VLAN is different from its port-channel's. What happens to it?
( ) It becomes the master port
(x) It is suspended and doesn't carry traffic
( ) The whole port-channel goes down
( ) It forms a second port-channel automatically

## The Negotiation Protocols

### LACP (IEEE 802.3ad / 802.1AX)

LACP is the open standard. Each end sends LACPDUs that carry its **system ID** (system priority + MAC) and, for each port, a **port key** and **port priority**. The two ends only bundle ports that lead to the same partner and share a key, which protects against cabling mistakes.

- **active**: sends LACPDUs and starts the negotiation.
- **passive**: only responds to LACPDUs it receives.

Bundles form with **active + active** and **active + passive**. **passive + passive** never forms: both wait for the other to speak.

### PAgP (Cisco)

PAgP is Cisco proprietary and works the same way with different names:

- **desirable**: actively negotiates.
- **auto**: only responds.

Bundles form with **desirable + desirable** and **desirable + auto**. **auto + auto** never forms.

### Static (mode on)

**mode on** forms a bundle with no protocol at all. Both ends must be on. It never bundles with an LACP or PAgP port, and because there is no protocol checking the other end, a cabling mistake can create a loop or a black hole. Prefer LACP.

? [l15-passive] Both ends of a link use channel-group 1 mode passive. Does the bundle form? = no

? [l15-pagp] Which pair of modes forms a PAgP EtherChannel?
( ) auto and auto
(x) desirable and auto
( ) active and desirable
( ) on and desirable

? [l15-mix] One switch uses mode active and the other uses mode desirable. What happens?
( ) The bundle forms with LACP
( ) The bundle forms with PAgP
(x) No bundle forms, because LACP and PAgP don't negotiate with each other
( ) The ports are err-disabled

## LACP in More Detail

### System and port priority

LACP can have more members configured than it can use at once: up to 16 ports in a group, of which 8 are active and the rest wait in **hot-standby** (flag H) to replace a failed member.

- The switch with the lower **system priority** (default 32768, then lowest MAC) decides which ports are active: lacp system-priority *value*.
- On that switch, ports with a lower **port priority** (default 32768) are chosen first: lacp port-priority *value* on the interface.
- lacp max-bundle *number* on the port-channel limits how many members are active, and port-channel min-links *number* takes the whole channel down if too few members are up (useful when a half-speed bundle is worse than failing over to another path).

### LACP timers

LACPDUs are sent every 30 seconds by default (slow rate) or every second with lacp rate fast, which detects a failed member that keeps its link up (for example through a media converter) much sooner.

? [l15-hotstandby] What does the H flag mean next to an LACP member in show etherchannel summary? = hot-standby | hot standby

? [l15-sysprio] Which switch decides which LACP ports are active when there are more members than can be used?
(x) The switch with the lower LACP system priority (then the lower MAC address)
( ) The switch with the higher port numbers
( ) The spanning tree root bridge
( ) Both switches decide independently

## Load Balancing

### Hashing, not round robin

An EtherChannel doesn't spread frames one by one. It runs selected header fields through a **hash** that picks a member link, so every frame of one flow takes the same link and arrives in order. A single flow never goes faster than one member.

The fields used are set globally:

```cli
DSW1(config)# port-channel load-balance src-dst-ip
DSW1# show etherchannel load-balance
EtherChannel Load-Balancing Configuration:
        src-dst-ip

EtherChannel Load-Balancing Addresses Used Per-Protocol:
Non-IP: Source XOR Destination MAC address
  IPv4: Source XOR Destination IP address
  IPv6: Source XOR Destination IP address
```

Choose fields that vary in your traffic. The default on many Catalyst switches is **src-mac**. On a link carrying traffic from one router (always the same source MAC), every frame would hash to the same member. src-dst-ip, or src-dst-mixed-ip-port where supported, spreads the load much better.

The hash is calculated separately on each switch, so the two ends of a channel can use different methods.

> Note: With 8 members the load can be shared evenly. With 3, 5, 6 or 7 members the hash buckets can't be split evenly, so some links carry more than others. Use 2, 4 or 8 members where you can.

? [l15-hash] A port-channel uses src-mac load balancing, and nearly all its traffic comes from one router. What happens?
( ) The traffic is shared equally across all members
(x) Most traffic uses one member link because the source MAC hardly changes
( ) The port-channel goes down
( ) Frames are delivered out of order

? [l15-cmd] Which global command makes a switch hash on source and destination IP addresses? = port-channel load-balance src-dst-ip

## Layer 3 EtherChannels

### Routed port-channels

Between Layer 3 switches (for example two distribution switches, or distribution to core) you can bundle **routed** links. The members and the port-channel are configured with no switchport and the IP address goes on the port-channel:

```cli
DSW1(config)# interface range gigabitethernet1/0/23 - 24
DSW1(config-if-range)# no switchport
DSW1(config-if-range)# channel-group 10 mode active
DSW1(config-if-range)# exit
DSW1(config)# interface port-channel 10
DSW1(config-if)# ip address 10.0.12.1 255.255.255.252
```

The routing protocol sees one interface with the combined bandwidth, so a member failure changes nothing for OSPF or EIGRP except the cost (if the cost is calculated from bandwidth).

? [l15-l3] Where do you configure the IP address of a Layer 3 EtherChannel? = port-channel | the port-channel interface | interface port-channel

## Summary

### What to remember

- Members must match each other and the port-channel; a mismatched member is **suspended (s)**.
- **LACP**: active/passive, standard. **PAgP**: desirable/auto, Cisco. **on**: no protocol, only with on. passive + passive and auto + auto never form; LACP and PAgP never mix.
- LACP supports 16 configured members with 8 active; extra members are **hot-standby (H)**. The lower system priority chooses, then port priority.
- Load balancing is a per-flow **hash**; pick fields that vary (src-dst-ip). Layer 3 channels use no switchport with the IP on the port-channel.

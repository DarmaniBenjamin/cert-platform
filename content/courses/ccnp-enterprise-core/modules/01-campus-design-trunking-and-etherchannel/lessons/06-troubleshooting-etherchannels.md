---
key: 1.6
title: Troubleshooting EtherChannels
description: Read the flags in show etherchannel summary and fix the three classic EtherChannel faults - a passive/passive pair, a suspended member and an LACP/PAgP mismatch - then tune load balancing.
lab: etherchannel-troubleshoot
labTasks: all
objectives: 3.1.b
labObjectives:
- Read port-channel and member flags in show etherchannel summary
- Bring up an LACP bundle where both ends were passive
- Find the setting that suspends a member port and remove it
- Move a PAgP group to LACP to match the other end
- Change the load-balancing hash to source and destination IP
---

## Reading show etherchannel summary

### The flags

Almost every EtherChannel problem shows up in one command:

```cli
DSW1# show etherchannel summary
Flags:  D - down        P - bundled in port-channel
        I - stand-alone s - suspended
        H - Hot-standby (LACP only)
        R - Layer3      S - Layer2
        U - in use      f - failed to allocate aggregator
...
Group  Port-channel  Protocol    Ports
------+-------------+-----------+-----------------------------------------------
1      Po1(SD)       LACP        Gi1/0/1(I) Gi1/0/2(I)
2      Po2(SD)       PAgP        Gi1/0/3(I) Gi1/0/4(I)
```

On the **port-channel**: S or R (Layer 2 or Layer 3) followed by U (in use) or D (down). Po1(SU) is a healthy Layer 2 channel; Po1(SD) has no bundled members.

On each **member**:

- **(P)**: bundled. This is what you want.
- **(I)**: stand-alone. The port is up but didn't negotiate a bundle: the other end isn't running a compatible protocol or mode. It forwards as an ordinary port, which spanning tree then has to handle.
- **(s)**: suspended. The port's settings don't match the port-channel (or the other end's).
- **(D)**: down. A physical problem.
- **(H)**: LACP hot-standby, a spare above the active limit.

? [l16-flag-i] A member shows (I). What does that mean?
( ) It is bundled
(x) It is up but stand-alone, because no compatible bundle was negotiated
( ) It is suspended because of a configuration mismatch
( ) It is administratively down

? [l16-sd] What does Po1(SD) mean in show etherchannel summary?
( ) A Layer 3 port-channel in use
(x) A Layer 2 port-channel that is down
( ) A suspended port-channel
( ) A port-channel in hot-standby

## A Troubleshooting Checklist

### In order

- **Physical**: are the members up/up? Same speed and duplex?
- **Protocol and mode**: LACP on both ends, or PAgP on both ends, or on on both ends. At least one LACP end active (or one PAgP end desirable).
- **Configuration consistency**: compare show running-config interface for a member and for the port-channel. Mode, access VLAN, native VLAN and allowed VLANs must match.
- **Same neighbour**: all members must go to the same switch (or the same logical switch, for StackWise Virtual or vPC).
- **Load balancing**: if the bundle works but one link is full and the others are idle, look at the hash.

On real switches show lacp neighbor and show pagp neighbor show what the other end is sending, and show etherchannel detail explains why a port isn't bundled.

## The Lab

### The scenario

DSW1 connects to ASW1 over Port-channel 1 (Gi1/0/1-2) and to ASW2 over Port-channel 2 (Gi1/0/3-4). Company standard is LACP for every bundle. Neither channel is working, as the summary above shows: every port on DSW1 is stand-alone.

## Fault 1: Both Ends Passive

### Diagnose and fix

DSW1's Po1 members are in channel-group 1 mode passive, and so are ASW1's. A passive port only answers LACP; with both ends waiting, no LACPDUs are ever sent and nothing bundles. Make DSW1 active:

```cli
DSW1(config)# interface range gigabitethernet1/0/1 - 2
DSW1(config-if-range)# channel-group 1 mode active
```

[task 1]

Gi0/1 on ASW1 now bundles, but Gi0/2 doesn't.

? [l16-passive-fix] What is the smallest change that makes a passive/passive LACP pair bundle?
(x) Change one end to active
( ) Change both ends to on
( ) Change one end to desirable
( ) Shut and no shut both ends

## Fault 2: A Suspended Member

### Diagnose

```cli
ASW1# show etherchannel summary
...
1      Po1(SU)       LACP        Gi0/1(P) Gi0/2(s)
```

(s) means a configuration mismatch. Compare the member with its port-channel:

```cli
ASW1# show running-config interface gigabitethernet0/2
interface GigabitEthernet0/2
 switchport trunk native vlan 99
 switchport mode trunk
 channel-group 1 mode passive
end

ASW1# show running-config interface port-channel 1
interface Port-channel1
 switchport mode trunk
end
```

Gi0/2 has a native VLAN the port-channel doesn't. CDP points at the same problem from DSW1's side with a NATIVE_VLAN_MISMATCH message about Gi1/0/2.

### Fix

Remove the difference so the member matches its channel (if VLAN 99 really should be native, set it on the port-channel instead, which copies it to every member):

```cli
ASW1(config)# interface gigabitethernet0/2
ASW1(config-if)# no switchport trunk native vlan 99
```

[task 2]

? [l16-suspended] What is the quickest way to find why a member port is suspended?
( ) Reload the switch
(x) Compare show running-config interface for the member with the port-channel's
( ) Run show ip route
( ) Change the load-balancing method

## Fault 3: Protocol Mismatch

### Diagnose

DSW1 Po2 shows PAgP, while ASW2 uses channel-group 2 mode active, which is LACP. PAgP and LACP never negotiate with each other, so all four ports stay stand-alone.

### Fix

Move DSW1 to LACP. IOS won't let you change a port to an LACP mode while the other members of its group still use PAgP:

```cli
DSW1(config)# interface range gigabitethernet1/0/3 - 4
DSW1(config-if-range)# channel-group 2 mode active
Command rejected (Port-channel2, GigabitEthernet1/0/3): Invalid etherchnl mode
```

Remove the ports from the group first, then add them back with the new mode. The port-channel interface and its settings stay in place:

```cli
DSW1(config-if-range)# no channel-group 2
DSW1(config-if-range)# channel-group 2 mode active
```

[task 3]

? [l16-change] Why is channel-group 2 mode active rejected on a port whose group already uses PAgP?
( ) LACP needs a different group number
(x) A group can't mix LACP and PAgP members, so the ports must leave the group first
( ) mode active is only valid on Layer 3 ports
( ) The port-channel must be deleted

## Tuning Load Balancing

### Hash on IP addresses

Both channels now work, but with the default src-mac hash all traffic sent by DSW1's SVI has the same source MAC, so it all hashes to one member. Change the hash on all three switches:

```cli
DSW1(config)# port-channel load-balance src-dst-ip
DSW1(config)# do show etherchannel load-balance
EtherChannel Load-Balancing Configuration:
        src-dst-ip
...
```

[task 4]

### Verify

```cli
DSW1# show etherchannel summary
...
1      Po1(SU)       LACP        Gi1/0/1(P) Gi1/0/2(P)
2      Po2(SU)       LACP        Gi1/0/3(P) Gi1/0/4(P)
```

Both channels are SU with every member (P). PC1 on ASW1 can now reach PC2 on ASW2 through both port-channels.

[task 5]

## Summary

### What to remember

- **show etherchannel summary** first: SU is healthy, SD is down; members should be (P). **(I)** = no compatible negotiation, **(s)** = configuration mismatch, **(D)** = down.
- **passive + passive** (or **auto + auto**) never bundles: make one end active (desirable).
- Fix **(s)** by comparing show running-config interface for the member and the port-channel.
- LACP and PAgP never mix; to change protocol, remove the channel-group and add it back.
- Pick a load-balancing hash whose fields actually vary.

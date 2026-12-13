---
key: 7.3
title: Discovering Neighbors with CDP and LLDP
description: Use Cisco Discovery Protocol and the open-standard LLDP to map a network, read their output, and turn them on or off globally and per interface.
lab: discovery-protocols
labTasks: all
objectives: 2.3
labObjectives:
- Map directly connected Cisco neighbors with show cdp neighbors and its detail form
- Disable CDP on a single user-facing interface
- Enable LLDP globally on routers and switches
- Verify LLDP neighbors
- Disable CDP globally on an internet-facing router
---

## Layer 2 Discovery Protocols

### What they do

A **Layer 2 discovery protocol** lets every device announce itself to its directly connected neighbors: its name, model, software, the port it is sending from and its management address. Each device listens and builds a table of its neighbors. With nothing more than a console cable, you can walk a network you have never seen and draw its diagram.

The messages are sent at Layer 2 to a multicast MAC address, so they work even before any IP addressing is configured, and they **never cross a router or switch**: each device only learns about the devices **directly connected** to it.

Two protocols do this job:

- **CDP (Cisco Discovery Protocol)**: Cisco proprietary, **enabled by default** on Cisco routers, switches, phones and access points.
- **LLDP (Link Layer Discovery Protocol, IEEE 802.1AB)**: the open standard, supported by every vendor, **disabled by default** on most Cisco devices.

![CDP and LLDP hellos between directly connected devices, and what a switch learns about its neighbor](media/ccna-cdp-lldp.svg)

? [l73-direct] A switch is connected to R1, which is connected to R2. Will CDP on the switch show R2? = no

? [l73-lldp-standard] Which IEEE standard defines LLDP? = 802.1ab | ieee 802.1ab

## CDP

### Reading the neighbor table

The lab for this lesson has R1 connected to S1, S1 connected to S2, and PC1 on S2. Open S1 and run:

```cli
S1# show cdp neighbors
Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge
                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone
Device ID    Local Intrfce   Holdtme    Capability   Platform    Port ID
R1           Gig 0/1         166            R        C2900       Gig 0/0
S2           Gig 0/2         166            S I      2960        Gig 0/1
```

Read each line carefully: S1's **local** port G0/1 connects to R1's port **G0/0** (the Port ID is the **neighbor's** port). The PC isn't listed, because PCs don't run CDP.

`show cdp neighbors detail` (or `show cdp entry R1`) adds the neighbor's **IP address**, its full **IOS version**, its native VLAN and duplex. It is how you find the address of a device you need to log in to.

[task 1]

? [l73-port-id] In show cdp neighbors, whose interface does the Port ID column show?
( ) The local device's interface
(x) The neighbor's interface
( ) The interface towards the root bridge
( ) The management interface

? [l73-ip] Which command shows a CDP neighbor's IP address and IOS version? = show cdp neighbors detail | show cdp entry

### CDP timers

CDP sends an advertisement every **60 seconds**, with a **holdtime of 180 seconds**: if nothing is heard from a neighbor for 180 seconds, it is removed from the table. The Holdtme column counts down and resets with every message. `show cdp` shows the global settings.

### Turning CDP off

CDP gives away a lot of useful information, to an attacker as well as to you. Disable it where it isn't needed:

- On one interface: `no cdp enable`. Use it on ports facing users, guests or other companies.
- On the whole device: `no cdp run` (global configuration). Use it on devices that face the internet.

Keep in mind that **Cisco IP phones need CDP** (or LLDP) to learn their voice VLAN, so don't disable it on phone ports without enabling LLDP.

```cli
S2(config)# interface fa0/1
S2(config-if)# no cdp enable
```

[task 2]

? [l73-no-cdp-run] Which global command disables CDP on every interface of a device? = no cdp run

? [l73-holdtime] What is the default CDP holdtime, in seconds? = 180 | 180 seconds

## LLDP

### Turning it on

LLDP does the same job as CDP and is needed whenever non-Cisco devices are involved: another vendor's switch, a server, a phone or a network-management system. On Cisco IOS, enable it globally:

```cli
S1(config)# lldp run
```

Like CDP, it only shows a neighbor if **both** ends run it. Enable it on R1, S1 and S2.

[task 3]

### Reading LLDP neighbors

```cli
S1# show lldp neighbors
Capability codes:
    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device
    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other

Device ID           Local Intf     Hold-time  Capability      Port ID
R1                  Gi0/1          120        R               Gi0/0
S2                  Gi0/2          120        B               Gi0/1

Total entries displayed: 2
```

Notice the differences from CDP: a switch is a **B** (bridge), interfaces use short names, and the default timers are an advertisement every **30 seconds** with a **holdtime of 120 seconds**. `show lldp neighbors detail` adds the neighbor's chassis ID (MAC address), system description and management address.

[task 4]

### Per-interface control

LLDP has separate controls for sending and receiving on each interface:

```cli
S1(config-if)# no lldp transmit
S1(config-if)# no lldp receive
```

With `no lldp transmit` the port still learns about its neighbor but doesn't advertise itself.

? [l73-lldp-run] Which global command enables LLDP on a Cisco device? = lldp run

? [l73-lldp-timers] What are LLDP's default advertisement interval and holdtime?
( ) 60 seconds and 180 seconds
(x) 30 seconds and 120 seconds
( ) 10 seconds and 40 seconds
( ) 2 seconds and 20 seconds

? [l73-transmit] Which interface command stops a port sending LLDP advertisements while it still receives them? = no lldp transmit

### Lock down the edge router

R1 is about to be connected to an ISP. Turn CDP off on the whole router and confirm it with `show cdp`, which now reports `% CDP is not enabled`. LLDP is still running, so the internal switches still see R1 through LLDP.

[task 5]

## CDP and LLDP Compared

### Side by side

- **Standard**: CDP is Cisco proprietary; LLDP is IEEE 802.1AB.
- **Default on Cisco**: CDP on; LLDP off.
- **Timers**: CDP 60 s / 180 s holdtime; LLDP 30 s / 120 s holdtime.
- **Global commands**: `cdp run` / `no cdp run`; `lldp run` / `no lldp run`.
- **Interface commands**: `cdp enable` / `no cdp enable`; `lldp transmit` and `lldp receive`.
- **Verification**: `show cdp neighbors [detail]`; `show lldp neighbors [detail]`.

Both can run at the same time on the same device.

## Lesson Summary

### What to remember

- Discovery protocols show **directly connected** neighbors only, using Layer 2 multicast.
- **CDP**: Cisco, on by default, 60 s / 180 s. **LLDP**: 802.1AB, off by default on Cisco, 30 s / 120 s.
- `show cdp neighbors`: the **Port ID** is the **neighbor's** port; `detail` adds IP address and IOS version.
- Disable CDP per interface with `no cdp enable`, everywhere with `no cdp run`.
- Enable LLDP with `lldp run`; control ports with `lldp transmit` and `lldp receive`.

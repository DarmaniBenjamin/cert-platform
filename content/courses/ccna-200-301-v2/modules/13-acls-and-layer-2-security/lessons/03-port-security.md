---
key: 13.3
title: Port Security
description: Limit which devices can use a switch port, choose what happens on a violation, and recover a port that has been err-disabled.
lab: port-security
labTasks: all
objectives: 4.7, 4.7.e
labObjectives:
- Turn on port security with one sticky MAC address per port
- Watch the switch learn sticky addresses from real traffic
- Diagnose a port shut down by a security violation
- Recover an err-disabled port and save the configuration
---

## Why Port Security?

### Anyone can plug in

An access port normally accepts any device. A visitor can unplug the reception PC and plug in a laptop, someone can add a cheap switch under their desk to connect five devices, and an attacker can flood the switch with thousands of fake MAC addresses until its MAC table is full (a **MAC flooding** attack). When the table is full, the switch floods every frame out of every port, so the attacker sees everyone's traffic.

**Port security** limits which and how many MAC addresses may use a port.

? [l133-flood] What does a MAC flooding attack try to fill? = mac address table | the mac address table | mac table | cam table

## Turning It On

### The basic commands

Port security only works on a port that is **statically** set to access (or trunk) mode, not on a dynamic (DTP) port:

```cli
SW1(config)# interface fa0/1
SW1(config-if)# switchport mode access
SW1(config-if)# switchport port-security
SW1(config-if)# switchport port-security maximum 1
SW1(config-if)# switchport port-security mac-address sticky
SW1(config-if)# switchport port-security violation restrict
```

- `switchport port-security` turns it on. On its own it allows **1** MAC address with violation mode **shutdown**.
- `maximum` sets how many addresses may use the port (an IP phone with a PC behind it needs 2).
- MAC addresses can be **static** (`mac-address 0011.2233.4455`), learned **dynamically** (forgotten on reload), or **sticky**: learned automatically and written into the running configuration, so they survive a reload once you save.

? [l133-mode] Port security can't be enabled on a port in which mode?
( ) Static access mode
( ) Static trunk mode
(x) Dynamic auto (DTP) mode
( ) Access mode with a voice VLAN

? [l133-sticky] Which kind of secure address is learned automatically and saved in the running configuration? = sticky | sticky mac | a sticky address

### Violation modes

When a device that isn't allowed sends a frame, the port reacts according to its **violation mode**:

- **Shutdown** (default): the port goes into **err-disabled** state and stops all traffic. A syslog message is sent and the violation counter goes up. Someone must bring the port back.
- **Restrict**: drops the frames from unknown addresses, keeps the port up for the allowed device, sends a syslog message and counts the violation.
- **Protect**: drops the unknown frames silently. No log, no counter.

![Port security allowing the learned PC and catching an unknown laptop, with the three violation modes](media/ccna-port-security.svg)

? [l133-default] What is the default port security violation mode? = shutdown

? [l133-restrict] Which violation mode drops bad frames and logs them, but keeps the port up?
( ) Shutdown
(x) Restrict
( ) Protect
( ) Err-disable

## The Lab

### Locking reception's ports

In this lab, reception keeps plugging personal devices into SW1. Lock Fa0/1 and Fa0/2 to the PCs that are on them right now, with sticky learning and restrict mode:

[task 1]

The ports learn the PCs' addresses as soon as they send something. Ping the switch from each PC and look at what was learned:

```cli
SW1# show port-security interface fa0/1
Port Security              : Enabled
Port Status                : Secure-up
Violation Mode             : Restrict
Maximum MAC Addresses      : 1
Sticky MAC Addresses       : 1
Last Source Address:Vlan   : 0050.7966.6801:1
Security Violation Count   : 0
```

[task 2]

## Err-disabled Ports

### Finding and fixing the problem

Fa0/3 was locked months ago to an old PC whose MAC was 0011.2233.4455. IT replaced it with PC3, and now PC3 can't reach anything. The port was in shutdown mode, so the first frame from PC3's new MAC address put it into **err-disabled**:

```cli
SW1# show interfaces status
Port      Name   Status       Vlan  Duplex  Speed Type
Fa0/3            err-disabled 1     auto    auto  10/100BaseTX
```

[task 3]

To recover:

- Fix the cause first: here, remove the old sticky address so PC3's can be learned.
- Then **bounce** the port with `shutdown` and `no shutdown`. An err-disabled port never comes back on its own unless you've turned on automatic recovery (`errdisable recovery cause psecure-violation`).

[task 4]

Sticky addresses live in the running configuration, so they're lost on a reload unless you save:

[task 5]

? [l133-recover] Which two interface commands bring an err-disabled port back up?
( ) clear port-security and reload
(x) shutdown, then no shutdown
( ) switchport mode trunk, then switchport mode access
( ) no switchport port-security, then end

## Lesson Summary

### What to remember

- Port security limits the MAC addresses on a port and stops MAC flooding and unauthorised devices.
- The port must be statically access or trunk. Defaults: **maximum 1**, violation **shutdown**.
- Addresses can be static, dynamic or **sticky** (saved in running config, so save to keep them).
- Violation modes: **shutdown** (err-disabled), **restrict** (drop + log + count), **protect** (drop silently).
- Recover err-disabled ports with `shutdown` / `no shutdown` after fixing the cause.
- Check with `show port-security interface`, `show port-security address`, `show interfaces status`.

---
key: 10.6
title: First Hop Redundancy with HSRP and VRRP
description: Why a single default gateway is a single point of failure, how HSRP, VRRP and GLBP share a virtual gateway, how to configure HSRP, and how to read the operational status of HSRP and VRRP groups.
lab: hsrp-gateway
labTasks: all
objectives: 3.4
labObjectives:
- Address two routers on the same LAN
- Create an HSRP group with a virtual gateway address
- Make one router active with priority and preemption
- Verify that hosts reach the virtual gateway
- Save both routers' configurations
---

## The Problem

### One gateway, one point of failure

Hosts are configured with a single default gateway, such as 192.168.1.1. If that router fails, every host on the LAN loses access to other networks, even if a second router sits on the same LAN, because the hosts don't know about it and won't change their gateway.

![Two HSRP routers sharing one virtual gateway address](media/ccna-hsrp.svg)

A **first hop redundancy protocol (FHRP)** fixes this. Two or more routers share a **virtual IP address** and a **virtual MAC address**. Hosts use the virtual IP as their gateway. One router actively answers for it; if that router fails, another takes over within seconds. The hosts notice nothing: their gateway's IP and MAC address never change.

? [l106-fhrp] What do hosts use as their default gateway when an FHRP is configured?
( ) The address of the active router's interface
(x) The virtual IP address shared by the routers
( ) The address of the standby router
( ) A multicast address

## The Three Protocols

### HSRP, VRRP and GLBP

- **HSRP (Hot Standby Router Protocol)**: Cisco proprietary. One **active** router forwards traffic, one **standby** waits. Virtual MAC **0000.0c07.acXX** (XX = group number in hex) for version 1; hellos every 3 s, hold time 10 s; multicast 224.0.0.2 (v1) or 224.0.0.102 (v2).
- **VRRP (Virtual Router Redundancy Protocol)**: the open standard. One **master** and one or more **backups**. Virtual MAC **0000.5e00.01XX**. The virtual IP can be the real address of one of the routers. Preemption is on by default.
- **GLBP (Gateway Load Balancing Protocol)**: Cisco. One virtual IP, but **several** routers forward traffic at once: the **AVG** (active virtual gateway) answers ARP requests with different virtual MACs belonging to different **AVFs** (active virtual forwarders), so load is shared.

HSRP and VRRP don't load-balance within one group. To use both routers, create two groups (for example one per VLAN) with a different active router for each.

? [l106-vrrp] Which FHRP is an open standard? = vrrp

? [l106-glbp] Which FHRP lets several routers forward traffic for the same virtual IP at once?
( ) HSRP
( ) VRRP
(x) GLBP
( ) CDP

? [l106-hsrp-mac] What is the HSRP version 1 virtual MAC address for group 1? = 0000.0c07.ac01

## Configuring HSRP

### Group, priority and preempt

In this lesson's lab, PCs on 192.168.1.0/24 use 192.168.1.254 as their gateway. R1 and R2 are both on the LAN. Address them first.

[task 1]

Then put both routers in HSRP group 1 with the same virtual IP:

```cli
R1(config)# interface g0/0
R1(config-if)# standby 1 ip 192.168.1.254
```

[task 2]

### Choosing the active router

The router with the highest **priority** (default **100**) becomes active; on a tie, the highest interface IP address wins. But like OSPF's DR, HSRP is **not pre-emptive** by default: a router with a higher priority that comes up later just waits. Add `preempt` so the preferred router takes over whenever it's available:

```cli
R1(config-if)# standby 1 priority 110
R1(config-if)# standby 1 preempt
```

[task 3]

? [l106-default-pri] What is the default HSRP priority? = 100

? [l106-preempt] R1 has HSRP priority 110 but R2 stays active after R1 reboots. What is missing on R1? = standby 1 preempt | preempt

## Verifying HSRP

### show standby

```cli
R1# show standby brief
                     P indicates configured to preempt.
                     |
Interface   Grp  Pri P State   Active          Standby         Virtual IP
Gi0/0       1    110 P Active  local           192.168.1.2     192.168.1.254
```

`show standby` gives the details: state, virtual IP and MAC, timers, and which router is active and standby.

Ping the virtual gateway from PC1. If you like, shut R1's G0/0 and watch R2 become active, then bring R1 back: with preempt, R1 takes over again.

[task 4]

Save the configuration on both routers.

[task 5]

? [l106-states] In HSRP, what is the router that currently forwards traffic called? = active | the active router

## Reading HSRP and VRRP Status

### HSRP states

`show standby` reports where each router is in the election. A healthy group has one **Active** router and one **Standby**; any others sit in **Listen**.

| State | Meaning |
|---|---|
| Initial | HSRP is configured but not running yet (interface down, or just enabled) |
| Learn | The router hasn't heard the virtual IP from the active router yet |
| Listen | It knows the virtual IP but is neither active nor standby |
| Speak | It's sending hellos and taking part in the election |
| Standby | Next in line: takes over if the active router fails |
| Active | Forwards traffic sent to the virtual MAC and answers ARP for the virtual IP |

```cli
R2# show standby
GigabitEthernet0/0 - Group 1
  State is Standby
    4 state changes, last state change 00:12:05
  Virtual IP address is 192.168.1.254
  Active virtual MAC address is 0000.0c07.ac01 (MAC Not In Use)
  Hello time 3 sec, hold time 10 sec
  Preemption disabled
  Active router is 192.168.1.1, priority 110 (expires in 8.704 sec)
  Standby router is local
  Priority 100 (default 100)
```

Read it line by line: R2 is **Standby**, R1 (192.168.1.1, priority 110) is **Active**, and R2 will take over if it misses R1's hellos for the 10-second **hold time**. Watch for two warning signs: **both** routers showing Active means they can't hear each other's hellos (a VLAN or link problem between them), and a group whose virtual IP differs between the routers logs **%HSRP-4-DIFFVIP1**.

? [l106-both-active] show standby brief on both routers shows each one as Active for group 1. What is the most likely cause?
( ) Both routers have the same priority
(x) The routers can't hear each other's hellos
( ) Preempt is configured on both routers
( ) The virtual IP is wrong on the hosts

### VRRP states

VRRP is simpler: a router is **Initialize** while starting, then **Master** (forwarding) or **Backup**. The highest priority wins (default **100**), and a router that owns the virtual IP as its real address always has priority **255** and becomes master.

```cli
R1# show vrrp brief
Interface          Grp Pri Time  Own Pre State   Master addr     Group addr
Gi0/0              10  120 3531       Y  Master  192.168.1.1     192.168.1.254
R2# show vrrp brief
Interface          Grp Pri Time  Own Pre State   Master addr     Group addr
Gi0/0              10  100 3609       Y  Backup  192.168.1.1     192.168.1.254
```

R1 is **Master** with priority 120, R2 is **Backup**, both agree on the virtual address 192.168.1.254, and **Pre = Y** shows preemption is on (VRRP's default). On IOS XE, VRRP version 3 is configured with `vrrp 10 address-family ipv4` and shown with `show vrrp`.

? [l106-vrrp-state] In show vrrp brief, which state does the router that's forwarding traffic for the group show? = master

? [l106-vrrp-255] Which VRRP priority does a router get when the group's virtual IP is its own interface address? = 255

## Lesson Summary

### What to remember

- An **FHRP** gives hosts a **virtual IP and MAC** shared by several routers, removing the gateway as a single point of failure.
- **HSRP** (Cisco): active/standby, priority **100**, hello 3 s, hold 10 s, virtual MAC **0000.0c07.acXX**.
- **VRRP** (open standard): master/backup, virtual MAC **0000.5e00.01XX**, preempt on by default.
- **GLBP** (Cisco): real **load balancing**, AVG and AVFs.
- `standby N ip VIP`, `standby N priority P`, `standby N preempt`; verify with `show standby brief`.
- HSRP states: Initial, Learn, Listen, Speak, **Standby**, **Active**. Two Active routers means they can't hear each other.
- VRRP states: Initialize, **Backup**, **Master**; read them with `show vrrp brief`. Owning the virtual IP gives priority **255**.

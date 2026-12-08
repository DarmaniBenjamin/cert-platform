---
key: 1.2
title: High Availability in the Enterprise
description: How redundancy, first hop redundancy protocols, switch stacking and stateful switchover (SSO with NSF) keep the network running when a link, a supervisor or a whole switch fails.
lab: hsrp-gateway
labTasks: all
objectives: 1.1.b
labObjectives:
- Address two routers on the same LAN
- Create HSRP group 1 with a virtual gateway address
- Make R1 the active router with priority and preemption
- Verify that the PC reaches the virtual gateway, and test a failover
- Save both routers' configurations
---

## What High Availability Means

### Removing single points of failure

**Availability** is the share of time a service works. It is usually written as a number of nines: 99.9% ("three nines") allows almost 9 hours of downtime a year, 99.999% ("five nines") a little over 5 minutes. Every extra nine costs more and needs more careful design.

High availability comes from removing **single points of failure**: any one device, link, power supply or software process whose failure would take the service down. The exam groups the techniques into three families:

- **Redundancy**: duplicate the parts that can fail (links, devices, power supplies, supervisors, paths).
- **First hop redundancy protocols (FHRPs)**: let hosts keep their default gateway when a router fails.
- **Stateful switchover (SSO)**: let a switch or router with two supervisors (or a stack) swap to the backup without losing its forwarding state.

Redundancy alone is not enough. Two links are only useful if traffic moves to the second one quickly when the first fails, which is the job of protocols such as spanning tree, EtherChannel, routing protocols and FHRPs.

? [l12-spof] What is a single point of failure?
( ) A device that is configured twice
(x) Any one component whose failure would stop the service
( ) A link that is blocked by spanning tree
( ) A router that runs two routing protocols

? [l12-nines] Which availability allows the least downtime per year?
( ) 99%
( ) 99.9%
( ) 99.99%
(x) 99.999%

## Redundancy

### Links, devices and paths

- **Link redundancy**: two or more links between switches, ideally bundled into an **EtherChannel** so they work as one logical link and a member failure is invisible to spanning tree and routing.
- **Device redundancy**: pairs of distribution and core switches, two WAN routers, two firewalls. Each access switch connects to both distribution switches.
- **Power and hardware redundancy**: dual power supplies on separate circuits, redundant fans, and in chassis switches two **supervisor engines**.
- **Path redundancy**: routing protocols with equal-cost paths, and WAN links from two providers.

### Stacking and virtual switching

Two separate distribution switches with an FHRP and spanning tree between them work, but they are two control planes to configure and two sets of protocols to keep in step. Cisco offers ways to make several physical switches act as **one logical switch**:

- **StackWise** (access switches such as the Catalyst 9300): up to eight switches joined by stack cables are managed as one switch with one configuration. One member is the **active** switch, another the **standby**.
- **StackWise Virtual** (distribution and core switches such as the Catalyst 9500): two switches joined by Ethernet links become one logical switch.

The big advantage: an access switch can connect one uplink to each physical member and bundle them into a **Multichassis EtherChannel (MEC)**. Spanning tree sees one link, nothing is blocked, and no FHRP is needed because there is only one logical gateway.

? [l12-mec] Two distribution switches run StackWise Virtual. How can an access switch connect to both of them without spanning tree blocking an uplink?
(x) Bundle one link to each switch into a multichassis EtherChannel
( ) Use two separate access VLANs
( ) Disable spanning tree on the access switch
( ) Configure HSRP on the access switch

## First Hop Redundancy Protocols

### The gateway problem

Hosts are configured with one default gateway address. If that router fails, the hosts can't reach other networks, even if a second router is on the same LAN. An **FHRP** lets two or more routers (or Layer 3 switches) share a **virtual IP address** and **virtual MAC address**. Hosts use the virtual IP as their gateway; one router answers for it, and another takes over if it fails.

### HSRP, VRRP and GLBP

- **HSRP** (Hot Standby Router Protocol, Cisco): one **active** router forwards, one **standby** waits. Default priority 100, highest wins; **preemption is off by default**. Version 1 uses multicast 224.0.0.2 and virtual MAC 0000.0c07.acXX (XX = group in hex); version 2 uses 224.0.0.102, supports groups up to 4095 and IPv6, and uses MAC 0000.0c9f.fXXX.
- **VRRP** (Virtual Router Redundancy Protocol, open standard RFC 5798): one **master**, the others **backup**. Default priority 100, **preemption on by default**, multicast 224.0.0.18, virtual MAC 0000.5e00.01XX. The virtual IP may be the real address of one of the routers (that router is then the owner, priority 255).
- **GLBP** (Gateway Load Balancing Protocol, Cisco): one **active virtual gateway (AVG)** answers ARP requests with the virtual MACs of up to four **active virtual forwarders (AVFs)**, so different hosts use different routers and the load is shared.

With HSRP or VRRP you can still share the load by running **several groups**: one group per VLAN, with a different router active in each.

? [l12-vrrp-preempt] Which FHRP has preemption enabled by default?
( ) HSRP
(x) VRRP
( ) Both HSRP and VRRP
( ) Neither

? [l12-hsrp-mac] What is the HSRP version 1 virtual MAC address for group 1? = 0000.0c07.ac01

? [l12-glbp] Which FHRP shares the load of a single group across several routers? = glbp | gateway load balancing protocol

### The lab: HSRP on a shared LAN

In the lab, PC1 uses 192.168.1.254 as its gateway, but no device owns that address yet. R1 and R2 both connect to SW1. First give each router its real address:

```cli
R1(config)# interface gigabitethernet0/0
R1(config-if)# ip address 192.168.1.1 255.255.255.0
R1(config-if)# no shutdown
```

[task 1]

Then put both routers in HSRP group 1 with the same virtual IP:

```cli
R1(config-if)# standby 1 ip 192.168.1.254
```

[task 2]

### Priority and preemption

The router with the highest priority becomes active (if the priorities are equal, the highest interface IP wins). Raise R1's priority to make it the preferred router, and enable **preempt**. Without preempt a router with a higher priority that comes up later just waits as standby; with it, R1 takes the active role back as soon as it recovers.

```cli
R1(config-if)# standby 1 priority 110
R1(config-if)# standby 1 preempt
```

```cli
R1# show standby brief
                     P indicates configured to preempt.
                     |
Interface   Grp  Pri P State   Active          Standby         Virtual IP
Gi0/0       1    110 P Active  local           192.168.1.2     192.168.1.254
```

[task 3]

> Note: In a Layer 2 access campus, make the **same** distribution switch both the HSRP active router and the spanning tree root bridge for each VLAN. Otherwise traffic to the gateway crosses an extra link between the distribution switches.

PC1 now reaches its gateway through whichever router is active. Shut R1's Gi0/0 and R2 becomes active within the hold time (10 seconds by default); bring it back and preemption returns the active role to R1.

[task 4]

```cli
R1# show standby
GigabitEthernet0/0 - Group 1
  State is Active
  Virtual IP address is 192.168.1.254
  Active virtual MAC address is 0000.0c07.ac01 (MAC In Use)
  Hello time 3 sec, hold time 10 sec
  Preemption enabled
  Active router is local
  Standby router is 192.168.1.2
  Priority 110 (configured 110)
```

[task 5]

? [l12-preempt] R1 has priority 110 and R2 has priority 100. R1 reboots, R2 becomes active, and then R1 comes back. Without preempt on R1, which router is active? = r2

## Stateful Switchover and NSF

### Two supervisors, one switch

A modular switch or router can have two **route processors** or **supervisor engines**. One is active, the other is standby. What happens when the active one fails depends on the redundancy mode:

- **RPR** (Route Processor Redundancy): the standby is only partly booted. A failover takes minutes and all traffic stops.
- **RPR+**: the standby is fully booted but doesn't keep state. Faster, but forwarding is still interrupted.
- **SSO** (Stateful Switchover): the standby is fully booted and the active supervisor keeps it **synchronized**: configuration, interface states, the forwarding tables (FIB and adjacencies). After a failover the line cards keep forwarding with the existing tables. Layer 2 traffic is barely affected.

### NSF: keeping routes during the switchover

SSO keeps the **forwarding** tables, but the routing protocols on the new active supervisor have to restart, and neighbours would normally see the sessions drop and remove the routes. **NSF (Nonstop Forwarding)** solves that: the restarting router keeps forwarding with the old FIB while it rebuilds its routing information, and **NSF-aware** neighbours (graceful restart) keep their routes through it instead of tearing them down.

SSO and NSF are used together (**SSO/NSF**). A related feature, **NSR (Nonstop Routing)**, synchronizes the routing protocol state itself to the standby so the neighbours don't need to help.

The same ideas apply to stacks: in a StackWise stack, the standby switch takes over with SSO if the active switch fails.

? [l12-sso] Which redundancy mode keeps the standby supervisor fully synchronized so forwarding continues during a failover? = sso | stateful switchover

? [l12-nsf] What does NSF add to SSO?
( ) It synchronizes the configuration
(x) It keeps packets forwarding on the old FIB while routing protocols restart, with help from NSF-aware neighbours
( ) It replaces spanning tree
( ) It load-balances between supervisors

## Summary

### What to remember

- High availability means removing single points of failure through **redundancy** (links, devices, power, supervisors, paths) plus protocols that switch over quickly.
- **StackWise** and **StackWise Virtual** make several switches one logical switch, allowing **multichassis EtherChannel** with no blocked links and no FHRP.
- **HSRP** (Cisco, active/standby, preempt off by default), **VRRP** (standard, master/backup, preempt on by default) and **GLBP** (Cisco, load balancing with AVG and AVFs) protect the default gateway.
- **SSO** keeps a standby supervisor synchronized so forwarding continues after a failover; **NSF** keeps routes in place while the routing protocols restart.

---
key: 13.5
title: Storm Control and IPv6 RA Guard
description: Limit broadcast, multicast and unknown unicast floods with storm control, and stop rogue IPv6 router advertisements with RA Guard - the two Layer 2 protections that complete port security, DHCP snooping and DAI.
lab: none
labTasks: all
objectives: 4.7, 4.7.c, 4.7.d
---

## Storm Control

### When one port floods the network

A switch floods **broadcasts**, **multicasts** and **unknown unicasts** out of every port in the VLAN. Normally that's a small share of the traffic. But a looped cable, a faulty network card or malware can send them nonstop, and every device in the VLAN has to process each one. That's a **broadcast storm**: links fill up, CPUs spike, and the whole VLAN slows to a crawl.

**Storm control** watches each port's traffic of each kind over one-second intervals. When it passes a **rising threshold**, the switch drops the excess (or shuts the port), until the traffic falls below the **falling threshold**:

```cli
SW1(config)# interface fa0/10
SW1(config-if)# storm-control broadcast level 20.00 10.00
SW1(config-if)# storm-control multicast level 30.00
SW1(config-if)# storm-control action trap
```

- `level 20.00 10.00`: suppress broadcasts above **20%** of the port's bandwidth, and allow them again when they fall below **10%**. You can also give a rate: `level bps 1m` or `level pps 2k`.
- With no `action`, the switch just **drops** the excess. `action shutdown` err-disables the port instead; `action trap` also sends an SNMP trap.

```cli
SW1# show storm-control fa0/10 broadcast
Interface  Filter State   Upper        Lower        Current
---------  -------------  -----------  -----------  ----------
Fa0/10     Forwarding          20.00%       10.00%      0.31%
```

**Filter State** shows **Forwarding** normally, **Blocking** while it's suppressing traffic, and **Shutdown** after a shutdown action.

? [l135-what] Which three kinds of traffic can storm control limit?
( ) TCP, UDP and ICMP
(x) Broadcast, multicast and unknown unicast
( ) Voice, video and data
( ) Inbound, outbound and transit

? [l135-shutdown] Which storm-control action err-disables the port when the threshold is crossed? = shutdown | storm-control action shutdown

? [l135-default] With storm-control broadcast level 20.00 configured and no action, what does the switch do when broadcasts reach 25% of the link?
( ) It shuts down the port
(x) It drops the broadcasts above the threshold until the level falls
( ) It sends an SNMP trap only
( ) It moves the port to a quarantine VLAN

## IPv6 RA Guard

### The rogue router problem

IPv6 hosts learn their **default gateway** and often their address prefix from **Router Advertisements** (RAs), ICMPv6 messages sent by routers to FF02::1. Any device can send one. A misconfigured home router plugged into a desk port, or an attacker, can advertise itself as the gateway. Hosts then send their traffic to it: a denial of service, or a man-in-the-middle attack. It's the IPv6 version of a rogue DHCP server.

**RA Guard** lets the switch drop RAs on ports where no router should be. You create a **policy** saying what kind of device sits behind the port, and attach it:

```cli
SW1(config)# ipv6 nd raguard policy HOSTS
SW1(config-nd-raguard)# device-role host
SW1(config-nd-raguard)# exit
SW1(config)# interface range fa0/1 - 24
SW1(config-if-range)# ipv6 nd raguard attach-policy HOSTS
```

```cli
SW1(config)# ipv6 nd raguard policy ROUTERS
SW1(config-nd-raguard)# device-role router
SW1(config)# interface gi0/1
SW1(config-if)# ipv6 nd raguard attach-policy ROUTERS
```

Ports with `device-role host` **drop every RA** (and redirect) they receive; ports with `device-role router` accept them. Check it with `show ipv6 nd raguard policy`.

? [l135-ra] What does RA Guard block on ports with the host device role? = router advertisements | ras | ipv6 router advertisements | ra

? [l135-attack] A user plugs a home router into a desk port, and IPv6 hosts in the VLAN start using it as their default gateway. Which feature would have prevented this?
( ) Storm control
( ) DHCP snooping
(x) RA Guard
( ) Port security

## The Layer 2 Security Toolkit

### Putting it together

| Feature | Stops | Main command |
|---|---|---|
| Port security | Unknown MAC addresses, MAC flooding | `switchport port-security` |
| DHCP snooping | Rogue DHCP servers, DHCP starvation | `ip dhcp snooping` |
| Dynamic ARP Inspection | ARP spoofing (man in the middle) | `ip arp inspection vlan 10` |
| Storm control | Broadcast, multicast and unknown unicast floods | `storm-control broadcast level 20` |
| RA Guard | Rogue IPv6 router advertisements | `ipv6 nd raguard attach-policy` |

All five are **per port** at the access layer, and all five treat uplinks to other switches and routers differently from ports to users: **trusted** ports for DHCP snooping and DAI, `device-role router` for RA Guard, and usually no port security or tighter storm limits on uplinks.

## Lesson Summary

### What to remember

- **Storm control** limits **broadcast**, **multicast** and **unknown unicast** traffic per port, as a percentage, bps or pps, with rising and falling thresholds.
- Default action **drops** the excess; `storm-control action shutdown` err-disables; `action trap` sends SNMP traps. Verify with `show storm-control`.
- **RA Guard** drops IPv6 **router advertisements** on ports whose policy says `device-role host`; routers' ports use `device-role router`.
- Rogue RAs are the IPv6 equivalent of a **rogue DHCP server**.

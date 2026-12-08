---
key: 4.6
title: Policy-Based Routing
description: Forward packets by source, protocol or application instead of only by destination, using an ACL, a route map and ip policy, and the rules that decide when the policy applies and when normal routing takes over.
lab: pbr-guest
labTasks: all
objectives: 3.2.d
labObjectives:
- Match traffic by source with an extended ACL
- Build a route map that sets the next hop
- Apply the policy to the interface where traffic arrives
- Verify the forwarding path with traceroute and show route-map
---

## Why Policy-Based Routing

### Routing by more than the destination

Every routing protocol, and the routing table itself, decides on **one thing: the destination address**. Sometimes that isn't enough:

- Guest Wi-Fi traffic should use the cheap internet link, staff traffic the expensive one.
- Backups should take the high-bandwidth, high-latency path; voice the low-latency one.
- Traffic from one department must pass through a firewall or a WAN optimiser first.

**Policy-based routing (PBR)** forwards packets based on what an ACL can match: **source** address, destination, protocol, ports. It **overrides** the routing table for the packets it matches and leaves everything else alone.

? [l46-why] What can PBR do that a routing protocol can't?
( ) Learn routes from neighbours
(x) Forward packets based on their source address or application, not just the destination
( ) Summarize routes
( ) Replace the routing table completely

## How PBR Works

### ACL, route map, interface

```cli
R1(config)# ip access-list extended GUESTS
R1(config-ext-nacl)# permit ip 192.168.20.0 0.0.0.255 any
R1(config-ext-nacl)# exit
R1(config)# route-map GUEST-PBR permit 10
R1(config-route-map)# match ip address GUESTS
R1(config-route-map)# set ip next-hop 10.0.13.2
R1(config-route-map)# exit
R1(config)# interface gigabitethernet0/0.20
R1(config-subif)# ip policy route-map GUEST-PBR
```

The rules:

- PBR applies to packets **arriving** on the interface with ip policy. Apply it on the **ingress** interface (the LAN side), not the exit. Packets the router **originates itself** (pings from the router) need ip local policy route-map instead.
- **permit entry and the ACL permits the packet:** the set clauses decide where it goes.
- **deny entry, an ACL deny, or no match:** the packet isn't dropped. It is **routed normally** with the routing table.
- **set ip next-hop:** the next hop should be directly connected. If it isn't usable (interface down, not on a connected subnet), the packet is routed normally. set ip next-hop verify-availability adds tracking.
- **set ip default next-hop:** used only if the routing table has **no explicit route** for the destination (only a default or nothing); otherwise the table wins.
- PBR is processed in CEF (and in hardware on Catalyst switches), so it doesn't slow forwarding.

? [l46-ingress] On which interface do you apply ip policy route-map?
(x) The interface where the traffic to policy-route arrives
( ) The interface the traffic should leave through
( ) A loopback interface
( ) Every interface

? [l46-nomatch] A packet doesn't match any permit entry of the PBR route map. What happens to it?
( ) It is dropped
(x) It is forwarded normally using the routing table
( ) It is sent to Null0
( ) It is sent to the set ip next-hop anyway

### Things to watch

- **Asymmetric routing:** PBR only changes one direction. Return traffic follows the routing table of the routers on the way back, which can break stateful firewalls in the path.
- **No failover by default:** if the next hop stays up but the path beyond it fails, PBR keeps sending traffic there. IP SLA tracking with set ip next-hop verify-availability addresses this.
- **Traffic you didn't mean to catch:** an ACL with permit ip *source* any also catches guest traffic to internal servers. Add deny lines first for destinations that should follow the routing table.

## The Lab

### Staff and guests

R1 routes VLAN 10 (staff, 192.168.10.0/24) on G0/0.10 and VLAN 20 (guests, 192.168.20.0/24) on G0/0.20. OSPF sends everything for the internet server 203.0.113.1 (on R4) over the fast link to R2 (10.0.12.2), because the backup link to R3 (10.0.13.2) has an OSPF cost of 100. Guest traffic must use the R3 link.

```cli
C:\> tracert 203.0.113.1
  1    <1 ms    <1 ms    <1 ms  192.168.20.1
  2    <1 ms    <1 ms    <1 ms  10.0.12.2
  3    <1 ms    <1 ms    <1 ms  203.0.113.1
```

### Build it

Create the ACL:

[task 1]

Then the route map:

[task 2]

Apply it on G0/0.20, where guest packets arrive. Applying it on G0/2 (the exit) would do nothing: guest packets never arrive on that interface.

[task 3]

### Verify

```cli
C:\> tracert 203.0.113.1
  1    <1 ms    <1 ms    <1 ms  192.168.20.1
  2    <1 ms    <1 ms    <1 ms  10.0.13.2
  3    <1 ms    <1 ms    <1 ms  203.0.113.1

R1# show ip policy
Interface      Route map
Gi0/0.20       GUEST-PBR
R1# show route-map GUEST-PBR
route-map GUEST-PBR, permit, sequence 10
  Match clauses:
    ip address (access-lists): GUESTS
  Set clauses:
    ip next-hop 10.0.13.2
  Policy routing matches: 4 packets, 240 bytes
```

The routing table hasn't changed: show ip route still sends 203.0.113.0 via 10.0.12.2, and a tracert from PC1 (staff) still goes that way. Only guest packets are policy-routed. Run debug ip policy on a real router to see every decision as it happens.

[task 4]

### Save

Save R1's configuration so the policy survives a reload.

[task 5]

## Summary

### What to remember

- PBR forwards matched packets by policy (source, protocol, ports) instead of the routing table: **ACL → route map (match ip address, set ip next-hop) → ip policy route-map** on the **ingress** interface.
- Permit and matched: policy applied. Deny or no match: routed normally (not dropped).
- set ip next-hop overrides the table; set ip default next-hop is used only when there's no explicit route.
- Locally generated traffic needs ip local policy. Watch for asymmetric routing and the lack of failover without tracking.
- Verify with show ip policy, show route-map (match counters) and traceroute.

---
key: 4.2
title: Configuring and Troubleshooting eBGP
description: Build eBGP sessions between directly connected neighbours, advertise networks with the network command, read show ip bgp summary and show ip bgp, and fix the two most common faults.
lab: ebgp-peering
labTasks: all
objectives: 3.2.c
labObjectives:
- Configure a BGP process, router ID and an eBGP neighbour
- Diagnose a session refused because of a wrong remote AS
- Advertise networks with network ... mask, and understand why it must match the routing table
- Read show ip bgp summary and show ip bgp
- Verify end-to-end reachability over two autonomous systems
---

## The Basic Configuration

### Three commands

```cli
R1(config)# router bgp 65001
R1(config-router)# bgp router-id 1.1.1.1
R1(config-router)# neighbor 10.0.12.2 remote-as 65002
R1(config-router)# network 192.168.1.0 mask 255.255.255.0
```

- router bgp *asn*: a router runs **one** BGP process, in its own AS.
- bgp router-id: like OSPF, BGP picks the highest loopback (or interface) address if you don't set one. Set it by hand.
- neighbor *ip* remote-as *asn*: the neighbour's address and **its** AS. A different AS from yours makes it eBGP; the same AS makes it iBGP.
- The neighbour must configure your address with **your** AS too. For eBGP the address is normally the directly connected interface address.

> Note: To peer between loopbacks (common for iBGP, sometimes for eBGP over two parallel links), add neighbor *x* update-source loopback0, and for eBGP also neighbor *x* ebgp-multihop 2 (eBGP packets use TTL 1 by default).

? [l42-remoteas] In neighbor 10.0.12.2 remote-as 65002, whose AS is 65002?
( ) The local router's
(x) The neighbour's
( ) The ISP's upstream provider's
( ) Any AS the neighbour learned routes from

## Advertising Networks

### The network command is not OSPF's

In BGP, network *prefix* mask *mask* **doesn't enable anything on interfaces**. It tells BGP to advertise a prefix that **already exists in the routing table with exactly that prefix and mask**, learned in any way (connected, static, OSPF).

- network 192.168.1.0 mask 255.255.255.0 works if the routing table has 192.168.1.0/24.
- network 192.168.0.0 mask 255.255.0.0 advertises **nothing** if only 192.168.1.0/24 exists, because there's no exact /16 in the table. (A static route to Null0 for the /16 would create one; that is how you advertise an aggregate.)
- Without mask, IOS uses the **classful** mask (/8, /16 or /24).

Routes added with network have origin **i** (IGP). Routes redistributed into BGP have origin **?** (incomplete).

? [l42-exact] Why does network 10.0.0.0 mask 255.0.0.0 advertise nothing on a router that has 10.1.1.0/24 and 10.1.2.0/24?
( ) Because BGP can't advertise private addresses
(x) Because there is no exact 10.0.0.0/8 route in the routing table
( ) Because the mask must be written as a wildcard
( ) Because the network command needs auto-summary

## Verifying

### show ip bgp summary

```cli
R2# show ip bgp summary
BGP router identifier 2.2.2.2, local AS number 65002
BGP table version is 3, main routing table version 3
2 network entries using 496 bytes of memory
2 path entries using 272 bytes of memory

Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd
10.0.12.1       4        65001      13      12        3    0    0 00:05:27        1
10.0.23.2       4        65003      13      12        3    0    0 00:02:51        1
```

A **number** in the last column means Established, with that many prefixes received. A word (Idle, Active) means no session.

### show ip bgp

```cli
R1# show ip bgp
BGP table version is 3, local router ID is 1.1.1.1
Status codes: s suppressed, d damped, h history, * valid, > best, i - internal,
Origin codes: i - IGP, e - EGP, ? - incomplete

     Network          Next Hop            Metric LocPrf Weight Path
 *>  192.168.1.0      0.0.0.0                  0         32768 i
 *>  192.168.3.0      10.0.12.2                              0 65002 65003 i
```

- `*` valid, `>` best (installed in the routing table), and an `i` right after them means learned over iBGP.
- **Next Hop 0.0.0.0**: this router originated the network. Locally originated routes get **weight 32768**.
- **Path**: the AS_PATH, nearest AS first, then the **origin** code. 65002 65003 i means "from AS 65002, which got it from AS 65003, where it was injected with a network statement".

The best routes appear in the routing table as **B**:

```cli
R1# show ip route bgp
B     192.168.3.0/24 [20/0] via 10.0.12.2, 00:00:53
```

? [l42-best] In show ip bgp, which symbol marks the best path? = >

## Troubleshooting Sessions

### When it stays Idle or Active

- **Wrong remote-as:** the OPEN message carries the real AS, the router compares it with its remote-as and sends a NOTIFICATION: %BGP-3-NOTIFICATION: sent to neighbor x 2/2 (peer in wrong AS). The session never comes up.
- **Wrong neighbour address** or no IP reachability (ping it): the TCP connection can't open, and the state cycles through Active and Idle.
- **Only one side configured:** the other side refuses the TCP connection.
- **Peering from a loopback** without update-source (and ebgp-multihop for eBGP): the source address doesn't match what the neighbour expects.
- **ACL or firewall** blocking TCP 179.

### When it is up but routes are missing

- network statement doesn't match a routing-table entry exactly.
- An inbound or outbound filter (prefix list, route map) drops the route.
- iBGP: the next hop isn't reachable inside the AS (next-hop-self), or iBGP split horizon.

> Note: After changing a policy on a live session, IOS doesn't reprocess routes it already has. clear ip bgp * soft (or soft in / soft out) re-applies policies without dropping the session. A plain clear ip bgp * resets every session, which is disruptive on a production router.

## The Lab

### Three autonomous systems

R1 (AS 65001) is a customer with LAN 192.168.1.0/24. R2 (AS 65002) is its ISP. R3 (AS 65003) is another customer, LAN 192.168.3.0/24. R2 and R3 were configured last week; R1 has no BGP yet.

### Peer R1 with its ISP

Configure router bgp 65001 on R1 with the router ID and neighbour shown at the top of the lesson. R2 already has neighbor 10.0.12.1 remote-as 65001, so the session comes up right away: %BGP-5-ADJCHANGE: neighbor 10.0.12.2 Up.

[task 1]

### The R2–R3 session

R2 keeps logging:

```cli
%BGP-3-NOTIFICATION: sent to neighbor 10.0.23.2 passive 2/2 (peer in wrong AS) 2 bytes FDEB
```

The 2 bytes are the AS that R3 actually sent: hex FDEB is 65003. R2 is configured with remote-as 65030. Fix it with neighbor 10.0.23.2 remote-as 65003 under router bgp 65002.

[task 2]

### Advertise the LANs

Add network 192.168.1.0 mask 255.255.255.0 on R1. On R3, show running-config shows network 192.168.0.0 mask 255.255.0.0: there's no 192.168.0.0/16 in R3's routing table, so BGP advertises nothing. Replace it with the /24.

[task 3]

### Read the table

[task 4]

### Test

[task 5]

## Summary

### What to remember

- router bgp *asn*, bgp router-id, neighbor *ip* remote-as *their-asn*; both sides must agree.
- The BGP network command advertises a prefix that is **already in the routing table with exactly that mask**.
- show ip bgp summary: a prefix count means Established. show ip bgp: `*>` is the best path, 0.0.0.0 next hop is local, the Path column is the AS_PATH plus origin.
- Wrong remote-as gives a NOTIFICATION "peer in wrong AS"; use clear ip bgp * soft after policy changes.

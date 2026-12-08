---
key: 4.4
title: Prefix Lists and Route Maps
description: The two policy tools behind BGP filtering, path manipulation and policy-based routing, how their entries are evaluated, and the implicit deny that catches everyone once.
lab: none
objectives: 3.2.c, 3.2.d
---

## Prefix Lists, a Quick Recap

### Matching routes

You met prefix lists in the OSPF filtering lesson. They match a route's **network and prefix length**:

```cli
ip prefix-list CUSTOMER seq 5 permit 192.168.1.0/24
ip prefix-list SMALL seq 5 permit 10.0.0.0/8 ge 24 le 28
ip prefix-list ANY seq 5 permit 0.0.0.0/0 le 32
ip prefix-list DEFAULT-ONLY seq 5 permit 0.0.0.0/0
```

- Checked in sequence order, first match wins, **implicit deny** at the end.
- No ge/le: exact length. ge/le: a range of lengths inside the network.
- 0.0.0.0/0 alone matches only the default route; 0.0.0.0/0 le 32 matches everything.

Applied directly to a BGP neighbour, a prefix list filters updates:

```cli
R1(config-router)# neighbor 10.0.12.2 prefix-list CUSTOMER out
```

That is the standard safety net on an enterprise edge: advertise only your own prefixes, so you never become a transit AS between your two ISPs by mistake.

? [l44-default] Which prefix list entry matches only the default route?
(x) permit 0.0.0.0/0
( ) permit 0.0.0.0/0 le 32
( ) permit 0.0.0.0/32
( ) permit 0.0.0.0/0 ge 1

## Route Maps

### If-then statements with sequence numbers

A **route map** is a list of entries, each with a sequence number, an action, optional **match** clauses and optional **set** clauses:

```cli
route-map ISP1-IN permit 10
 match ip address prefix-list NET-198
 set weight 200
route-map ISP1-IN permit 20
```

How a route (or a packet, for PBR) is processed:

- Entries are checked from the lowest sequence number up. The first entry whose match clauses all succeed is used; the rest are ignored.
- **permit entry:** the route is accepted and the set clauses are applied.
- **deny entry:** the route is rejected (for PBR: routed normally, not policy-routed).
- An entry **with no match clause matches everything**. ISP1-IN 20 above is the "accept everything else unchanged" line.
- **No entry matches: implicit deny.** A route map that only sets weight on one prefix silently drops every other route from that neighbour unless there's a catch-all permit entry.

### Match logic

- Several values in **one** match command are **OR**: match ip address prefix-list A B matches if A **or** B matches.
- Several **different** match commands in one entry are **AND**: match ip address prefix-list A plus match as-path 10 must both match.

### Common match and set clauses

- match ip address *acl*: an ACL (for PBR, it matches packets; for routes, the network).
- match ip address prefix-list *name*: a prefix list.
- set weight *n*, set local-preference *n*, set metric *n* (MED), set as-path prepend *asn asn*: BGP attributes.
- set ip next-hop *address*: the next hop for policy-based routing.

### Applying route maps

- BGP: neighbor *x* route-map *name* **in** (routes received) or **out** (routes sent).
- Redistribution: redistribute ospf 1 route-map *name*.
- PBR: ip policy route-map *name* on an interface.

? [l44-implicit] A route map has a single entry, permit 10, matching prefix list A and setting local preference 200. It is applied inbound. What happens to routes that aren't in prefix list A?
( ) They are accepted with local preference 100
(x) They are dropped by the implicit deny
( ) They are accepted with local preference 200
( ) They are sent back to the neighbour

? [l44-nomatch] What does a route-map entry with no match clause match? = everything | all routes

? [l44-or] An entry has match ip address prefix-list A B. When does it match?
(x) When the route matches A or B
( ) Only when the route matches both A and B
( ) Never, only one list is allowed
( ) When the route matches neither

## Verifying

```cli
R1# show route-map ISP1-IN
route-map ISP1-IN, permit, sequence 10
  Match clauses:
    ip address prefix-lists: NET-198
  Set clauses:
    weight 200
  Policy routing matches: 0 packets, 0 bytes
route-map ISP1-IN, permit, sequence 20
  Match clauses:
  Set clauses:
  Policy routing matches: 0 packets, 0 bytes
R1# show ip prefix-list NET-198
ip prefix-list NET-198: 1 entries
   seq 5 permit 198.51.100.0/24
```

The policy routing counters only count packets handled by PBR; BGP route maps leave them at 0.

## Summary

### What to remember

- Prefix lists match network **and** length (ge/le); first match wins; implicit deny.
- Route maps: entries in sequence order; first full match wins; permit applies the sets, deny rejects; **no match clause = match all**; **implicit deny** at the end.
- Values in one match = OR; separate match statements = AND.
- Applied to BGP neighbours (in/out), redistribution, and PBR (ip policy route-map).

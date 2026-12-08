---
key: 3.5
title: OSPF Summarization and Filtering
description: Summarize an area on its ABR with area range, then compare the two ways to filter OSPF routes, type-3 filtering on the ABR and a distribute list on one router, using prefix lists.
lab: ospf-summarization
labTasks: all
objectives: 3.2.b
labObjectives:
- Summarize four subnets into one /22 on the area border router
- Recognise the Null0 discard route an ABR installs for a summary
- Write a prefix list with deny and permit entries, ge and le
- Stop a network leaving its area with area filter-list
- Keep a route out of one router's table with distribute-list, and compare the LSDB
---

## Where OSPF Can Summarize

### Only at area and AS borders

Inside an area every router must have the same LSDB, so OSPF **can't summarize inside an area**. It can only summarize where information leaves one LSDB for another:

- On an **ABR**, for routes leaving an area as type 3 LSAs: area *id* range *network mask*.
- On an **ASBR**, for external routes (type 5/7): summary-address *network mask*.

Summarizing on an ABR has two benefits: other areas hold one route instead of many, and a link flapping inside the summarized range no longer changes anything outside the area, as long as at least one part of the range is still up.

### What area range does

```cli
R2(config)# router ospf 1
R2(config-router)# area 1 range 172.16.0.0 255.255.252.0
```

- The area number is the area the **component routes are in** (area 1 here), not the area they are sent to.
- R2 stops sending the individual type 3 LSAs for networks inside 172.16.0.0/22 and sends **one** type 3 for the /22 instead, into every other area.
- The summary exists only while at least one component route exists in area 1.
- The summary gets one cost, calculated from the costs of the routes it contains.
- area 1 range ... **not-advertise** does the opposite: the networks in the range are hidden and nothing is sent (a crude filter).

? [l35-where] On which router type can you summarize inter-area OSPF routes with area range?
( ) Any internal router
(x) An ABR
( ) An ASBR only
( ) The DR

? [l35-area] On an ABR in areas 0 and 1, you summarize networks that are inside area 1. Which command is right?
(x) area 1 range 172.16.0.0 255.255.252.0
( ) area 0 range 172.16.0.0 255.255.252.0
( ) summary-address 172.16.0.0 255.255.252.0
( ) network 172.16.0.0 0.0.3.255 area 0

### The discard route

The ABR installs the summary in its own routing table, pointing at **Null0**:

```cli
R2# show ip route ospf
      172.16.0.0/16 is variably subnetted, 6 subnets, 2 masks
O        172.16.0.0/22 is a summary, 00:02:25, Null0
O        172.16.0.0/24 [110/2] via 10.0.12.1, 00:02:39, GigabitEthernet0/0/0
O        172.16.1.0/24 [110/2] via 10.0.12.1, 00:02:39, GigabitEthernet0/0/0
```

Other routers send traffic for anything in 172.16.0.0/22 to R2. If a part doesn't exist (say 172.16.3.0/24 is down), R2 drops the packet on the discard route instead of sending it back along its default route, which would loop.

? [l35-null] Why does an ABR install a summary route pointing to Null0?
( ) To advertise the summary to other areas
(x) To drop traffic for parts of the summary that don't exist instead of looping it
( ) To tell neighbours the summary is down
( ) Null0 is the ABR's loopback

## Prefix Lists

### Matching prefixes and lengths

OSPF and BGP filters usually use **prefix lists**. Unlike an ACL, a prefix list matches the **prefix length** as well as the network bits.

```cli
ip prefix-list NO-LAB seq 5 deny 172.16.99.0/24
ip prefix-list NO-LAB seq 10 permit 0.0.0.0/0 le 32
```

- Entries are checked in sequence order; the first match wins.
- **No ge/le:** the prefix must match exactly (172.16.99.0/24 matches only that /24).
- **le** *n*: lengths from the entry's length up to *n*. **ge** *n*: from *n* up to 32. Both: between ge and le.
- **0.0.0.0/0 le 32** matches every possible route; it's the usual "permit everything else" line.
- Every prefix list ends with an **implicit deny**, so a list with only deny lines blocks everything.

? [l35-le] Which entry matches every route from 10.0.0.0/8 with a prefix length of /24 or shorter?
( ) 10.0.0.0/8
(x) 10.0.0.0/8 le 24
( ) 10.0.0.0/8 ge 24
( ) 10.0.0.0/24 le 8

? [l35-implicit] A prefix list has only the line deny 172.16.99.0/24. What happens to 192.168.1.0/24? = denied | it is denied

## Two Kinds of OSPF Filtering

### Type 3 filtering on the ABR

area *id* filter-list prefix *name* **in | out** filters type 3 LSAs on the ABR:

- **out**: networks leaving the area *id* are filtered.
- **in**: networks entering area *id* are filtered.

The filtered networks never reach other areas' LSDBs, so no router there can route to them.

### distribute-list in on one router

distribute-list prefix *name* **in** under router ospf filters what **this router** puts in its own routing table. It can't stop LSA flooding (that would break the identical-LSDB rule), so the LSAs stay in the database and every other router still installs the route.

? [l35-dist] A distribute-list in on R4 denies 1.1.1.1/32. What still contains information about 1.1.1.1/32 on R4?
( ) The routing table
(x) The OSPF database
( ) Nothing at all
( ) The ARP table

## The Lab

### The network

The same four-router chain as the last lab, now healthy. R1 (area 1) has four loopbacks in 172.16.0.0/22, set to point-to-point so they are advertised as /24s, plus a lab network 172.16.99.0/24. R2 is the area 1/area 0 ABR and R3 the area 0/area 2 ABR; R4 is in area 2.

### Summarize

On R3, show ip route ospf lists the four /24s separately. Summarize them on R2, then check R3 again: one O IA 172.16.0.0/22, and R2 has its Null0 discard route.

[task 1]

### Keep the lab network in area 1

Build NO-LAB on R2 as shown above and apply it to routes **leaving** area 1:

```cli
R2(config)# router ospf 1
R2(config-router)# area 1 filter-list prefix NO-LAB out
```

R3 and R4 lose 172.16.99.0/24. R2 keeps it: R2 is in area 1, and the filter only works on type 3 LSAs.

[task 2]

### Filter one route on one router

R4 must not route to R1's management loopback, 1.1.1.1/32:

```cli
R4(config)# ip prefix-list NO-R1-MGMT seq 5 deny 1.1.1.1/32
R4(config)# ip prefix-list NO-R1-MGMT seq 10 permit 0.0.0.0/0 le 32
R4(config)# router ospf 1
R4(config-router)# distribute-list prefix NO-R1-MGMT in
```

[task 3]

### Compare the database and the table

```cli
R4# show ip ospf database summary

                Summary Net Link States (Area 2)

Link ID         ADV Router      Age         Seq#       Checksum
1.1.1.1         3.3.3.3         487         0x80000004 0x006161
2.2.2.2         3.3.3.3         1447        0x80000004 0x006262
172.16.0.0      3.3.3.3         1124        0x80000004 0x006060
192.168.1.0     3.3.3.3         1124        0x80000004 0x006160
```

The LSA for 1.1.1.1 is still in R4's database, but the route isn't in show ip route ospf. There is no LSA for 172.16.99.0: that one was filtered at the ABR. Then ping PC1 and 172.16.2.1 from PC4.

[task 4]

### Save

[task 5]

## Summary

### What to remember

- OSPF summarizes only on **ABRs** (area range, for type 3) and **ASBRs** (summary-address, for externals). The area in area range is the area the networks are in.
- The ABR installs a **Null0 discard route** for each active summary.
- Prefix lists match the network and the length; ge/le give a length range; **0.0.0.0/0 le 32** matches everything; implicit deny at the end.
- **area filter-list** filters type 3 LSAs on an ABR, for all routers in other areas. **distribute-list in** filters only that router's routing table; the LSDB is unchanged.

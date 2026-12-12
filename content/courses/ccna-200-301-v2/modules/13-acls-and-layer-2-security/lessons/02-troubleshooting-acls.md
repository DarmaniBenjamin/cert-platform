---
key: 13.2
title: Troubleshooting Access Control Lists
description: Find ACL faults with the match counters and show ip interface - lines in the wrong order, the implicit deny, the wrong direction or interface, wrong wildcards - and fix numbered and named ACLs by sequence number.
lab: ts-acl
labTasks: all
objectives: 4.6
labObjectives:
- Read the ACLs, their counters and where they are applied
- Fix an extended ACL line that blocks the wrong host
- Fix a standard ACL that ends with only the implicit deny
- Verify the security policy from both PCs
---

## How ACLs Go Wrong

### Top-down, first match, implicit deny

An ACL is checked **from the top**. The **first** line that matches decides, and nothing below it is read. If no line matches, the invisible **deny any** at the end drops the packet. Almost every ACL fault comes from one of these:

- **Order**: a broad line above a specific one. `permit ip any any` at line 10 makes a `deny` at line 20 useless.
- **Implicit deny**: an ACL with only `deny` lines blocks **everything**, because nothing is ever permitted.
- **Wrong wildcard**: `0.0.0.255` matches a /24; `0.0.255.255` matches a /16. `host 10.1.1.5` is the same as `10.1.1.5 0.0.0.0`.
- **Wrong direction or interface**: `in` filters packets **arriving** on the interface, `out` filters packets **leaving** it. An ACL applied inbound on the server side sees the users' traffic as it leaves, which is the wrong place.
- **Wrong placement**: standard ACLs only check the **source**, so they go **close to the destination**; extended ACLs go **close to the source**.
- **Wrong protocol or port**: `deny tcp ... eq 80` doesn't stop HTTPS on 443; `deny tcp` doesn't stop ICMP pings.

? [l132-order] An ACL has 10 permit ip any any, then 20 deny ip host 10.1.1.5 any. What happens to traffic from 10.1.1.5?
(x) It's permitted by line 10
( ) It's denied by line 20
( ) It's denied by the implicit deny
( ) The router rejects the ACL

## Finding the Fault

### Counters and placement

`show access-lists` shows every line with a **match counter**. Generate the traffic, look again, and see which line it hit. A line whose counter never rises isn't matching what you think it matches.

```cli
R1# show access-lists
Standard IP access list 5
    10 deny   192.168.1.66 (12 matches)
Extended IP access list 110
    10 deny ip 192.168.1.0 0.0.0.255 host 192.168.2.100 (8 matches)
    20 permit ip any any (4 matches)
```

Then check **where** each ACL is applied and in which **direction**:

```cli
R1# show ip interface g0/1 | include access list
  Outgoing access list is 5
  Inbound  access list is not set
```

Standard ACL 5 has only a deny, so the implicit deny drops everyone else leaving G0/1. And extended ACL 110's wildcard matches the whole 192.168.1.0/24 LAN when the policy only meant PC2, 192.168.1.12.

? [l132-direction] Which command shows which ACLs are applied to an interface, and in which direction? = show ip interface | show ip interface g0/1 | sh ip int

### Editing by sequence number

You don't have to delete an ACL to fix one line. In ACL configuration mode (named ACLs, or numbered ones opened with `ip access-list extended 110`), remove a line by its number and insert a new one in the gap:

```cli
R1(config)# ip access-list extended 110
R1(config-ext-nacl)# no 10
R1(config-ext-nacl)# 10 deny ip host 192.168.1.12 host 192.168.2.100
R1(config-ext-nacl)# 15 permit icmp any any echo-reply
```

New lines added without a number go to the **end**, just before the implicit deny. `ip access-list resequence 110 10 10` renumbers the lines in steps of 10 to make room.

? [l132-only-deny] A standard ACL contains only deny 192.168.1.66 and is applied outbound towards the servers. What is its effect?
( ) Only 192.168.1.66 is blocked
(x) Every host is blocked
( ) Nothing is blocked, because there's no permit
( ) Only traffic to 192.168.1.66 is blocked

## Fix the Server ACLs

### Read first

In this lesson's lab, the policy says PC2 must not reach the file server, everyone else must, and the old contractor laptop 192.168.1.66 must never reach the server LAN. Since the ACLs went in, nobody reaches the server. Ping the server from PC1, then read the counters and where each ACL is applied.

[task 1]

### Fix each ACL

The extended ACL blocks the whole LAN instead of one PC. Fix the line by its sequence number.

[task 2]

The standard ACL denies the laptop, and then the implicit deny drops everyone else.

[task 3]

### Verify

Ping the file server from PC1 (it should work) and from PC2 (it should fail).

[task 4]

## Lesson Summary

### What to remember

- ACLs are read **top-down**; the **first match** wins; an **implicit deny any** ends every ACL.
- An ACL with only deny lines blocks **everything**.
- `show access-lists` counters show which line traffic hits; `show ip interface` shows where and which **direction** each ACL is applied.
- Standard ACLs near the **destination**, extended ACLs near the **source**.
- Fix lines by **sequence number** in ACL mode; unnumbered new lines go to the end.

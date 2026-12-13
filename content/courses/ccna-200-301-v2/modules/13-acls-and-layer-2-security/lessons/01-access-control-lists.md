---
key: 13.1
title: Access Control Lists
description: How routers filter traffic with standard and extended ACLs, wildcard masks, the implicit deny, and where to place each kind of ACL.
lab: acl-security
labTasks: all
objectives: 4.6
labObjectives:
- Address a router that connects staff, server and guest networks
- Protect the server LAN with a standard ACL placed near the destination
- Stop guests pinging staff with a named extended ACL placed near the source
- Verify the policy with pings and show access-lists
---

## What an ACL Does

### A list of permit and deny rules

An **access control list (ACL)** is an ordered list of rules on a router. Each rule (an **access control entry**, ACE) says **permit** or **deny** for packets that match it. When an ACL is applied to an interface, the router checks every packet against the list:

- From **top to bottom**, one entry at a time.
- It stops at the **first match** and does what that entry says. Later entries are never checked.
- If nothing matches, the packet hits the invisible **implicit deny any** at the end and is dropped.

So order matters, and every ACL needs at least one permit, or it blocks everything.

![An ACL checked top to bottom, first match wins, ending with the implicit deny](media/ccna-acl-processing.svg)

? [l131-first] When a packet matches the second entry of an ACL, what happens to the entries after it?
( ) They are checked too, and the last match wins
(x) They are ignored; the first match decides
( ) The router asks the next ACL
( ) The packet is logged and dropped

? [l131-implicit] What is the invisible last line of every ACL? = deny any | implicit deny | implicit deny any

## Wildcard Masks

### Zeros must match, ones don't care

ACLs match addresses with a **wildcard mask**. It looks like an inverted subnet mask:

- A **0** bit means "this bit must match".
- A **1** bit means "ignore this bit".

To match the subnet 192.168.10.0/24, use wildcard **0.0.0.255** (the inverse of 255.255.255.0). For a /26 (255.255.255.192), the wildcard is 0.0.0.63. A quick way: subtract the subnet mask from 255.255.255.255.

Two shortcuts:

- `host 192.168.20.100` = `192.168.20.100 0.0.0.0` (one exact address).
- `any` = `0.0.0.0 255.255.255.255` (every address).

![A wildcard mask in binary: zeros must match, ones are ignored](media/ccna-wildcard.svg)

? [l131-wild24] What wildcard mask matches a whole /24 subnet? = 0.0.0.255

? [l131-wild26] What wildcard mask matches the subnet 10.1.1.64/26? = 0.0.0.63

? [l131-host] Which keyword matches exactly one IP address? = host

## Standard and Extended ACLs

### Standard: source address only

A **standard ACL** (numbers **1–99** and 1300–1999) can only check the **source IP address**:

```cli
R1(config)# access-list 10 permit 192.168.10.0 0.0.0.255
```

Because it can't tell where the packet is going, place a standard ACL **as close to the destination as possible**, or it will block the source from everything.

### Extended: source, destination, protocol and port

An **extended ACL** (numbers **100–199** and 2000–2699) can match the protocol (ip, tcp, udp, icmp), source, destination and port numbers:

```cli
R1(config)# access-list 110 deny tcp 172.16.0.0 0.0.0.255 host 192.168.20.100 eq 22
R1(config)# access-list 110 permit ip any any
```

That blocks SSH from the guest network to the server and allows everything else. Because it's precise, place an extended ACL **as close to the source as possible**, so unwanted traffic is dropped before it crosses the network.

? [l131-std-place] Where should a standard ACL be placed?
(x) As close to the destination as possible
( ) As close to the source as possible
( ) On every interface
( ) Only on the WAN link

? [l131-ext-range] Which number range is used by numbered extended IPv4 ACLs?
( ) 1 to 99
(x) 100 to 199
( ) 200 to 299
( ) 1000 to 1099

### Named ACLs

Instead of a number, you can give an ACL a **name** and edit it line by line:

```cli
R1(config)# ip access-list extended GUEST-IN
R1(config-ext-nacl)# deny icmp 172.16.0.0 0.0.0.255 192.168.10.0 0.0.0.255
R1(config-ext-nacl)# permit ip any any
```

Each line gets a **sequence number** (10, 20, 30…). You can insert a new line between two others (`15 deny …`) or remove one (`no 20`) without retyping the whole list.

## Applying and Verifying

### One ACL per interface, per direction, per protocol

An ACL does nothing until you apply it to an interface, **in** (packets arriving) or **out** (packets leaving):

```cli
R1(config)# interface g0/1
R1(config-if)# ip access-group 10 out
```

Each interface can have at most **one ACL per direction per protocol** (one IPv4 in, one IPv4 out). Traffic the router itself sends is not filtered by outbound ACLs.

In the lab, R1 joins three networks: STAFF (192.168.10.0/24 on G0/0), SERVERS (192.168.20.0/24 on G0/1) and GUEST (172.16.0.0/24 on G0/2). Start by addressing the router and proving everything can talk before you filter anything.

[task 1]

[task 2]

Now only staff should reach the servers. A standard ACL that permits the staff subnet, applied **outbound** on the server interface (near the destination):

[task 3]

Guests may still reach the internet and their gateway, but must not ping staff PCs. That needs protocol and destination, so it's an extended ACL, applied **inbound** on the guest interface (near the source):

[task 4]

![Extended ACLs placed near the source and standard ACLs near the destination](media/ccna-acl-placement.svg)

### Checking your work

```cli
R1# show access-lists
Standard IP access list 10
    10 permit 192.168.10.0, wildcard bits 0.0.0.255 (4 matches)
Extended IP access list GUEST-IN
    10 deny icmp 172.16.0.0 0.0.0.255 192.168.10.0 0.0.0.255 (4 matches)
    20 permit ip any any (8 matches)
R1# show ip interface g0/2
  Inbound  access list is GUEST-IN
```

The **match counters** show which lines traffic is hitting, the quickest way to find a rule in the wrong order.

[task 5]

? [l131-apply] Which interface command applies ACL GUEST-IN to packets arriving on the interface? = ip access-group GUEST-IN in

Think about it: GUEST-IN permits a guest ping to the server, so why does it still fail?

```correction Show the answer
Guest ping 172.16.0.10 -> 192.168.20.100
  G0/2 in   GUEST-IN   permit ip any any        passes
  G0/1 out  ACL 10     source not 192.168.10.x  implicit deny, dropped
Every ACL on the path is checked separately.
```

## Lesson Summary

### What to remember

- ACLs are read **top-down**, **first match wins**, and end in an **implicit deny any**.
- Wildcard: 0 = must match, 1 = ignore. /24 → 0.0.0.255, `host` = one address, `any` = all.
- **Standard** (1–99): source only, place **near the destination**.
- **Extended** (100–199): protocol, source, destination, ports, place **near the source**.
- Apply with `ip access-group NAME|NUMBER in|out`; one per interface, direction and protocol.
- Verify with `show access-lists` (match counters) and `show ip interface`.

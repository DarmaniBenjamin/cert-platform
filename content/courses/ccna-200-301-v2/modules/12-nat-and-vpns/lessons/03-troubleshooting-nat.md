---
key: 12.3
title: Troubleshooting NAT and PAT
description: Read show ip nat statistics and translations to find out why NAT isn't translating, then fix reversed inside and outside interfaces, an access list that matches the wrong hosts, and a missing route to the internet.
lab: ts-nat
labTasks: all
objectives: 4.3
labObjectives:
- Read the NAT statistics and the access list before changing anything
- Fix reversed inside and outside interfaces
- Make the NAT access list match the LAN
- Add a default route towards the ISP
- Verify that translations appear and the LAN reaches the internet
---

## What NAT Needs

### Four things, all at once

For PAT to translate a packet from an inside host, **every** one of these must be right:

1. The LAN interface is `ip nat inside` and the internet interface is `ip nat outside`.
2. The **access list** in the NAT rule permits the host's **inside local** address.
3. The NAT rule itself exists: `ip nat inside source list 1 interface g0/1 overload`.
4. The router has a **route** out of the outside interface for the destination, usually a default route.

Then, for the reply, the ISP must route the **inside global** address back to the router. It always can for the router's own outside address; a NAT pool from a range the ISP doesn't route to you will fail.

? [l123-order] PCs can't reach the internet through PAT. The ACL, the NAT rule and the default route are correct. show ip nat statistics lists Gi0/1 (towards the ISP) as an inside interface. What's wrong?
( ) The ACL needs a deny statement
(x) The inside and outside interfaces are reversed
( ) PAT needs a pool
( ) The default route must point at Gi0/0

## Reading NAT

### show ip nat statistics

```cli
R1# show ip nat statistics
Total active translations: 0 (0 static, 0 dynamic; 0 extended)
Outside interfaces:
  GigabitEthernet0/0
Inside interfaces:
  GigabitEthernet0/1
Hits: 0  Misses: 0
Dynamic mappings:
-- Inside Source
[Id: 1] access-list 1 interface GigabitEthernet0/1 refcount 0
```

Three things to read here: which interfaces are **inside** and **outside** (here they're the wrong way round), whether **hits** are increasing, and which **access list** and interface the dynamic rule uses. Then read that access list:

```cli
R1# show access-lists 1
Standard IP access list 1
    10 permit 192.168.10.0, wildcard bits 0.0.0.255
```

The LAN is 192.168.1.0/24, so this ACL matches nobody. Its match counter never moves.

### show ip nat translations

When PAT works, every conversation appears as a row:

```cli
R1# show ip nat translations
Pro Inside global        Inside local          Outside local      Outside global
icmp 203.0.113.2:1       192.168.1.11:1        8.8.8.8:1          8.8.8.8:1
```

An **empty** table while users are trying to connect means packets aren't being translated at all: go back to the four requirements. Rows that appear while users still fail point to the **return** path or to something beyond the router. `clear ip nat translation *` empties the table after you fix the configuration, so stale entries don't confuse you.

? [l123-empty] Users are pinging the internet, but show ip nat translations is empty. Which of these could NOT cause that?
( ) The NAT ACL doesn't match the LAN
( ) The interfaces' inside and outside are reversed
( ) There's no route to the destination
(x) The ISP has no route back to the router's public address

? [l123-clear] Which command removes all dynamic NAT translations? = clear ip nat translation * | clear ip nat translation

## Fix the Office Router

### Check NAT

In this lesson's lab, R1 should translate the office LAN to its Gi0/1 address with PAT, but nobody reaches 8.8.8.8 and the translation table is always empty. Read the NAT statistics and the access list first.

[task 1]

### Fix, one requirement at a time

Swap the inside and outside interfaces.

[task 2]

Make access list 1 match the real LAN. Changing a numbered standard ACL means removing it and adding it again.

[task 3]

R1 has no route towards the ISP at all.

[task 4]

### Verify

Ping 8.8.8.8 from a PC, then look at the translation table on R1.

[task 5]

## Lesson Summary

### What to remember

- PAT needs: correct **inside/outside** interfaces, an **ACL matching the inside local addresses**, the **NAT rule**, and a **route out**.
- `show ip nat statistics`: interfaces, hits and misses, and the rule's ACL.
- `show ip nat translations`: empty means nothing is being translated; rows with failures point at the return path.
- `show access-lists` counters show whether the NAT ACL matches anything.
- `clear ip nat translation *` after a fix.

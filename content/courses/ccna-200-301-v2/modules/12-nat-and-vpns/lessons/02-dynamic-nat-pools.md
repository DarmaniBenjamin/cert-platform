---
key: 12.2
title: Dynamic NAT with Pools
description: Translate inside hosts to a pool of public addresses, see what happens when the pool runs out, and combine a pool with overload.
lab: nat-pool
labTasks: all
objectives: 4.3
labObjectives:
- Mark NAT inside and outside interfaces
- Select inside hosts with a standard access list
- Translate to a pool of public addresses and observe pool exhaustion
- Overload the pool so every host gets through
- Read the translation table and statistics
---

## Dynamic NAT

### A pool of public addresses

**Dynamic NAT** maps inside hosts to addresses taken from a **pool** of public addresses, one-to-one, first come first served. When a host stops sending, its translation times out and the address returns to the pool.

```cli
R1(config)# ip nat pool PUBLIC 203.0.113.3 203.0.113.4 netmask 255.255.255.248
R1(config)# access-list 1 permit 192.168.1.0 0.0.0.255
R1(config)# ip nat inside source list 1 pool PUBLIC
```

- `ip nat pool NAME FIRST LAST netmask MASK` (or `prefix-length 29`) defines the range.
- The ACL selects which inside addresses are translated.
- `ip nat inside source list 1 pool PUBLIC` ties them together.

In this lesson's lab, three PCs share an ISP subnet where only 203.0.113.3 and .4 are free.

[task 1]

[task 2]

![Dynamic NAT handing out addresses from a pool until it runs out](media/ccna-nat-pool.svg)

### When the pool runs out

With two addresses in the pool, the first two hosts to send traffic get one each. The third host gets **no translation**, and its packets are dropped until an address is freed. `show ip nat statistics` counts these as **misses**. Ping from PC1, PC2 and then PC3 to see it.

[task 3]

? [l122-exhaust] A dynamic NAT pool has 2 addresses and 3 hosts try to reach the internet at once. What happens to the third host?
( ) It shares the first host's address
(x) Its traffic is dropped until a pool address is free
( ) It uses the outside interface address
( ) It gets an APIPA address

? [l122-pool-cmd] Which command correctly defines a NAT pool of 203.0.113.10 to 203.0.113.20?
(x) ip nat pool WEB 203.0.113.10 203.0.113.20 netmask 255.255.255.224
( ) ip nat pool WEB 203.0.113.10 255.255.255.224
( ) ip nat inside source pool 203.0.113.10 203.0.113.20
( ) ip nat pool 203.0.113.10 203.0.113.20 overload

## Overloading a Pool

### PAT with more than one address

Adding `overload` turns dynamic NAT into PAT using the pool's addresses: each address can carry thousands of connections, separated by port number. Re-enter the rule with `overload` (it replaces the old one):

```cli
R1(config)# ip nat inside source list 1 pool PUBLIC overload
```

Now all three PCs get through, sharing the two pool addresses.

[task 4]

### Choosing a NAT type

- **Static NAT**: one-to-one, permanent; for servers that must be reachable from outside.
- **Dynamic NAT**: one-to-one from a pool, temporary; rarely used today because it needs as many public addresses as active hosts.
- **PAT / overload**: many-to-one (or many-to-few), the normal choice for user traffic.

Look at the result with `show ip nat translations` and `show ip nat statistics`.

[task 5]

? [l122-best] An office has 200 users and one public address. Which NAT type should it use? = pat | overload | nat overload

? [l122-static-use] Which NAT type should be used for a mail server that must be reachable from the internet?
(x) Static NAT
( ) Dynamic NAT
( ) PAT
( ) No NAT is needed

## Lesson Summary

### What to remember

- **Dynamic NAT**: `ip nat pool NAME FIRST LAST netmask MASK` + ACL + `ip nat inside source list ACL pool NAME`; one-to-one, first come first served.
- When the pool is **exhausted**, extra hosts are dropped (misses in `show ip nat statistics`).
- Add **overload** to the pool rule for PAT across the pool's addresses.
- Static for servers, PAT for users, dynamic NAT rarely.

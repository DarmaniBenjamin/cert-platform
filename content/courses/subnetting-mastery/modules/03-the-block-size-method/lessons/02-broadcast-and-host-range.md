---
key: 3.2
title: Broadcast, Host Range and Host Count
description: Finishing the job - the broadcast address, the first and last usable host and how many hosts fit, then a full guided practice.
objectives: 3.2
---

## The Rest of the Subnet

### Four quick facts once you have the network

Once you know the network address, everything else is one small step:

- **Broadcast** = the **next** network − 1. (Next network = network + block size.)
- **First usable host** = network + 1.
- **Last usable host** = broadcast − 1.
- **Usable hosts** = 2^(host bits) − 2, or simply the block size − 2 when the interesting octet is the fourth.

Continuing **192.168.10.77/26** (network .64, block 64):

```cli
Next network:   64 + 64 = 128
Broadcast:      192.168.10.127
First host:     192.168.10.65
Last host:      192.168.10.126
Usable hosts:   2^6 − 2 = 62
```

? [sm32-bc] What is the broadcast address of 10.4.9.130/27? = 10.4.9.159

? [sm32-first] What is the first usable host in 192.168.1.200/28? = 192.168.1.193

? [sm32-last] What is the last usable host in 192.168.1.200/28? = 192.168.1.206

? [sm32-count] How many usable hosts are in a /29? = 6 | six

? [sm32-valid] Can 192.168.10.127/26 be assigned to a PC?
( ) Yes, it is a normal host address
(x) No, it is the broadcast address of 192.168.10.64/26
( ) No, it is the network address
( ) Yes, but only to a router

## Guided Practice

### Your turn, one step at a time

Now you do it. The tool gives you an address and asks for one step at a time, in the same order as the method. If you get a step wrong you get a hint first; miss it again and it shows you the working so you can carry on.

Start with **Octet 4**. When you can get all eight steps right first time, move on.

[interactive guided]

## Quick-Fire Practice

### All the facts at once

These questions ask for everything at once, like the exam. Aim for five in a row.

[drill subnet-facts 5]

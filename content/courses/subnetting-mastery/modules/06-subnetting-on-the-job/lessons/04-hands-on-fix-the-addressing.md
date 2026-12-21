---
key: 6.4
title: Hands-On: Fix the Addressing Mistakes
description: Every interface is up, yet nothing works. Use subnetting to find three addressing mistakes.
lab: p-subnet-plan-fix
labTasks: all
objectives: 6.3, 6.1
labObjectives:
- Spot a wrong subnet mask from show commands
- Find an address that is in the wrong subnet
- Fix the configuration and verify end to end
---

## Up/Up but Broken

### The most frustrating kind of fault

Addressing mistakes are sneaky. Every interface says **up/up**, cables are fine, and yet pings fail. The cause is usually one of these:

- A **wrong mask**, so the router thinks its subnet is smaller (or bigger) than the PCs think it is.
- An **address in the wrong subnet**, such as two ends of a link that don't share a /30.
- A **gateway** that isn't in the PC's subnet.

The fix is always the same: for each interface, work out its **network and broadcast** from its address and mask, and compare that with the plan and with the devices around it.

### The plan

The network should match the previous lesson: LAN A **172.16.10.0/25** (R1 .1, PC-A .100), LAN B **172.16.10.128/26** (R1 .129, PC-B .170), and the link **172.16.10.192/30** (R1 .193, R2 .194).

? [sm64-26] If R1's Gi0/0 is 172.16.10.1/26, what is the last address R1 thinks is in LAN A? = 172.16.10.63

? [sm64-27] If R1's Gi0/1 is 172.16.10.129/27, is PC-B at 172.16.10.170 in R1's subnet? = no

? [sm64-link] R1's Gi0/2 is 172.16.10.197/30. Which /30 subnet is that in? = 172.16.10.196/30 | 172.16.10.196

## Find and Fix

[task 1]

[task 2]

[task 3]

[task 4]

[task 5]

> Note: The router never complained about any of these addresses, because each one is valid on its own. Only subnetting shows that they don't fit the plan. That is why good engineers check addressing first when "everything is up but nothing works".

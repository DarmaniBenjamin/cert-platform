---
key: 6.3
title: Hands-On: Plan a /24 and Address the Router
description: Work out a VLSM plan on paper, then configure a real router from it in the simulator.
lab: p-subnet-plan
labTasks: all
objectives: 6.3, 5.3
labObjectives:
- Plan a VLSM addressing scheme for two LANs and a router link
- Configure router interfaces with the right address and mask
- Verify the plan with ping and show ip route
---

## The Job

### A new router with no addresses

You are handed **172.16.10.0/24** and a new router, R1. It has three networks to address:

- **LAN A** on Gi0/0 needs **100 hosts**.
- **LAN B** on Gi0/1 needs **50 hosts**.
- The **link to R2** on Gi0/2 needs **2 addresses**.

R1 takes the **first usable address** of each LAN and of the link. R2 already has the **last** usable address of the link and a test address, 10.99.99.1. The two PCs are already set up from the same plan (PC-A is 172.16.10.100 and PC-B is 172.16.10.170), so if your plan is wrong, their pings will tell you.

### Plan before you type

Work it out on paper first, with the VLSM method from lesson 5.3: biggest first, from the start of the block, each subnet as small as possible.

? [sm63-a] What subnet does LAN A get (network/prefix)? = 172.16.10.0/25

? [sm63-b] What subnet does LAN B get (network/prefix)? = 172.16.10.128/26

? [sm63-link] What subnet does the link get (network/prefix)? = 172.16.10.192/30

? [sm63-mask] Which mask do you type on Gi0/1 for LAN B? = 255.255.255.192

## Build It

### Configure R1

In interface configuration mode, the command is `ip address <address> <mask>`, then `no shutdown`. IOS wants the **dotted mask**, not the /prefix.

[task 1]

[task 2]

[task 3]

Your LAN routes work, but R1 still doesn't know how to reach 10.99.99.1. Point everything else at R2 with a default route: `ip route 0.0.0.0 0.0.0.0` followed by R2's address.

[task 4]

[task 5]

> Note: In `show ip route connected` the routes appear as `172.16.10.0/25`, `172.16.10.128/26` and `172.16.10.192/30`: the same subnets you worked out on paper. That is your plan, live on a router.

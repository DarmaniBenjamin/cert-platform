---
key: 5.2
title: Capstone: Build the Small Office
description: Everything from this course in one job. Build a working office network from factory settings and get the staff online.
lab: starter-small-office
labTasks: all
objectives: 5.2
labObjectives:
- Set up and secure a router and a switch from factory settings
- Address router interfaces for a LAN and an internet link
- Run DHCP on the router and get the PCs their settings
- Add a default route to the internet provider
- Manage the switch remotely and save both devices
---

## Your Turn

### No step-by-step this time

This is the job from the last lesson, and this time you're the engineer. The tasks say **what** has to be true; the **how** is up to you. Everything you need is from this course, and the plan from Lesson 5.1 has every address.

- **Router** (factory settings): `G0/0` to the switch, `G0/1` to the internet provider.
- **Switch** (factory settings): the PCs are on `Fa0/1` and `Fa0/2`, the router on `G0/1`.
- **PC1** and **PC2**: set to get their settings by DHCP, and nothing has answered them yet.
- **ISP** and **Web server**: the provider's side, already working. You don't need to configure them.

Use passwords you'll remember: the console will ask for them when you come back.

> Note: Stuck? Every command you need is in Lessons 3.2, 3.3, 4.2, 4.3 and 5.1. Looking things up is part of the job, and real engineers do it all day.

## The Tasks

### Get both devices ready

Answer `no` to each setup dialog, then name and secure both devices.

[task 1]

### Bring up the router

[task 2]

? [s52-gw] After this task, which interface would you check if the internet link isn't working? = g0/1 | gigabitethernet0/1 | gi0/1 | GigabitEthernet0/1

### DHCP for the staff

Configure the pool, then on each PC run `ipconfig /renew` and check what it received with `ipconfig /all`.

[task 3]

? [s52-first] Which address did the first PC you renewed receive? = 192.168.10.21

### Out to the internet

Until you add the default route, a ping from PC1 to `198.51.100.10` fails: the router has no idea where that network is. Try it before and after.

[task 4]

Then run `tracert 198.51.100.10` on PC1 and count the hops: your router, the provider's router, the server.

### Finish the job

[task 5]

## You Built a Network

### What you just did

From factory settings, you built a network that a real small business could open with on Monday: two devices named and secured, a LAN and an internet link, automatic addressing, a working route to the internet, a switch the IT person can reach, and all of it saved.

One short lesson to go, about what comes next. After it, pass the **Module 5 quiz** and your **certificate** is issued, ready to add to LinkedIn.

## Lesson Summary

### What to remember

- Build to a plan, one step at a time, and test after each step.
- Router: interfaces with `no shutdown`, DHCP with exclusions, a **default route** to the provider.
- Switch: `interface vlan 1` with an address, and `ip default-gateway` so it can be managed from other networks.
- A job is finished when it's **tested** and **saved**.

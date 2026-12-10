---
key: 2.4
title: Hands-On: Fix the Front Desk
description: A real support job. Use a simple step-by-step method to find why two PCs can't reach the back office, then fix one by hand and one with DHCP.
lab: starter-fix-the-pc
labTasks: all
objectives: 2.4
labObjectives:
- Troubleshoot a PC step by step with ipconfig and ping
- Set a PC's IP settings with netsh
- Switch a PC to DHCP and check the address it receives
---

## A Method That Works

### Work outwards from the PC

When a user says "the network is down", don't guess. Test in order, from the PC outwards, and stop at the first step that fails: that is where the problem is.

- **1. Check the settings**: run `ipconfig`. Is there an address? Is it on the right network? Is the default gateway right? A `169.254.x.x` address means DHCP failed.
- **2. Ping the gateway**: if this fails, the problem is between the PC and its router: a wrong address or gateway, a cable, or the switch.
- **3. Ping something on another network**: if the gateway works but this fails, the problem is beyond the router.
- **4. Ping by name**: if addresses work but names don't, it's DNS.

Most problems you'll meet at a help desk are found at step 1 or 2.

? [s24-first] A user can't reach anything. What do you check first?
(x) The PC's IP settings, with ipconfig
( ) Whether a website is down
( ) The DNS server
( ) The router's configuration

? [s24-gateway-fail] ipconfig looks fine but the PC can't ping its own default gateway. Where is the problem?
(x) Between the PC and its router
( ) In the DNS server
( ) Somewhere on the internet
( ) In the web browser

### One Windows quirk

When a PC can't reach its gateway, `ping` often prints **Reply from** *its own address*: **Destination host unreachable**, and the statistics still say **Received = 4, Lost = 0**. Windows counts those error messages as replies. So always read the reply lines, not just the loss figure: a real success says **Reply from** *the address you pinged* with a time.

## Changing a PC's Settings

### netsh

In the lab you change a PC's IP settings with `netsh`, the Windows command-line tool for network settings. To set a static address, mask and gateway:

```cli
C:\> netsh interface ip set address "Ethernet" static 192.168.1.10 255.255.255.0 192.168.1.1
```

Read it left to right: on the adapter named **Ethernet**, set a **static** address of `192.168.1.10`, mask `255.255.255.0`, gateway `192.168.1.1`. To hand the PC back to DHCP instead:

```cli
C:\> netsh interface ip set address "Ethernet" dhcp
```

> Note: On a real PC you can also change these settings in Windows Settings or the Control Panel. Technicians learn the command because it is faster, works over a remote connection and can be put in scripts.

## The Job

### The ticket

The front desk (`192.168.1.0/24`, router R1 at `192.168.1.1`) can't reach the shared files on PC-B in the back office (`192.168.2.10`). Two PCs are affected:

- **PC-A** was set up by hand last week.
- **PC-D** came from another office and still has that office's settings.

Router R1 runs a DHCP server that hands out front-desk addresses from `192.168.1.21` upwards.

### PC-A

Select **PC-A**. Check its settings, then ping the gateway it is actually using (it's not the right one):

```cli
C:\> ipconfig
C:\> ping 192.168.1.254
```

[task 1]

? [s24-pca-gw] What default gateway was PC-A using before you fixed it? = 192.168.1.254

Now fix it. Keep PC-A's address the same and point it at the real router:

[task 2]

### PC-D

Select **PC-D** and check its settings:

[task 3]

Its address isn't even on the front-desk network, so it can't talk to anything here. Rather than typing new settings, let DHCP do it, then look at what it received with `ipconfig`:

[task 4]

? [s24-dhcp-server] According to ipconfig /all on PC-D, which device is the DHCP server? = 192.168.1.1 | R1 | the router | router

### Prove it

A fix isn't finished until you've tested it. From **both** PCs, ping PC-B in the back office:

```cli
C:\> ping 192.168.2.10
```

[task 5]

## Lesson Summary

### What to remember

- Troubleshoot from the PC outwards: **settings**, then **gateway**, then **another network**, then **names**. The first failing step points to the problem.
- "Destination host unreachable" from your own address is a failure, even though Windows counts it as a reply.
- `netsh interface ip set address "Ethernet" static <address> <mask> <gateway>` sets a static address; `... "Ethernet" dhcp` switches back to DHCP.
- Always test the fix: the job is done when the user's traffic gets through.

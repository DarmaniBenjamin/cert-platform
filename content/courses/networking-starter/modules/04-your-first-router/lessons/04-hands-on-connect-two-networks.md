---
key: 4.4
title: Hands-On: Connect Two Networks
description: Take a brand-new Cisco router, set it up between the front desk and the back office, and get the two networks talking.
lab: starter-first-router
labTasks: all
objectives: 4.4
labObjectives:
- Configure a hostname and secure a router
- Address and enable router interfaces
- Read the routing table and test across the router
- Save the configuration
---

## The Job

### Two offices, no connection

The front desk and the back office each have their own switch, but nothing joins them:

- **Front desk**: `192.168.1.0/24`, PC-A at `192.168.1.10`, switch S1.
- **Back office**: `192.168.2.0/24`, PC-B at `192.168.2.10`, switch S2.

Both PCs already point to a default gateway at `.1` on their own network, but nothing has that address yet. A new **Cisco 2911** router is cabled in the middle: `GigabitEthernet0/0` goes to the front desk and `GigabitEthernet0/1` to the back office. It still has its factory settings.

Your job: make it the router both PCs are waiting for.

? [s44-gw] What default gateway is PC-B waiting for? = 192.168.2.1

## Step by Step

### Meet the router

Select the **Router**. Answer `no` to the setup dialog, press **Enter** when it says *Press RETURN to get started*, then look at its interfaces:

```cli
Would you like to enter the initial configuration dialog? [yes/no]: no
Router> enable
Router# show ip interface brief
```

[task 1]

? [s44-status] Before you configure anything, what does the Status column show for every interface? = administratively down | admin down

### Name it and lock it down

You did this on a switch in Module 3, and it works the same on a router. Name it **OFFICE-R1**, then set an enable secret, a console password with `login`, and `service password-encryption`.

[task 2]

### The front desk side

```cli
OFFICE-R1(config)# interface GigabitEthernet0/0
OFFICE-R1(config-if)# description Front desk
OFFICE-R1(config-if)# ip address 192.168.1.1 255.255.255.0
OFFICE-R1(config-if)# no shutdown
```

Watch for the messages saying the interface has changed state to **up**.

[task 3]

### The back office side

Now `GigabitEthernet0/1`, with `192.168.2.1 255.255.255.0`. Try writing these commands yourself.

[task 4]

### Prove it and save

Look at the routing table. You should see a **C** and an **L** line for each network, and you didn't type a single route:

```cli
OFFICE-R1# show ip route
```

Then select **PC-A** and ping PC-B on the other network:

```cli
C:\> ping 192.168.2.10
```

The first reply may time out while the router learns PC-B's MAC address with ARP. That's normal. Finally, back on the router, save:

```cli
OFFICE-R1# copy running-config startup-config
```

[task 5]

? [s44-ttl] PC-A's ping replies show TTL=127, not 128. What took 1 off the TTL? = the router | router | r1 | office-r1 | the router hop | one hop

## Lesson Summary

### What to remember

- A new router's interfaces start **administratively down** with no address.
- Address each interface on its own network and `no shutdown` it: that address is the network's **default gateway**.
- Connected networks appear in `show ip route` as **C** and **L** routes without any routing commands.
- Test across the router with `ping`, and always save with `copy running-config startup-config`.

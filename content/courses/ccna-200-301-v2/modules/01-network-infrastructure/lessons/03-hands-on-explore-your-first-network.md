---
key: 1.3
title: Hands-On: Explore Your First Network
description: A guided tour of a working network in the simulator, using real Windows and Cisco IOS commands to see what you have learned in this module.
lab: network-tour
labTasks: all
objectives:
labObjectives:
- Read a PC's IP settings with ipconfig
- Test connectivity with ping
- Read a switch's MAC address table
- Discover neighboring Cisco devices with CDP
- Check a router's interfaces with show ip interface brief
---

## Your First Lab

### How the lab works

The terminal on the right is a working network: two PCs, a Cisco Catalyst 2960 switch named **S1** and a Cisco 2911 router named **R1**, all on the network `192.168.10.0/24`. Everything is already configured. In this lab you won't change anything; you will **look around** with the same commands network technicians use every day.

Use the buttons above the terminal to switch between devices. Each task in this lesson tells you which device to use and what to type. When a task is done, its card turns green.

> Note: Don't worry about memorizing commands yet. You will learn how the Cisco command line works properly in Module 2. Today is about seeing the ideas from this module in a real network.

### Two kinds of prompt

You will meet two command lines in this lab:

- On a **PC**, the Windows command prompt looks like `C:\>`.
- On a **Cisco device**, the prompt shows the device's name. `S1>` means you are in **user EXEC mode**, which only allows basic commands. Typing `enable` moves you to **privileged EXEC mode**, shown as `S1#`, where you can view everything about the device.

? [l18-priv-prompt] Which prompt shows that you are in privileged EXEC mode on switch S1?
( ) S1>
(x) S1#
( ) C:\>
( ) S1(config)#

## Start at the PC

### Check the PC's settings

Every host needs IP settings to communicate: its own **IPv4 address**, a **subnet mask** that says which addresses are local, and a **default gateway**, the router it uses to reach other networks.

On a Windows PC, `ipconfig` shows these settings. Select **PC1** and type:

```cli
C:\> ipconfig
```

`ipconfig` stands for "IP configuration". On its own, with nothing after it, it prints the PC's address, mask and gateway.

[task 1]

? [l18-pc1-address] According to ipconfig, what is PC1's IPv4 address? = 192.168.10.11

? [l18-pc1-gateway] What is PC1's default gateway? = 192.168.10.1

### Test connectivity

Now use `ping` to check that PC1 can reach other devices. First ping PC2, another host on the same LAN, then ping the router:

```cli
C:\> ping 192.168.10.12
C:\> ping 192.168.10.1
```

`ping` followed by an address sends four small test messages to that address and waits for each one to come back. `192.168.10.12` is PC2 and `192.168.10.1` is the router.

[task 2]

Each "Reply from" line means one test message made the round trip. Four replies and **0% loss** mean the path works in both directions.

? [l18-ping-router] When PC1 pings 192.168.10.1, which device is replying?
( ) PC2
( ) Switch S1
(x) Router R1
( ) The internet

## Inside the Switch

### The MAC address table

A switch learns which device is connected to which port by reading the source MAC address of every frame it receives. It stores what it learns in its **MAC address table**. Because PC1 has just sent pings, the switch has already learned PC1, PC2 and the router.

Select **S1**, enter privileged EXEC mode, and display the table:

```cli
S1> enable
S1# show mac address-table
```

- `enable`: move to privileged mode (the prompt changes from `>` to `#`), where all the `show` commands are available.
- `show mac address-table`: display the switch's list of MAC addresses and the port each one was learned on. `show` commands only display information; they never change anything, so they are always safe to run.

[task 3]

Each row shows a VLAN, a MAC address, how it was learned (**DYNAMIC** means the switch learned it from traffic) and the port where that device is connected.

? [l18-mac-table-meaning] What does the switch use its MAC address table for?
( ) To choose a path to other networks
(x) To decide which port a frame for a given MAC address should leave from
( ) To assign IP addresses to hosts
( ) To store its passwords

? [l18-pc2-port] Using the MAC address table, which switch port is PC2 connected to? = Fa0/2 | FastEthernet0/2 | f0/2 | fa 0/2

### Meeting the neighbors

Cisco devices announce themselves to directly connected Cisco neighbors using **CDP (Cisco Discovery Protocol)**. That makes CDP a quick way to map a network you have never seen before. Still on S1, run:

```cli
S1# show cdp neighbors
```

`show cdp neighbors` lists the Cisco devices plugged directly into this switch, as reported by CDP.

[task 4]

The output lists each neighbor's name (**Device ID**), the local port it is connected to, its capabilities (**R** for router, **S** for switch) and the neighbor's own port (**Port ID**).

? [l18-cdp-neighbor] Which device does S1 see as a CDP neighbor? = R1 | router R1

? [l18-cdp-port] On which of its own ports does S1 connect to R1?
(x) Gig 0/1
( ) Gig 0/0
( ) Fa0/1
( ) Fa0/2

## Inside the Router

### Interfaces and addresses

A router connects networks, so its interfaces and their addresses matter most. Select **R1**, enter privileged EXEC mode, and get a one-line summary of each interface:

```cli
R1> enable
R1# show ip interface brief
```

`show ip interface brief` gives one line per interface: its name, IP address and whether it is working. "Brief" is what keeps it to one line each.

[task 5]

For each interface you see its IP address, a **Status** column (is the interface physically up and enabled?) and a **Protocol** column (is the link working?). An interface showing `administratively down` has simply not been turned on yet.

? [l18-router-up] Which R1 interface is up, with an IP address assigned? = GigabitEthernet0/0 | Gi0/0 | G0/0 | gig0/0

? [l18-admin-down] What does "administratively down" mean for an interface?
( ) The cable is broken
(x) The interface has not been enabled in the configuration
( ) The interface is receiving too much traffic
( ) The interface belongs to another router

## Lesson Summary

### What you just did

- You used `ipconfig` to read a host's **IP address, subnet mask and default gateway**.
- You used `ping` to prove that hosts on the LAN and the router can **communicate**.
- You saw how a **switch** tracks devices by MAC address and port in its **MAC address table**.
- You used **CDP** to discover a neighboring Cisco device.
- You checked a **router's** interfaces and addresses with `show ip interface brief`.

When every task is green, the lab gives you a flag, so you can prove you completed it. In Module 2 you will learn how Ethernet and IPv4 addressing work in detail, and then configure a network like this one yourself, starting from a blank router and switch.

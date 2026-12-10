---
key: 1.4
title: Hands-On: Your First Ping
description: Use real commands on a working network to find a PC's address, test your neighbours and trace a path across a router.
lab: starter-first-ping
labTasks: all
objectives: 1.4
labObjectives:
- Read a PC's IP settings with ipconfig
- Test connectivity with ping
- Follow a path across a router with tracert
---

## Meet the Network

### The lab

Time to use everything from this module on a real network. When you open the lab, you get a small office with **two networks**:

- The **front desk**, `192.168.1.0/24`: PC-A, PC-C and switch S1.
- The **back office**, `192.168.2.0/24`: PC-B and switch S2.
- Router **R1** joins the two networks. Its address is `192.168.1.1` on the front desk and `192.168.2.1` in the back office.

You sit at **PC-A**. The network is already set up and working, so nothing can break: today you just explore it. Use the buttons above the terminal to switch devices, but you only need PC-A for this lab.

Each task below turns green the moment you finish it. When all five are done, you earn this lab's **flag**.

? [s14-gateway] Which address should PC-A use as its default gateway? = 192.168.1.1

## Who Am I?

### ipconfig

On a Windows PC, `ipconfig` shows the PC's own IP settings. Select **PC-A** and type:

```cli
C:\> ipconfig
```

[task 1]

Look for three lines: the **IPv4 Address**, the **Subnet Mask** and the **Default Gateway**. These are the three settings every device needs, the ones from the last two lessons.

? [s14-ip] According to ipconfig, what is PC-A's IPv4 address? = 192.168.1.10

## Test Your Network

### ping

`ping` sends a small test message to another device and waits for the reply. It is the first command every technician reaches for when something "isn't working".

Start with PC-C, a neighbour on your own network:

```cli
C:\> ping 192.168.1.11
```

[task 2]

Each **Reply from** line is one message that made the round trip. Four replies and **0% loss** mean the path works in both directions. Because PC-C is on the same network, this traffic never needed the router: it went through switch S1 only.

Now ping your default gateway, the router's door out of your network:

```cli
C:\> ping 192.168.1.1
```

[task 3]

? [s14-ping-meaning] PC-A gets four replies with 0% loss from 192.168.1.11. What does that tell you?
(x) PC-A and PC-C can reach each other
( ) PC-A can reach the internet
( ) The router is working
( ) PC-C has no default gateway

## Cross the Router

### tracert

PC-B lives on the other network, so to reach it, PC-A's packets must go through the router. `tracert` (short for trace route) shows every hop along the way:

```cli
C:\> tracert 192.168.2.10
```

[task 4]

You should see two lines: first `192.168.1.1` (the router, your default gateway), then `192.168.2.10` (PC-B itself). That is the hop-by-hop journey from the last lesson, happening in front of you.

? [s14-hops] In the tracert output, what is the first hop on the way to PC-B? = 192.168.1.1 | R1 | the router | router

### Reach the back office

Finish by pinging PC-B directly. When the replies come back, your message has crossed from one network to another:

```cli
C:\> ping 192.168.2.10
```

[task 5]

That is the core of networking: devices on different networks talking through a router. Every network you will ever work on, from a coffee shop to a data centre, is built from this idea.

## Where This Leads

### What you just did, and what's next

In ten minutes you read a device's settings, tested a network and traced a path across a router, the same first steps a network technician takes on a real support call.

In this free course you will go further: fix a PC that can't reach the internet, configure a Cisco switch and router yourself, and build a whole small office network from scratch.

The full **CCNA course** goes much deeper: VLANs that split one switch into separate networks, routing protocols like **OSPF** where routers find paths on their own, Wi-Fi, security and automation. Every topic has labs just like this one, and it prepares you for the Cisco CCNA 200-301 exam, the certification employers ask for most in entry-level networking jobs.

## Lesson Summary

### What to remember

- `ipconfig` shows a PC's **IP address**, **subnet mask** and **default gateway**.
- `ping` tests whether two devices can reach each other; replies with **0% loss** mean the path works both ways.
- Traffic between PCs on the **same network** goes through the switch only.
- Traffic to **another network** goes through the default gateway (the router).
- `tracert` shows every **hop** on the way to a destination.

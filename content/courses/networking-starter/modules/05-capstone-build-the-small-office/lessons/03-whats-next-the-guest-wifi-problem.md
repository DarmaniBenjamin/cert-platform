---
key: 5.3
title: What Comes Next: The Guest Wi-Fi Problem
description: The office works, and then the owner asks for something one network can't do. A first look at VLANs, and what the CCNA course takes you through.
objectives: 5.3
---

## Monday Morning

### The new request

A week after you build the office network, the owner calls:

> "Clients keep asking for the Wi-Fi password while they wait. Can we give them internet? But they must **not** be able to see our accounts server or the staff PCs."

It sounds simple. Think it through with what you know:

- Everyone is plugged into **one switch**, so everyone is on **one network**: `192.168.10.0/24`.
- Anyone on the same network can reach everyone else on it. A guest's phone would get a `192.168.10.x` address, right next to the accounts server.
- You could buy a second switch, a second router port and more cabling for the guests... and a third set when the owner wants a separate network for the security cameras.

? [s53-same] If a guest's phone joins the staff network, can it reach the staff PCs?
(x) Yes: everything on the same network can reach each other
( ) No: phones can't reach PCs
( ) No: DHCP keeps them apart
( ) Only if they have the same default gateway

## The Answer: VLANs

### One switch, many networks

A **VLAN** (virtual LAN) splits one physical switch into several separate networks. Ports in VLAN 10 can only talk to other ports in VLAN 10; ports in VLAN 20 are a different network entirely, as if they were on a different switch. To get between them, traffic has to go through the router, and the router decides what's allowed.

Here is a taste of what it looks like on the switch you already know:

```cli
OFFICE-SW(config)# vlan 10
OFFICE-SW(config-vlan)# name STAFF
OFFICE-SW(config-vlan)# vlan 20
OFFICE-SW(config-vlan)# name GUESTS
OFFICE-SW(config-vlan)# exit
OFFICE-SW(config)# interface FastEthernet0/24
OFFICE-SW(config-if)# switchport mode access
OFFICE-SW(config-if)# switchport access vlan 20
```

Then the router needs an address on each VLAN and its own DHCP pool for each, the single cable to the router has to carry both VLANs at once (a **trunk**), and an **access list** stops guests reaching the staff network. Every one of those is a CCNA topic, and you build each one in a lab.

? [s53-vlan] What does a VLAN do?
( ) Makes the Wi-Fi faster
(x) Splits one switch into separate networks
( ) Gives devices IP addresses
( ) Encrypts traffic between PCs

## Where You Are Now

### What you can already do

In this course you went from "what is a network?" to building one from factory settings. You can address devices, read `ipconfig`, `ping` and `tracert`, troubleshoot a PC step by step, configure and secure Cisco switches and routers, run DHCP and route an office to the internet. That's the first part of the CCNA exam, done properly, on real commands.

### What the CCNA course adds

The **CCNA** (Cisco Certified Network Associate, exam 200-301) is the certification employers ask for in networking jobs. The PassPath CCNA course picks up exactly where you are:

- **VLANs, trunks and inter-VLAN routing**: you'll solve the guest Wi-Fi problem for real.
- **Subnetting** until it's second nature, and **IPv6**.
- **OSPF**: routers that find routes by themselves.
- **Wireless**, **security** (SSH, port security, access lists), **NAT** and network **services**.
- **Timed mock exams** that work like the real one, with labs graded inside the exam.

Your account, progress and labs carry straight over. The free trial opens all of it.

## Lesson Summary

### What to remember

- Everything on one network can reach everything else on it. Guests and staff need **separate networks**.
- **VLANs** split one switch into separate networks; the router connects them and controls what crosses.
- Pass the Module 5 quiz to get your **certificate**, ready to add to LinkedIn. The **CCNA** course is the next step.

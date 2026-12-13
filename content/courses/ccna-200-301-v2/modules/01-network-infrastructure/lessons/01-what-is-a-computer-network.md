---
key: 1.1
title: What Is a Computer Network?
description: What a network is, why every organization depends on one, and the basic vocabulary you will use for the rest of the course.
lab: none
objectives:
---

## Networks Are About Sharing

### Devices that talk to each other

A **computer network** is two or more devices connected so they can exchange information and share resources. The devices can be laptops, phones, printers, servers, security cameras, point-of-sale terminals, or the network equipment that ties them together.

Picture a small accounting office with five staff. Without a network, every computer is an island. Each person needs their own printer, files are passed around on USB drives, and nobody knows which copy of a spreadsheet is the latest one. Connect those computers and the picture changes:

- Everyone prints to one shared printer.
- Client files live in one place, a file server, where they can be backed up every night.
- Staff send messages and share calendars instead of walking between desks.
- One internet connection serves the whole office.

That is the core idea of networking: **resources are shared instead of duplicated**, and information moves instead of being copied by hand.

> Note: A network does not need the internet. Two laptops connected by a single cable form a network. The internet is one service a network can provide access to, not what makes it a network.

? [l11-network-definition] Which statement best describes a computer network?
( ) Any group of computers that have internet access
(x) Two or more connected devices that exchange information and share resources
( ) A single computer running several applications at once
( ) A collection of cables installed in a building

### Hosts, clients and servers

The devices people actually use, or that provide a service, are called **hosts** or **end devices**. Communication starts and finishes at a host.

Hosts usually play one of two roles:

- A **client** asks for something. Your web browser asking for a page is a client.
- A **server** provides something. The computer that sends back the web page is a server.

The roles describe what a device is doing, not what kind of box it is. A laptop that shares a folder with colleagues is acting as a server for that folder, even though it is also a client when its owner browses the web.

? [l11-client-role] A device that requests a service from another device is acting as a what? = client | a client

## How Information Crosses a Network

### Rules everyone agrees on

Two devices can be cabled together perfectly and still not communicate. They also need to agree on how to talk: how a message is formatted, how the receiver is identified, and what happens if part of the message is lost. These agreed rules are called **protocols**.

You already rely on protocols every day without seeing them. When you open a website, your device uses one protocol to find the server's address, another to deliver the data reliably, and another to request the page itself. Much of this course is about learning those protocols and how network devices use them.

### Addresses

Every message on a network needs a destination, just like a letter. Networks use two main kinds of address, which you will study in detail later:

- A **MAC address** is burned into each network interface and is used to deliver data between devices on the same local network.
- An **IP address** is assigned to a device and is used to deliver data between different networks, including across the internet.

For now, remember that each host on a network has addresses that identify it, and network devices read those addresses to decide where data should go.

### A quick look at a connectivity test

The simplest way to check whether one device can reach another is the `ping` command. It sends a small test message and waits for a reply. Here is a Windows PC testing its connection to the office router at `192.168.1.1`:

```cli
C:\> ping 192.168.1.1

Pinging 192.168.1.1 with 32 bytes of data:
Reply from 192.168.1.1: bytes=32 time=1ms TTL=255
Reply from 192.168.1.1: bytes=32 time<1ms TTL=255
Reply from 192.168.1.1: bytes=32 time<1ms TTL=255
Reply from 192.168.1.1: bytes=32 time<1ms TTL=255

Ping statistics for 192.168.1.1:
    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),
Approximate round trip times in milli-seconds:
    Minimum = 0ms, Maximum = 1ms, Average = 0ms
```

Four replies and **0% loss** means the two devices can communicate. If every request timed out, you would know there is a problem somewhere between them, and later lessons teach you how to find it.

? [l11-protocol-term] What is the name for the agreed set of rules that devices follow to communicate? = protocol | protocols | a protocol

? [l11-ping-result] A ping reports 4 packets sent, 4 received and 0% loss. What does this tell you?
( ) The destination is a server
(x) The two devices can reach each other
( ) The destination has internet access
( ) The network cable is a fiber cable

## Network Sizes and Types

### LANs, WANs and the internet

Networks are often described by the area they cover.

- A **local area network (LAN)** connects devices in one limited area, such as a home, an office floor, or a school campus. The organization usually owns and manages all of the LAN equipment.
- A **wide area network (WAN)** connects LANs that are far apart, for example a head office in St. George's and a branch in another country. WAN links are usually leased from a service provider.
- The **internet** is a worldwide network of networks. It is not owned by any single organization; thousands of service providers interconnect to form it.

A useful way to think about it: your office LAN connects your devices to each other, a WAN connects your sites to each other, and the internet connects you to everyone else.

![Two office LANs joined by a WAN link and by the internet](media/ccna-lan-wan.svg)

? [l11-lan-scope] Which type of network connects devices within a single building or campus? = LAN | local area network | a LAN

? [l11-wan-example] A company connects its head office to a branch office in another country. What kind of network link is this?
( ) LAN
(x) WAN
( ) Peer-to-peer
( ) Wireless access point

### Shapes of a network

The way devices are wired together is the network's **topology**. You'll see these names in diagrams and exam questions:

- **Star**: every device connects to one central switch. Almost every modern LAN is built this way.
- **Full mesh**: every device links to every other one. Very reliable, but the number of links grows fast.
- **Partial mesh**: only the important devices get extra links. A common compromise for routers and WAN sites.
- **Bus** and **ring**: older shared-cable designs you'll mostly meet in theory today.
- **Hybrid**: a mix, such as several stars joined by a mesh core.

![Star, full mesh and partial mesh topologies](media/ccna-topology-star-mesh.svg)

![Bus, ring and hybrid topologies](media/ccna-topology-bus-ring-hybrid.svg)

WAN sites are joined in similar shapes. In **hub and spoke**, every branch connects to head office and branch-to-branch traffic goes through it. **Point-to-point** joins exactly two sites.

![WAN topologies: point-to-point, hub-and-spoke, full mesh and partial mesh](media/ccna-wan-topologies.svg)

A **SOHO** (small office/home office) network is the smallest case: one box often does the routing, switching, Wi-Fi and firewall work together.

![A SOHO network: modem, all-in-one wireless router and wired and Wi-Fi devices](media/ccna-soho.svg)

Bigger networks are planned in layers. A campus uses **access**, **distribution** and **core** layers (a **three-tier** design), or folds core and distribution together in a **two-tier (collapsed core)** design. A data center uses **spine-leaf**, where every leaf switch connects to every spine switch, so any two servers are always the same number of hops apart.

![Three-tier and two-tier (collapsed core) campus designs](media/ccna-three-tier-two-tier.svg)

![A spine-leaf data center: every leaf connects to every spine](media/ccna-spine-leaf.svg)

? [l11-hub-spoke] A company's branches all connect only to head office, and traffic between branches passes through head office. Which WAN design is this?
( ) Full mesh
(x) Hub and spoke
( ) Point-to-point
( ) Ring

### Why networks matter so much

Today, most business activity depends on the network. If it stops, staff cannot open shared files, card payments fail, phones that run over the network go quiet, and cloud applications become unreachable.

That is why network engineers care about more than just "is it connected?". They design networks to be:

- **Reliable**, so a single failed cable or device doesn't stop the business.
- **Secure**, so only authorized people and devices can reach sensitive information.
- **Scalable**, so new users, sites and services can be added without redesigning everything.
- **Manageable**, so problems can be spotted and fixed quickly.

> Note: Every one of these goals appears in the CCNA exam. As you work through the course, notice which goal each technology helps with. For example, spanning tree and HSRP improve reliability, while ACLs and port security improve security.

? [l11-design-goal] A business adds a second internet connection so that work continues if the first one fails. Which network design goal does this improve?
( ) Scalability
( ) Manageability
(x) Reliability
( ) Addressing

## Lesson Summary

### What to remember

- A network connects devices so they can **exchange information and share resources**.
- **Hosts** (end devices) are where communication starts and ends. A **client** requests a service and a **server** provides it.
- **Protocols** are the agreed rules for communication, and **addresses** (MAC and IP) identify where data should go.
- A **LAN** covers a limited area, a **WAN** connects distant sites, and the **internet** connects networks worldwide.
- Know the topology shapes (star, mesh, hub and spoke, SOHO) and the layered designs (three-tier, two-tier, spine-leaf).
- Good networks are reliable, secure, scalable and manageable.

In the next lesson you will meet the network devices that make all of this work: routers, switches, firewalls, access points and controllers.

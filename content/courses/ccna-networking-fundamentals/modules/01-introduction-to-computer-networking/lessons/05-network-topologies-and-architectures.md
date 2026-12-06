---
key: 1.5
title: Network Topologies and Architectures
description: How networks are laid out, from SOHO networks to two-tier, three-tier and spine-leaf designs, WANs, and on-premises versus cloud.
lab: none
objectives: 1.2.a, 1.2.b, 1.2.c, 1.2.d, 1.2.e, 1.2.f
---

## Topology Basics

### Physical and logical shapes

A **topology** describes how network devices are connected. The **physical topology** is how the cables and devices are actually laid out; the **logical topology** is how data flows between them.

Three shapes appear again and again in network design:

- **Star**: every device connects to a central device, such as PCs to a switch. Easy to manage, and one failed cable affects only one device.
- **Full mesh**: every device connects directly to every other device. Very resilient, but the number of links grows quickly and becomes expensive.
- **Partial mesh**: important devices have several connections, others have fewer. A practical compromise used in many WANs and core networks.

Most networks combine these shapes. An office floor is a star around its access switch, while the switches in the core may be meshed for redundancy.

? [l15-full-mesh] What is the main drawback of a full mesh topology?
( ) A single link failure disconnects every device
(x) The number of links grows quickly, making it expensive
( ) Devices cannot communicate directly
( ) It cannot use switches

## Campus Architectures

### Three-tier design

Larger campus networks are built in layers, each with a clear job. The classic **three-tier** design has:

- **Access layer**: switches that end devices connect to. Features such as PoE, VLANs and port security are applied here.
- **Distribution layer**: aggregates the access switches, often routes between VLANs, and applies policies such as access control. Each access switch normally connects to two distribution switches for redundancy.
- **Core layer**: a high-speed backbone that connects the distribution blocks to each other and to the data center or internet edge. The core should forward traffic as fast as possible, so it avoids complex, slow features.

Three-tier designs suit large campuses with many buildings, because each layer can grow independently.

### Two-tier (collapsed core) design

Smaller campuses don't need a separate core. A **two-tier** design, also called a **collapsed core**, combines the core and distribution layers into one layer of switches. Access switches connect up to the collapsed core, which also connects to the WAN and internet.

This saves money and equipment for a single building or small campus, while keeping the benefits of a structured design.

? [l15-access-layer] At which layer of a campus design do end devices such as PCs and IP phones connect? = access | access layer | the access layer

? [l15-collapsed-core] Which design combines the core and distribution layers into one layer?
( ) Three-tier
(x) Two-tier (collapsed core)
( ) Spine-leaf
( ) Full mesh

## Data Center Architecture: Spine-Leaf

### Designed for traffic between servers

Data centers are different from campuses. Much of their traffic flows **east-west**, between servers inside the data center, rather than north-south between users and servers. A **spine-leaf** design handles this well:

- **Leaf switches** connect to the servers, storage and other devices (and to firewalls or routers at the edge).
- **Spine switches** form the backbone.
- **Every leaf connects to every spine.** Leaves never connect to other leaves, and spines never connect to other spines.

Because every leaf has a direct link to every spine, traffic between any two servers on different leaves crosses exactly **leaf → spine → leaf**. The delay is predictable, and adding capacity is simple: add spines for more bandwidth, or add leaves for more server ports.

> [Diagram: Two spine switches at the top and four leaf switches below, with a link from every leaf to every spine. Servers attach to the leaf switches. No links between leaves or between spines.]

? [l15-spine-leaf-rule] In a spine-leaf design, which connections exist?
(x) Every leaf switch connects to every spine switch
( ) Every leaf switch connects to every other leaf switch
( ) Spine switches connect only to each other
( ) Servers connect directly to spine switches

? [l15-spine-leaf-hops] Traffic between two servers on different leaf switches passes through how many spine switches? = 1 | one

## WAN and SOHO

### Wide area networks

A **WAN** connects sites that are far apart. Organizations usually lease WAN connectivity from service providers rather than building it themselves. Common WAN options include:

- **Leased lines**: a dedicated point-to-point link between two sites.
- **MPLS VPNs**: a provider network that connects many customer sites privately.
- **Metro Ethernet**: Ethernet service across a city or region.
- **Internet VPNs**: encrypted tunnels across ordinary internet connections, which are cheaper and widely available.
- **SD-WAN**: software that manages several WAN links (for example MPLS plus internet) centrally and picks the best path for each application.

Sites can be connected in a **hub-and-spoke** layout, where branches connect to a central head office, or in a full or partial mesh, where branches can also reach each other directly.

### Small office / home office (SOHO)

A **SOHO** network serves a home or a handful of users. Instead of separate devices, it typically uses one **all-in-one wireless router** that combines a router, a small switch, a firewall, a wireless access point and often a DHCP server. The internet provider's modem connects it to the internet.

SOHO equipment is simple and inexpensive, but it lacks the redundancy, scale and management features of business designs.

? [l15-soho-device] What device typically provides routing, switching, Wi-Fi and firewall functions in a SOHO network?
( ) A spine switch
( ) A wireless LAN controller
(x) An all-in-one wireless router
( ) A core switch

## On-Premises and Cloud

### Where the services run

**On-premises** means the organization owns and runs its servers and network equipment in its own building or data center. It has full control, but it must buy the hardware up front and handle power, cooling, maintenance and upgrades.

**Cloud computing** means using computing resources from a provider over the network, paying for what you use. The main service models are:

- **Infrastructure as a Service (IaaS)**: the provider gives you virtual servers, storage and networks; you manage the operating systems and applications.
- **Platform as a Service (PaaS)**: the provider also manages the operating system and runtime; you deploy your application.
- **Software as a Service (SaaS)**: you simply use a finished application, such as web-based email or office software.

Clouds can be **public** (shared provider infrastructure), **private** (dedicated to one organization), or **hybrid** (a mix of on-premises and public cloud). Many businesses run a hybrid model: some systems stay on-premises, others move to the cloud.

For network engineers, moving services to the cloud changes the traffic: users now need fast, reliable internet or private WAN connections to reach applications that used to be down the hall.

? [l15-saas] A business pays monthly to use a web-based email service and manages nothing but its user accounts. Which cloud service model is this? = SaaS | software as a service

? [l15-onprem] What is a main characteristic of on-premises infrastructure?
( ) The provider maintains all hardware
(x) The organization owns and maintains the equipment itself
( ) Resources are always billed per minute of use
( ) It can only be reached over the internet

## Lesson Summary

### What to remember

- Topologies: **star**, **full mesh** (resilient but costly), **partial mesh** (the usual compromise).
- **Three-tier** campus: access (devices connect), distribution (aggregation and policy), core (fast backbone).
- **Two-tier / collapsed core**: core and distribution combined, for smaller campuses.
- **Spine-leaf**: every leaf connects to every spine; server-to-server traffic is always leaf → spine → leaf.
- **WANs** connect distant sites using leased lines, MPLS, Metro Ethernet, internet VPNs or SD-WAN.
- **SOHO** networks use an all-in-one wireless router.
- **On-premises** means you own and run it; **cloud** means renting IaaS, PaaS or SaaS from a provider, in a public, private or hybrid model.

---
key: 1.5
title: Network Topologies and Architectures
description: How networks are laid out, from SOHO networks to two-tier, three-tier and spine-leaf designs, WANs including older T1/E1 leased lines, and on-premises versus cloud.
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

![Star, full mesh and partial mesh topologies](media/ccna-topology-star-mesh.svg)

A full mesh of **n** devices needs **n(n−1)/2** links: 5 devices need 10, but 10 devices already need 45. That's why full meshes are kept small, usually between a few core routers or switches.

### Older shapes, and how they combine

You may also meet two older shapes. In a **bus**, every device taps into one shared cable with a terminator at each end, so a single break stops the whole network. In a **ring**, each device connects to two neighbours and data travels around the loop. Both have been replaced by switched star networks, but the names still appear in exams and older documentation.

Most networks combine these shapes into a **hybrid**. An office floor is a star around its access switch, while the switches in the core may be meshed for redundancy.

![Bus, ring and hybrid topologies](media/ccna-topology-bus-ring-hybrid.svg)

? [l15-full-mesh] What is the main drawback of a full mesh topology?
( ) A single link failure disconnects every device
(x) The number of links grows quickly, making it expensive
( ) Devices cannot communicate directly
( ) It cannot use switches

? [l15-mesh-links] How many links does a full mesh of 6 devices need? = 15 | fifteen

## Campus Architectures

### Three-tier design

Larger campus networks are built in layers, each with a clear job. The classic **three-tier** design has:

![Three-tier and two-tier (collapsed core) campus designs](media/ccna-three-tier-two-tier.svg)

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

![A spine-leaf data center: every leaf connects to every spine](media/ccna-spine-leaf.svg)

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

![WAN topologies: point-to-point, hub-and-spoke, full mesh and partial mesh](media/ccna-wan-topologies.svg)

### Background: serial leased lines (T1, E1, T3, E3)

The current CCNA exam does not list these by name, so you will not be tested on the numbers. They are here because you will still meet them on the job, in older branch offices, on phone systems and in older study material, and because they explain why routers have **serial** interfaces at all.

Before Ethernet reached across cities, a leased line was usually a **serial** circuit from the phone company. Each site had the same chain of equipment:

- The router's **serial interface** (for example `Serial0/0/0`), which sends the data.
- A **CSU/DSU** (Channel Service Unit / Data Service Unit), a small box or a card inside the router. It turns the router's signal into the format the provider's line uses, and it supplies the **clock**: the timing that tells both ends when each bit starts. The device that supplies the clock is called the **DCE**; the router, which follows that clock, is the **DTE**.
- The provider's line, running all the way to the CSU/DSU and router at the other site.

The speeds come from old digital phone systems, where one voice call used a **64 kbps** channel called a **DS0**. Lines were sold as bundles of those channels:

- **T1** (North America and Japan): 24 channels, **1.544 Mbps**. The 24 channels carry 1.536 Mbps; the other 8 kbps is framing that keeps the two ends in step.
- **E1** (Europe and most of the rest of the world): 32 timeslots, **2.048 Mbps**. One slot is used for framing and usually one for signalling, leaving 30 for data or calls.
- **T3**, also called **DS3**: 28 T1s, about **44.7 Mbps**.
- **E3**: 16 E1s, about **34.4 Mbps**.
- **T2** (about 6.3 Mbps) and **E2** (about 8.4 Mbps) exist in the hierarchy, but were almost never sold to customers: providers used them inside their own networks.

A customer could also buy a **fractional T1 or E1**: only some of the channels, for a lower price. You will still see T1 and E1 lines carrying phone calls into a business phone system (PBX), where each channel is one call.

Two sites joined by a serial leased line need the same **Layer 2 protocol** at both ends:

- **HDLC**: the default on Cisco serial interfaces. Cisco's version is its own, so both ends must be Cisco routers.
- **PPP** (Point-to-Point Protocol): an open standard that works between any vendors, and can check a password before the link comes up (PAP or CHAP authentication).

```cli
R1(config)# interface serial0/0/0
R1(config-if)# encapsulation ppp
```

Piece by piece: `interface serial0/0/0` picks the serial port (slot 0, card 0, port 0) and enters its settings; `encapsulation ppp` switches that link from HDLC to PPP. If one end uses PPP and the other HDLC, the cable is fine but the two ends can't understand each other, so `show ip interface brief` shows the interface as **up / down**: Layer 1 up, Layer 2 down.

In a classroom lab, two routers are often joined with a back-to-back serial cable and no CSU/DSU. Then one router has to supply the clock itself: the one with the **DCE** end of the cable needs `clock rate 64000` on its serial interface, which means "send a clock signal at 64,000 bits per second". Without it the link stays down.

Why you rarely buy one now: fibre and Ethernet WAN services (Metro Ethernet, business internet) give far more bandwidth for less money. A T1 is 1.5 Mbps; an entry-level business fibre line is commonly 100 Mbps or more.

? [l15-t1-speed] What is the speed of a T1 line? = 1.544 Mbps | 1.544 | 1.544mbps | 1.544 mb/s | 1544 kbps | 1.544 megabits per second

? [l15-csu-dsu] On a serial leased line, which device converts the router's signal for the provider's line and supplies the clock?
( ) A wireless LAN controller
( ) An all-in-one wireless router
(x) A CSU/DSU
( ) A spine switch

? [l15-encap-mismatch] R1's serial interface uses PPP and R2's uses HDLC. What does show ip interface brief show for the link?
( ) administratively down / down
( ) up / up
(x) up / down
( ) down / down

### Small office / home office (SOHO)

A **SOHO** network serves a home or a handful of users. Instead of separate devices, it typically uses one **all-in-one wireless router** that combines a router, a small switch, a firewall, a wireless access point and often a DHCP server. The internet provider's modem connects it to the internet.

SOHO equipment is simple and inexpensive, but it lacks the redundancy, scale and management features of business designs.

![A SOHO network: modem, all-in-one wireless router and wired and Wi-Fi devices](media/ccna-soho.svg)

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
- Older **serial leased lines** come in fixed speeds: **T1** 1.544 Mbps, **E1** 2.048 Mbps, **T3** about 45 Mbps, **E3** about 34 Mbps. A **CSU/DSU** connects the router to the line, and both ends must use the same Layer 2 protocol (**HDLC** or **PPP**).
- **SOHO** networks use an all-in-one wireless router.
- **On-premises** means you own and run it; **cloud** means renting IaaS, PaaS or SaaS from a provider, in a public, private or hybrid model.

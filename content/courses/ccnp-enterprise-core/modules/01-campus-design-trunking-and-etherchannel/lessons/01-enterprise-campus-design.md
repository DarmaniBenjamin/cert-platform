---
key: 1.1
title: Enterprise Campus Design
description: The hierarchical campus model, when to use a two-tier or three-tier design, Layer 2 versus routed access, and how fabric and cloud designs change the picture.
lab: none
objectives: 1.1.a
---

## Why Design Matters

### From CCNA to CCNP

At CCNA level you configured individual devices: a VLAN here, a trunk there, an OSPF neighbour. At CCNP level the question changes from "how do I configure this?" to "how should this network be **built** so that it scales, stays up and is easy to run?".

A badly designed network still works on day one. The problems arrive later: a broadcast storm that takes down a whole building, a failed switch that cuts off a floor, a change on one closet switch that needs a maintenance window across the entire campus. Good design limits each failure to a small area, gives every device a redundant path and keeps the configuration predictable.

Cisco's answer for campus networks is the **hierarchical model**. The exam expects you to know its layers, the two common ways to build it (two-tier and three-tier), and the newer **fabric** and **cloud** designs that build on it.

? [l11-why] What is the main goal of a hierarchical network design?
( ) To use as few switches as possible
(x) To make the network scalable, resilient and predictable by giving each layer a clear role
( ) To remove the need for routing
( ) To put every device in one VLAN

## The Hierarchical Model

### Three layers, three jobs

The hierarchical model splits the campus into layers. Each layer has a different job, and devices in the same layer are configured alike.

- **Access layer**: where endpoints connect. PCs, phones, printers, access points and cameras plug into access switches. This layer provides PoE, VLAN assignment, port security, 802.1X, QoS marking and the first line of defence (BPDU guard, DHCP snooping, dynamic ARP inspection).
- **Distribution layer**: aggregates the access switches of one building or floor. It is the **boundary between Layer 2 and Layer 3** in a traditional design, provides the default gateways (with an FHRP such as HSRP), summarizes routes towards the core and applies policy such as ACLs.
- **Core layer**: the high-speed backbone that connects distribution blocks, the data centre and the WAN or internet edge. It does one thing, fast routing, and should run as few features as possible so it never becomes a bottleneck or a source of outages.

A **distribution block** is a pair of distribution switches and the access switches below them. Large campuses are built by adding blocks, much like building with bricks.

> Note: The layers are logical roles, not specific products. A small network might have one switch doing both distribution and core, and a large one might use dozens of switches in each layer.

? [l11-gateway] In a traditional three-tier campus, which layer provides the default gateways for the user VLANs? = distribution | distribution layer | the distribution layer

? [l11-core] Which statement best describes the core layer?
( ) It connects end devices and provides PoE
( ) It applies detailed access policy for each user
(x) It is a fast, highly available backbone that connects the distribution blocks
( ) It is only needed when wireless is used

### Redundancy in every layer

Each access switch has **two uplinks**, one to each distribution switch. The distribution pair is joined by a link of its own, and each distribution switch connects to both core switches. No single switch or link failure isolates anyone.

Redundant links at Layer 2 create loops, which is why the design of the access-to-distribution links matters so much. We will come back to that below.

## Two-Tier and Three-Tier Designs

### Three-tier

In a **three-tier** design all three layers exist as separate devices. It suits large campuses: many buildings, each with its own distribution block, joined by a separate core.

Why not just connect every distribution pair directly to every other? Because a full mesh does not scale. With 2 blocks you need few links; with 10 blocks every new building would need links to 9 others. A core layer gives each block a fixed number of uplinks no matter how big the campus grows, and it keeps the routing between blocks simple.

### Two-tier (collapsed core)

In a **two-tier** design the core and distribution layers are merged into one pair of switches, the **collapsed core**. Access switches connect straight to it, and so do the WAN edge, the internet edge and the server farm.

Two-tier is the usual choice for a single building or a small campus. A separate core would add cost and complexity without solving a real problem. If the campus later grows to several buildings, a dedicated core can be added and the collapsed core becomes one distribution block.

? [l11-twotier] Which two layers are combined in a collapsed core design?
(x) Core and distribution
( ) Access and distribution
( ) Access and core
( ) Spine and leaf

? [l11-threetier] A university has 14 buildings, each with its own pair of distribution switches. Which design fits best?
( ) Two-tier collapsed core
(x) Three-tier with a dedicated core
( ) A single flat Layer 2 network
( ) Hub and spoke

## Layer 2 Access or Routed Access

### Layer 2 access (the traditional design)

In the traditional design the access-to-distribution links are **802.1Q trunks**, and the distribution switches provide the SVIs and default gateways. A VLAN can span several access switches. This design depends on two protocols:

- **Spanning tree** to block the loops formed by the redundant uplinks. If a VLAN spans two access switches, one uplink is blocked for that VLAN and its bandwidth is wasted.
- An **FHRP** (HSRP, VRRP or GLBP) so that the two distribution switches share one virtual gateway address.

To keep spanning tree and the FHRP working together, the root bridge for each VLAN is placed on the distribution switch that is also the active FHRP router for that VLAN. You will practise both later in this course.

> Note: The best practice for Layer 2 access is to keep each VLAN on **one** access switch. Then there is no Layer 2 loop through the access layer, the link between the distribution switches is routed, and spanning tree has very little to do. It still runs, as a safety net.

### Routed access

In a **routed access** design the uplinks from the access switches are **routed links**, and the access switches themselves are the default gateways for their VLANs. Each access switch runs a routing protocol (usually OSPF or EIGRP) to the distribution layer.

- No spanning tree loops between layers: every uplink forwards, and **equal-cost multipath** routing uses both.
- No FHRP is needed, because the gateway is on the access switch itself.
- Convergence after a link failure is fast, driven by the routing protocol rather than spanning tree.
- The trade-off: a VLAN can't span several access switches, and access switches need Layer 3 features.

? [l11-routed] In a routed access design, which device is the default gateway for user VLANs? = access switch | the access switch | the access layer switch

? [l11-stp] Why does a Layer 2 access design need spanning tree?
( ) To assign IP addresses
(x) Because the redundant uplinks create Layer 2 loops
( ) To encrypt traffic between switches
( ) Because routed links cannot carry VLANs

## Fabric and Cloud Designs

### Spine-leaf fabrics

Data centres replace the three-tier model with a **spine-leaf** design. Every **leaf** switch connects to every **spine** switch, and leaves never connect to each other. Any server is exactly two hops (leaf, spine, leaf) from any other, so latency is predictable, and the links are routed so all of them carry traffic. To add bandwidth you add a spine; to add ports you add a leaf.

### Campus fabric (SD-Access)

Cisco **SD-Access** builds a **fabric** on top of an ordinary routed campus:

- The **underlay** is the physical, routed network (routed access, usually IS-IS or OSPF) that simply gives every switch IP reachability.
- The **overlay** is a set of virtual networks carried in **VXLAN** tunnels between fabric switches. A user's subnet can appear on any access switch without stretching VLANs or running spanning tree across the campus.
- **LISP** acts as the control plane that tracks where each endpoint is, and **Cisco Catalyst Center** automates the configuration and applies group-based policy.

You will study SD-Access, VXLAN and LISP in detail in later modules. For now the key point is that the fabric keeps the hierarchical physical layout but removes Layer 2 loops from the campus.

### Cloud and hybrid designs

More and more applications run in public clouds (AWS, Azure, Google Cloud) or as SaaS (Microsoft 365, Webex). The enterprise network has to connect users to them as well as to the company's own data centre:

- **Direct internet access** at each branch sends cloud traffic straight out instead of backhauling it through headquarters.
- **SD-WAN** chooses the best path to each cloud application across several transports (MPLS, broadband, 5G).
- **Cloud-managed** networks (such as Cisco Meraki) move the management plane to the cloud: devices are configured and monitored from a dashboard, while the traffic itself still flows locally.

? [l11-spine] In a spine-leaf fabric, which switches does each leaf connect to?
( ) Only one spine
( ) The other leaves
(x) Every spine switch
( ) Only the internet edge

? [l11-underlay] In SD-Access, what is the routed physical network that gives every fabric switch IP reachability called? = underlay | the underlay

? [l11-cloudmanaged] In a cloud-managed network such as Meraki, what moves to the cloud?
( ) All user traffic
(x) The management of the devices (configuration and monitoring)
( ) The access switches themselves
( ) Spanning tree

## Summary

### What to remember

- The hierarchical model has an **access** layer (endpoints and edge security), a **distribution** layer (aggregation, gateways, policy, the L2/L3 boundary) and a **core** layer (fast transport between blocks).
- **Two-tier** (collapsed core) merges core and distribution and suits one building or a small campus. **Three-tier** adds a dedicated core so many distribution blocks scale cleanly.
- **Layer 2 access** uses trunks to the distribution, needs spanning tree and an FHRP, and should keep each VLAN on one access switch. **Routed access** moves the gateway to the access switch, removes spanning tree loops and uses ECMP on all uplinks.
- **Spine-leaf** fabrics give data centres predictable two-hop paths. **SD-Access** adds a VXLAN overlay with LISP on a routed underlay, managed by Catalyst Center. **Cloud** and **SD-WAN** designs connect users directly to cloud applications.

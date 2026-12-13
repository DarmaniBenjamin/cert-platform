---
key: 14.2
title: Controller-Based and Software-Defined Networking
description: The three planes of a network device, how controllers centralise the control plane, northbound and southbound APIs, and the overlay, underlay and fabric of SD-Access.
lab: none
labTasks: all
objectives: 5.3
---

## The Three Planes

### Every device has three jobs

A router or switch does three different kinds of work, called **planes**:

- **Data plane** (forwarding plane): moving the actual packets and frames. Looking up the destination, rewriting headers, sending the frame out of the right port. It must be extremely fast, so it runs in special hardware (ASICs).
- **Control plane**: deciding **how** to forward. Building the routing table with OSPF, the MAC table, STP, ARP. The control plane's output is what the data plane uses.
- **Management plane**: how people and tools manage the device: SSH, the CLI, SNMP, syslog, NTP, APIs.

Example: OSPF exchanging LSAs is the control plane. A packet being forwarded out of G0/1 because of the route OSPF learned is the data plane. You logging in with SSH to check it is the management plane.

![The management, control and data planes of a network device](media/ccna-three-planes.svg)

? [l142-dataplane] Forwarding a frame out of a switch port based on the MAC table is which plane? = data plane | data | forwarding plane

? [l142-ospf] OSPF neighbours exchanging routing information is part of which plane?
( ) Data plane
(x) Control plane
( ) Management plane
( ) Application plane

## Traditional vs Controller-Based Networking

### Every device thinks for itself

In a **traditional** network, every device has its own control plane. Each router runs OSPF and works out the routes on its own; each switch runs STP on its own. Engineers configure devices **one at a time** through the CLI. The network's overall behaviour is the sum of hundreds of separate configurations.

### A central brain

In **controller-based networking**, a central **controller** holds the view of the whole network and does much of the control plane work (or tells the devices how to do it). Engineers tell the **controller** what they want, and it configures every device. The devices keep their data plane and forward the traffic.

This is the idea behind **software-defined networking (SDN)**: **separating the control plane from the data plane** and centralising control in software.

? [l142-sdn] What does SDN separate and centralise?
(x) The control plane from the data plane
( ) The data plane from the physical cabling
( ) The management plane from the CLI
( ) Layer 2 from Layer 3

### Benefits and trade-offs

- **Central policy**: change a policy once and the controller applies it everywhere.
- **Network-wide view**: the controller sees the whole topology, so it can make better decisions and spot problems.
- **Automation**: the controller exposes APIs, so other software can drive the network.

The trade-off: the controller becomes critical. Controllers are usually deployed in clusters for redundancy, and in most designs the network keeps forwarding traffic even if the controller is briefly down.

## Northbound and Southbound APIs

### Talking up and talking down

A controller sits in the middle and has two kinds of interface:

![Northbound and southbound APIs around an SDN controller](media/ccna-controller-based.svg)

- **Northbound APIs** face **up**, towards applications, scripts and the engineers' tools. They're usually **REST APIs** using JSON. A script asks the controller "list every device" or "create this VLAN everywhere".
- **Southbound APIs** face **down**, towards the network devices. The controller uses them to program the devices. Examples: **OpenFlow**, **NETCONF** and **RESTCONF**, the CLI over SSH, and **SNMP**.

![A REST request and response, CRUD mapped to HTTP verbs, and response code classes](media/ccna-rest-api.svg)

![A JSON document with keys, strings, numbers, booleans, an array and objects labelled](media/ccna-json.svg)

? [l142-north] A Python script asking a controller for a list of devices uses which kind of API? = northbound | northbound api

? [l142-south] Which of these is a southbound protocol a controller can use to program devices?
( ) A REST API called by a script
(x) NETCONF
( ) A web dashboard
( ) JSON

## Cisco Controllers

### Catalyst Center and SD-Access

Cisco's enterprise controller is **Cisco Catalyst Center** (formerly **DNA Center**). It manages campus switches, routers and wireless, offers a GUI and a northbound REST API, and uses assurance data to show the health of every device and client.

Catalyst Center's flagship design is **SD-Access**, which has three parts you should be able to name:

- **Underlay**: the physical network of switches and links, with a simple routed design (typically IS-IS) whose only job is to give every switch IP reachability to every other.
- **Overlay**: virtual networks **built on top** of the underlay with tunnels (**VXLAN**). User traffic travels in the overlay, so the logical network can look different from the physical one. Segmentation policy is enforced here.
- **Fabric**: the underlay and overlay together, managed as one system by the controller.

Other Cisco examples: **Catalyst SD-WAN** (formerly Viptela) for WAN links, and **Meraki**, managed entirely from the cloud.

? [l142-underlay] In SD-Access, what is the physical network of switches and routed links called? = underlay | the underlay

? [l142-overlay] What does the overlay in SD-Access use to build virtual networks?
( ) OSPF areas
(x) VXLAN tunnels
( ) VLAN trunks only
( ) Static routes on every switch

## Lesson Summary

### What to remember

- **Data plane** forwards traffic, **control plane** decides how (routing, STP, ARP), **management plane** is how devices are managed.
- Traditional: every device has its own control plane and is configured one by one.
- Controller-based / **SDN**: control plane separated and centralised; one policy, network-wide view, APIs.
- **Northbound** APIs (REST, JSON) face applications; **southbound** (OpenFlow, NETCONF, RESTCONF, CLI, SNMP) face devices.
- SD-Access: **underlay** (physical routed network), **overlay** (VXLAN virtual networks), **fabric** (both together). Cisco Catalyst Center is the controller.

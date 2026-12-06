---
key: 1.7
title: Virtualization Fundamentals
description: How virtual machines, hypervisors, containers and VRFs let one physical device act like many, and why that matters to network engineers.
lab: none
objectives: 1.12
---

## Server Virtualization

### One server, many machines

A traditional server runs one operating system with one or two applications. Most of the time it uses only a fraction of its processor and memory, yet it still takes up rack space, power and cooling.

**Server virtualization** fixes this. A layer of software called a **hypervisor** runs on the physical server (the **host**) and divides its CPU, memory, storage and network into several **virtual machines (VMs)**. Each VM behaves like a separate computer with its own operating system, for example one VM running Windows Server for file sharing and another running Linux for a web application, all on the same hardware.

Benefits include:

- **Better use of hardware**: many VMs share one physical server.
- **Faster deployment**: a new server is created in minutes instead of ordering hardware.
- **Easier recovery and migration**: VMs can be copied, backed up, and moved between hosts.
- **Isolation**: a crash in one VM doesn't affect the others.

### Type 1 and Type 2 hypervisors

- A **Type 1 (bare-metal) hypervisor** runs directly on the server hardware. VMware ESXi and Microsoft Hyper-V are examples. This is what data centers use.
- A **Type 2 (hosted) hypervisor** runs as an application on top of a normal operating system, such as VirtualBox or VMware Workstation on a laptop. It is great for labs and testing but not for production servers.

? [l17-hypervisor] What is the software that creates and runs virtual machines called? = hypervisor | a hypervisor

? [l17-type1] Which type of hypervisor runs directly on the server hardware and is used in data centers?
(x) Type 1 (bare-metal)
( ) Type 2 (hosted)
( ) Container runtime
( ) VRF

## Networking Inside a Virtualized Server

### Virtual NICs and virtual switches

VMs still need network connections. Each VM has one or more **virtual network interface cards (vNICs)**, each with its own MAC address. The hypervisor connects the vNICs to a **virtual switch** running in software inside the host. The virtual switch forwards traffic between VMs on the same host, and sends traffic for anywhere else out through the host's **physical NICs** to the physical network.

This affects the physical network design. A single switch port connected to a virtualization host may carry traffic for dozens of VMs, often in several different VLANs, so that port is usually configured as a **trunk** (you will learn about VLANs and trunks in Module 4). Hosts are normally connected to two switches so the VMs stay online if one link or switch fails.

> [Diagram: One physical server running a hypervisor with three VMs. Each VM has a vNIC connected to a virtual switch inside the server. The virtual switch connects through two physical NICs to two physical switches.]

? [l17-vswitch] Inside a virtualized server, what connects the virtual NICs of the VMs to the host's physical NICs?
( ) A wireless LAN controller
(x) A virtual switch
( ) A Type 2 hypervisor
( ) An SFP transceiver

## Containers

### Lighter than virtual machines

**Containers** are another way to run many isolated applications on one machine, but they work differently from VMs. A VM includes a complete guest operating system. A container includes only an application and the libraries it needs, and **shares the host operating system's kernel** with the other containers.

As a result, containers:

- Start in seconds or less, rather than booting a whole operating system.
- Use far less memory and disk space than VMs.
- Package an application with everything it needs, so it runs the same way on a laptop, a server or in the cloud.

**Docker** is a widely used container engine. When an organization runs hundreds of containers across many servers, an **orchestration** platform such as **Kubernetes** starts, stops, scales and connects them automatically.

The trade-off is isolation: VMs are more strongly separated, because each has its own kernel. Containers on the same host share one kernel, so they must use the same operating system type as the host.

? [l17-container-kernel] What do containers on the same host share that virtual machines do not?
( ) Their virtual NICs
(x) The host operating system kernel
( ) Their application code
( ) A Type 1 hypervisor license

? [l17-orchestration] Which platform is commonly used to orchestrate large numbers of containers? = Kubernetes | k8s

## Network Virtualization with VRFs

### Several routers in one

Virtualization isn't only for servers. A **VRF (Virtual Routing and Forwarding)** instance splits one physical router or Layer 3 switch into several separate routing tables. Each VRF behaves like its own router: interfaces assigned to one VRF can only reach routes in that VRF.

VRFs are useful when you need to keep networks completely separate on shared equipment:

- A service provider keeps each customer's traffic separate on the same routers.
- An organization separates guest, corporate and building-management networks.
- Two customers can even use the **same IP address ranges** without conflict, because each range lives in a different routing table.

Using VRFs without the more advanced MPLS features is often called **VRF-lite**. Here is a router putting one interface into a VRF named `CUSTOMER-A`:

```cli
R1(config)# vrf definition CUSTOMER-A
R1(config-vrf)# address-family ipv4
R1(config-vrf-af)# exit-address-family
R1(config-vrf)# exit
R1(config)# interface GigabitEthernet0/1
R1(config-if)# vrf forwarding CUSTOMER-A
R1(config-if)# ip address 10.1.1.1 255.255.255.0
R1(config-if)# no shutdown
```

> Note: Assigning a VRF to an interface removes any IP address already configured on it, which is why the address is configured after `vrf forwarding`.

The VRF's routing table is viewed separately from the main (global) table with `show ip route vrf CUSTOMER-A`.

? [l17-vrf-purpose] What does a VRF allow a single router to do?
( ) Run several operating systems at once
( ) Supply power to devices over Ethernet
(x) Keep several separate routing tables, even with overlapping IP addresses
( ) Combine several physical links into one

? [l17-vrf-show] Which command shows the routing table of a VRF named CUSTOMER-A? = show ip route vrf CUSTOMER-A | sh ip route vrf CUSTOMER-A

## Lesson Summary

### What to remember

- A **hypervisor** divides one physical host into many **virtual machines**, each with its own operating system.
- **Type 1** (bare-metal) hypervisors run on hardware and are used in data centers; **Type 2** (hosted) run on a normal operating system.
- VMs connect through **vNICs** to a **virtual switch**, which reaches the network through the host's physical NICs, usually on trunk ports.
- **Containers** package an application and share the host's kernel, so they are lighter and faster than VMs but less isolated. **Kubernetes** orchestrates them at scale.
- **VRFs** give one router several independent routing tables, keeping networks separate and allowing overlapping addresses.

In the next lesson you will put Module 1 into practice: a guided, hands-on tour of a real working network in the simulator.

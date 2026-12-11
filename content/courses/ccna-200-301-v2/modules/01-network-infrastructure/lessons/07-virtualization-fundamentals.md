---
key: 1.7
title: Virtualization Fundamentals
description: How hypervisors, virtual machines and containers let one physical server act like many, and how each of them reaches the network.
lab: none
objectives: 1.2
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
( ) Kubernetes

## Networking Inside a Virtualized Server

### Virtual NICs and virtual switches

VMs still need network connections. Each VM has one or more **virtual network interface cards (vNICs)**, each with its own MAC address. The hypervisor connects the vNICs to a **virtual switch** running in software inside the host. The virtual switch forwards traffic between VMs on the same host, and sends traffic for anywhere else out through the host's **physical NICs** to the physical network.

This affects the physical network design. A single switch port connected to a virtualization host may carry traffic for dozens of VMs, often in several different VLANs, so that port is usually configured as a **trunk** (you will learn about VLANs and trunks in Module 6, and how to configure a hypervisor's port in Module 7). Hosts are normally connected to two switches so the VMs stay online if one link or switch fails.

![Virtual machines connect to a virtual switch inside the server, which uses two physical NICs](media/ccna-virtualization.svg)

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

## Containers on the Network

### How a container reaches the outside world

A container needs network access just like a VM, but it usually gets it differently. By default, Docker puts containers on a private **bridge network** inside the host: each container gets an address from a small internal range (such as `172.17.0.0/16`), and the host **translates** their traffic to its own IP address on the way out, much like a home router does with NAT.

To let users reach a service inside a container, the host **publishes a port**: traffic arriving on one of the host's ports is forwarded to the container. Here a web server in a container is published on the host's port 8080:

```cli
admin@host:~$ docker run -d --name web -p 8080:80 nginx
admin@host:~$ docker ps
CONTAINER ID   IMAGE   STATUS         PORTS                  NAMES
3f2a91c4d0e7   nginx   Up 4 seconds   0.0.0.0:8080->80/tcp   web
```

**What each part does:**

- `docker run`: create a new container and start it.
- `-d`: run it in the background ("detached"), so you get your prompt back.
- `--name web`: call the container `web`, so you can refer to it by name.
- `-p 8080:80`: publish a port. Traffic arriving at the **host** on port **8080** is passed to port **80** inside the container. The host's port always comes first.
- `nginx`: the software to run, here the nginx web server.
- `docker ps`: list the running containers. The **PORTS** column confirms the mapping: anything reaching the host on 8080 goes to the container's port 80.

Users browse to the **host's** address on port 8080, and the host passes the traffic to port 80 inside the container. From the network's point of view there is only one device on the wire: the host, with its own MAC and IP address.

> Note: Containers can also be given their own addresses on a VLAN (Docker's macvlan driver), which makes each one look like a separate device to the switch. Either way, the switch port facing a container host is configured like any server port: an access port, or a trunk if containers sit in several VLANs.

### VMs or containers?

- **Virtual machines** when you need different operating systems on one host, strong isolation between tenants, or a full server such as a domain controller or a virtual router.
- **Containers** when you want many copies of the same application, fast start-up and efficient use of memory, as in modern web services and network automation tools.

Many organisations do both: containers running **inside** virtual machines, which are running on a Type 1 hypervisor.

? [l17-publish] A web server in a container listens on port 80. The host publishes it as 8080. Which address and port do users browse to?
( ) The container's internal address on port 80
(x) The host's address on port 8080
( ) The host's address on port 80
( ) The container's internal address on port 8080

? [l17-choose] A team needs to run Windows Server and Linux side by side on one physical server. Which technology fits?
(x) Virtual machines on a hypervisor
( ) Containers sharing the host kernel
( ) A Docker bridge network
( ) Kubernetes

## Lesson Summary

### What to remember

- A **hypervisor** divides one physical host into many **virtual machines**, each with its own operating system.
- **Type 1** (bare-metal) hypervisors run on hardware and are used in data centers; **Type 2** (hosted) run on a normal operating system.
- VMs connect through **vNICs** to a **virtual switch**, which reaches the network through the host's physical NICs, usually on trunk ports.
- **Containers** package an application and share the host's kernel, so they are lighter and faster than VMs but less isolated. **Kubernetes** orchestrates them at scale.
- A container usually sits on a host **bridge network** and is reached through a **published port** on the host's address.

Next, Module 2 looks at how Ethernet frames and IPv4 addresses work, and you configure your first Cisco device.

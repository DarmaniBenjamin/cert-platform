---
key: 4.1
title: Deployment Models, Deployment Types and Edge Computing
description: Private, public, hybrid and edge deployment models; bare metal, virtual machines and containers compared; and why processing at the edge helps latency, bandwidth and resilience.
objectives: 4.1, 4.2, 4.3
---

## Where Applications Run

### Deployment models

| Model | What it is | Strengths | Trade-offs |
|---|---|---|---|
| **Private cloud** | Cloud-style self-service on infrastructure the organization owns or dedicates | Control, data residency, predictable cost at scale | You buy, run and scale the hardware |
| **Public cloud** | Shared provider infrastructure (AWS, Azure, Google Cloud), pay as you go | Elastic scale, no hardware, global reach | Ongoing cost, less control, data leaves your premises |
| **Hybrid cloud** | Private and public used together, with workloads moving between them | Keep sensitive data private, burst to public | Complexity: networking, identity and tools across both |
| **Edge** | Compute placed close to where data is produced: a branch, factory, store, cell tower | Low latency, less WAN traffic, keeps working offline | Many small sites to manage and secure |

Cloud services come in layers: **IaaS** (you get VMs and networks), **PaaS** (you deploy code onto a managed platform), **SaaS** (you use finished software, like Webex or Meraki's dashboard).

### Edge computing

Sending every sensor reading or camera frame to a distant cloud adds **latency** and uses **WAN bandwidth**. Processing at the **edge** means: faster responses (a factory robot can't wait 100 ms), less data sent upstream (send the result, not the raw video), continued operation when the WAN fails, and data that stays local for privacy. Cisco IOx lets routers and switches host edge applications in containers.

? [a41-edge] A factory's machine-vision system must react within 5 ms and keep working if the WAN goes down. Which deployment model fits?
( ) Public cloud
(x) Edge
( ) SaaS
( ) Hybrid cloud with all processing in the public cloud

## Deployment Types

### Bare metal, VMs, containers

```text
 Bare metal          Virtual machines                      Containers
+-----------+      +-------+-------+-------+            +-----+-----+-----+
|    App    |      |App    |App    |App    |            | App | App | App |
|           |      |Bins   |Bins   |Bins   |            |Bins |Bins |Bins |
|           |      |Guest OS Guest OS Guest OS          +-----+-----+-----+
|    OS     |      +-------+-------+-------+            |  Container runtime |
|           |      |      Hypervisor        |            |      Host OS       |
| Hardware  |      |       Hardware         |            |      Hardware      |
+-----------+      +------------------------+            +--------------------+
```

| | Bare metal | Virtual machine | Container |
|---|---|---|---|
| Isolation | Whole server | Full OS per VM (strong) | Shares the host kernel (process-level) |
| Size / start-up | Whole server / minutes | GBs / minutes | MBs / seconds |
| Density | One workload | Tens per host | Hundreds per host |
| Best for | Maximum performance, special hardware | Different OSes, strong isolation, legacy apps | Microservices, CI/CD, portability |

Containers package an application **with its dependencies** so it runs the same on a laptop, a server or the cloud: "it works on my machine" stops being a problem. Kubernetes orchestrates containers across many hosts.

? [a41-kernel] What do containers on the same host share that virtual machines don't? = the kernel | kernel | the host kernel | the host os kernel

? [a41-vm] An application needs Windows while the host runs Linux. Which deployment type allows that?
(x) A virtual machine
( ) A container
( ) Bare metal on the same server
( ) A serverless function on the host

## Lesson Summary

### What to remember

- **Private** (control), **public** (elastic, pay as you go), **hybrid** (both), **edge** (close to the data: latency, bandwidth, offline resilience, privacy).
- IaaS, PaaS, SaaS layers.
- **Bare metal** (performance), **VMs** (own OS, strong isolation, hypervisor), **containers** (share the kernel, light, fast, portable).

---
key: 14.1
title: Network Management Approaches
description: The five ways networks are managed - device-based, cloud-based, controller-based, automation-based and infrastructure as code - what goes wrong when everything is done by hand, and what automation changes.
lab: none
labTasks: all
objectives: 5.3
---

## Managing Networks by Hand

### One device at a time

Everything you've configured in this course, you typed into one device at a time over the CLI. That works for the three routers in a lab. Now picture a company with 400 switches that needs a new VLAN on every access port, or a security fix on every router by Friday.

Doing that by hand has real problems:

- **It's slow.** Logging in to 400 devices and typing the same commands takes days.
- **People make mistakes.** One typo in an ACL on device 237 can take a site down, and studies of outages keep finding human configuration error near the top of the list.
- **Configurations drift.** Over the years, small one-off changes make every device a little different, and nobody is sure any more what the "standard" configuration is.
- **It doesn't scale.** Networks keep growing (cloud, branch offices, IoT, Wi-Fi everywhere) but the team doesn't.

? [l141-drift] What is it called when devices slowly become different from the standard configuration over time? = configuration drift | drift

## What Automation Gives You

### Software does the repetitive work

**Network automation** means using software to configure, check and manage devices instead of typing each change by hand. The engineer describes **what** the network should look like, and a tool makes every device match. The benefits the CCNA expects you to know:

- **Speed and scale**: the same change on 400 devices in minutes.
- **Consistency**: every device is built from the same template, so there's no drift.
- **Fewer human errors**: the change is written and tested once, then applied the same way everywhere.
- **Better visibility**: tools collect data from every device continuously, so problems show up sooner.
- **Faster recovery and audits**: a device's configuration can be rebuilt from the template, and you can prove every device matches the policy.

![Configuring devices one at a time by hand compared with pushing the same change from a script](media/ccna-manual-vs-auto.svg)

? [l141-benefit] Which is a main benefit of network automation?
( ) It removes the need for routing protocols
(x) Changes are applied consistently to many devices
( ) It makes every device run the same IOS version automatically
( ) It replaces the need for IP addressing

### What it doesn't change

Automation doesn't replace the knowledge in this course. A tool will happily push a wrong subnet mask to 400 devices at once. You still need to know what a correct OSPF or VLAN configuration looks like; automation just applies your knowledge faster.

## Five Management Approaches

### From one box at a time to code

The v2.0 exam names five ways to manage a network. Most real networks mix several.

| Approach | How changes are made | Examples |
|---|---|---|
| **Device-based** | An engineer logs in to each device (CLI over SSH, or its web GUI) | Most of this course: `configure terminal` on R1, then on R2 |
| **Cloud-based** | Devices phone home to a vendor's cloud dashboard; you manage them in a browser from anywhere | Cisco **Meraki** |
| **Controller-based** | An on-premises controller holds the view of the whole network and configures the devices for you | **Catalyst Center**, a **WLC** for wireless |
| **Automation-based** | Scripts and tools push changes to many devices at once | **Python** scripts, **Ansible** playbooks |
| **Infrastructure as code** | The desired configuration lives in version-controlled files; tools make the network match them | **Ansible** or **Terraform** with **Git** |

- **Device-based** is simple and needs no extra systems, but it doesn't scale and drifts.
- **Cloud-based** needs no servers of your own and suits many small sites (shops, branches). The trade-offs are a **subscription** and reliance on the vendor's cloud for management (the network keeps forwarding if the cloud is unreachable, but you can't change it).
- **Controller-based** gives one place to set policy and see health across the campus, and the controller talks to devices through **southbound APIs**, as you'll see in the next lesson.
- **Automation-based** and **infrastructure as code** are about **how** changes are made: by software, repeatably, instead of typed by hand. They can drive devices directly or through a controller's or cloud's API.

? [l141-cloud] A retail chain manages 300 small stores' switches and access points from a vendor's web dashboard, with no servers of its own. Which approach is this?
( ) Device-based
(x) Cloud-based
( ) Controller-based
( ) Infrastructure as code

? [l141-device] An engineer connects to each router with SSH and types the commands. Which management approach is this? = device-based | device based

### Infrastructure as code

These ideas come together in **infrastructure as code**: the network's configuration is kept in text files, in **version control** (such as Git), just like software. Every change is a commit that can be reviewed by another engineer, tested in a lab first and rolled back if it goes wrong. You can always see who changed what and why.

? [l141-iac] What is it called when network configurations are kept in version-controlled files and applied by tools? = infrastructure as code | iac

### New skills for network engineers

Automation adds to what a network engineer does: reading and writing basic **Python**, understanding **APIs** and **JSON**, using **Git**, and working with tools such as **Ansible**. Many teams call this **NetDevOps**. You don't need to be a software developer, but you need to be comfortable reading a script and a data structure.

? [l141-skill] Which skill becomes more important for network engineers as networks are automated?
( ) Hand-terminating more cables
(x) Reading and writing basic scripts and APIs
( ) Configuring each device faster by hand
( ) Memorising every IOS release

## Lesson Summary

### What to remember

- Manual CLI configuration is slow, error-prone, causes **configuration drift** and doesn't scale.
- Automation gives speed, scale, **consistency**, fewer errors and better visibility.
- It doesn't replace networking knowledge: it applies it faster, mistakes included.
- **Device-based** (CLI per box), **cloud-based** (Meraki dashboard), **controller-based** (Catalyst Center, WLC), **automation-based** (scripts, Ansible) and **infrastructure as code** (versioned files + tools).
- **Infrastructure as code** keeps configurations in version control with review and rollback.

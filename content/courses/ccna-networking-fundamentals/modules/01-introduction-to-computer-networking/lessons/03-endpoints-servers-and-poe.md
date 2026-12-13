---
key: 1.3
title: Endpoints, Servers and Power over Ethernet
description: The endpoints and servers that use the network, the services servers provide, and how Power over Ethernet powers phones, cameras and access points through the network cable.
lab: none
objectives: 1.1.f, 1.1.g, 1.1.h
---

## Endpoints

### The devices at the edge

An **endpoint** is any device that sends or receives data at the edge of the network, where communication begins or ends. Endpoints are what users and the business actually care about; the rest of the network exists to connect them.

Common endpoints include:

- **User devices**: desktops, laptops, tablets and smartphones.
- **Communication devices**: IP phones and video conferencing units.
- **Shared devices**: network printers and scanners.
- **Security and building devices**: IP cameras, door access readers, alarm panels.
- **Internet of Things (IoT) devices**: sensors, smart TVs, thermostats and other small, often single-purpose devices.

Endpoints matter to a network engineer for two reasons. First, each one needs connectivity: an IP address, a working cable or wireless connection, and a path to the services it uses. Second, each one is a possible **security risk**. A forgotten IoT camera with a default password can give an attacker a way into the network, which is why later lessons cover port security, VLAN segmentation and access control.

? [l13-endpoint-example] Which of these is an endpoint?
( ) A router
( ) A Layer 2 switch
(x) An IP security camera
( ) A wireless LAN controller

## Servers

### What servers provide

A **server** is a host that provides a service to other devices, the clients. Servers are usually powerful computers running specialized software, kept in a secure server room, a data center, or the cloud.

Services you will meet throughout this course include:

- **File servers** store shared documents with permissions controlling who can open them.
- **Web servers** deliver websites and web applications.
- **Email servers** store and deliver mail.
- **DNS servers** translate names such as `www.example.com` into IP addresses.
- **DHCP servers** hand out IP addresses and settings to devices automatically.
- **Authentication servers** check usernames and passwords for users and network administrators.

### Client-server and peer-to-peer

In a **client-server** model, dedicated servers provide services and many clients use them. This is how almost every business network works, because services are centrally managed, secured and backed up.

In a **peer-to-peer** model, devices share resources directly with each other without a dedicated server, for example two laptops sharing a folder. It is simple for a couple of devices but becomes hard to secure and manage as the network grows.

> Note: One physical server can run many services at once, and today most servers run as virtual machines. You will see how that works in the virtualization lesson at the end of this module.

? [l13-dns-role] Which type of server translates a name like www.example.com into an IP address? = DNS | DNS server | a DNS server

? [l13-client-server] Why do most businesses use a client-server model rather than peer-to-peer?
( ) Client-server networks do not need switches
(x) Services can be centrally managed, secured and backed up
( ) Peer-to-peer is not allowed on Ethernet
( ) Client-server networks never need IP addresses

## Power over Ethernet

### One cable for data and power

Many endpoints sit in awkward places: access points on ceilings, cameras on outside walls, phones on every desk. Running a separate electrical outlet to each of them would be expensive. **Power over Ethernet (PoE)** solves this by delivering electrical power over the same copper Ethernet cable that carries the data.

Two terms describe the two ends of a PoE connection:

- **Power sourcing equipment (PSE)** supplies the power. This is usually a PoE switch, or a PoE injector for a single device.
- A **powered device (PD)** receives the power, such as an IP phone, AP or camera.

The switch does not simply push power down every cable. It first checks that a PoE-capable device is connected, then works out how much power it needs, so ordinary laptops plugged into the same ports are never harmed.

![A PoE switch powering an IP phone, an access point and a camera over their network cables](media/ccna-poe.svg)

### PoE standards

The PoE standards differ in how much power each port can supply. These are the values to know for the exam:

- **IEEE 802.3af (PoE)**: up to **15.4 W** per port. Enough for IP phones and basic cameras.
- **IEEE 802.3at (PoE+)**: up to **30 W** per port. Common for modern access points and pan-tilt-zoom cameras.
- **IEEE 802.3bt (PoE++)**: up to **60 W** (Type 3) or **90 W** (Type 4) per port. Used for high-power APs, video displays and some lighting. Cisco's equivalent is called **UPOE** (60 W) and **UPOE+** (90 W).

Some power is lost as heat along the cable, so the device receives slightly less than the switch supplies.

### The power budget

A PoE switch has a total **power budget** shared by all its ports. If you connect more powered devices than the budget allows, some ports will not get power. You can check usage on a Cisco switch:

```cli
Switch# show power inline
Available:370.0(w)  Used:45.4(w)  Remaining:324.6(w)

Interface Admin  Oper       Power   Device              Class Max
                            (Watts)
--------- ------ ---------- ------- ------------------- ----- ----
Gi1/0/1   auto   on         15.4    Ieee PD             3     30.0
Gi1/0/2   auto   on         30.0    Ieee PD             4     30.0
Gi1/0/3   auto   off        0.0     n/a                 n/a   30.0
```

Port `Gi1/0/1` is powering a class 3 device (such as a phone) at 15.4 W, `Gi1/0/2` a class 4 device (such as an access point) at 30 W, and `Gi1/0/3` has nothing that needs power. The switch has 324.6 W left for more devices.

? [l13-pse-term] In a PoE connection, what is the device that supplies the power called?
(x) Power sourcing equipment (PSE)
( ) Powered device (PD)
( ) Power budget
( ) PoE injector class

? [l13-poe-plus] Which PoE standard provides up to 30 W per port? = 802.3at | IEEE 802.3at | PoE+ | poe plus

? [l13-budget] Using the show power inline output above, how many watts of PoE does the switch have remaining? = 324.6 | 324.6 W | 324.6w

## Lesson Summary

### What to remember

- **Endpoints** are the devices at the edge of the network: user devices, phones, printers, cameras and IoT devices. Every endpoint needs connectivity and is a potential security risk.
- **Servers** provide services such as files, web, email, DNS, DHCP and authentication. Businesses use the **client-server** model because it is easier to manage and secure than **peer-to-peer**.
- **PoE** carries power and data on one copper cable from the **PSE** (usually a switch) to the **PD**.
- Know the standards: **802.3af** 15.4 W, **802.3at (PoE+)** 30 W, **802.3bt** 60 W or 90 W.
- A PoE switch has a shared **power budget**; check it with `show power inline`.

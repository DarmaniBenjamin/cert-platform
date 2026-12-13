---
key: 1.2
title: Network Devices and Their Roles
description: What routers, Layer 2 and Layer 3 switches, firewalls, IPS, access points and controllers each do, and where they sit in a network.
lab: none
objectives:
---

## Switches: Connecting Devices Inside a LAN

### What a Layer 2 switch does

A **switch** connects the hosts in a LAN. Every PC, printer and access point in an office typically plugs into a switch port.

![The device icons used in the diagrams throughout this course](media/ccna-devices-overview.svg)

The job of a traditional **Layer 2 switch** is to deliver each **frame** (a unit of data on a LAN) only to the port where the destination device is connected. To do that, it learns which MAC address lives on which port and keeps the result in a **MAC address table**:

```cli
Switch# show mac address-table dynamic
          Mac Address Table
-------------------------------------------

Vlan    Mac Address       Type        Ports
----    -----------       --------    -----
   1    0050.7966.6801    DYNAMIC     Gi1/0/1
   1    0050.7966.6802    DYNAMIC     Gi1/0/2
   1    0050.7966.6803    DYNAMIC     Gi1/0/3
Total Mac Addresses for this criterion: 3
```

`show mac address-table dynamic` displays the addresses the switch has learned from traffic ("dynamic" leaves out any entered by hand). Each row says: in this **VLAN**, the device with this **MAC address** is reached through this **port**.

When a frame for `0050.7966.6802` arrives, the switch looks up the table and sends it out of port `Gi1/0/2` only. The other devices never see it. This makes switched networks fast and efficient, and you will study exactly how the table is built in Module 2.

> Note: A Layer 2 switch forwards frames within a LAN using MAC addresses. On its own, it cannot move traffic between different IP networks. That is a routing job.

? [l12-switch-table] Which table does a Layer 2 switch use to decide which port a frame should leave from? = MAC address table | mac table | CAM table | mac address-table

### Layer 3 switches

A **Layer 3 switch** (also called a multilayer switch) does everything a Layer 2 switch does, and it can also **route** traffic between IP networks. Inside large campus networks, Layer 3 switches commonly route between VLANs (separate logical networks on the same switches) at very high speed, because the routing is done in specialized hardware.

A simple rule of thumb: a Layer 3 switch routes between networks inside a site, while a router usually connects the site to other sites and the internet.

? [l12-l3-switch] What can a Layer 3 switch do that a Layer 2 switch cannot?
( ) Learn MAC addresses
( ) Connect wired hosts
(x) Route traffic between different IP networks
( ) Provide wireless access

## Routers: Connecting Networks

### Choosing the path

A **router** connects different networks and forwards **packets** between them. A home router connects your home LAN to your internet provider; a branch router connects a branch LAN to the WAN.

![The front of an access switch and a branch router: ports, uplinks and the console](media/ccna-switch-router-hardware.svg)

Routers make their decisions using a **routing table**, a list of known networks and where to send traffic for each one. Here is a simplified routing table from a small office router (the codes legend at the top has been left out):

```cli
R1# show ip route
Gateway of last resort is 203.0.113.1 to network 0.0.0.0

S*    0.0.0.0/0 [1/0] via 203.0.113.1
      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks
C        192.168.1.0/24 is directly connected, GigabitEthernet0/0
L        192.168.1.1/32 is directly connected, GigabitEthernet0/0
      203.0.113.0/24 is variably subnetted, 2 subnets, 2 masks
C        203.0.113.0/30 is directly connected, GigabitEthernet0/1
L        203.0.113.2/32 is directly connected, GigabitEthernet0/1
```

`show ip route` displays the router's **routing table**: every network it knows and where to send traffic for it. The letter at the start of each line says how the router learned the route: **C** is a network connected directly to one of its ports, **L** is the router's own address on that port, and **S** is a route someone typed in by hand (static). `0.0.0.0/0` means "every other address".

The router knows the office LAN `192.168.1.0/24` is on `GigabitEthernet0/0`, and it sends anything else, including all internet traffic, to the provider at `203.0.113.1`. You will learn to read every line of this output in Module 9.

The hosts on a LAN send traffic for other networks to their **default gateway**, which is usually the router's address on that LAN (`192.168.1.1` here).

? [l12-router-role] Which device forwards packets between different networks using a routing table? = router | a router

? [l12-default-gateway] On the office LAN above, which address would the PCs use as their default gateway?
( ) 203.0.113.1
(x) 192.168.1.1
( ) 203.0.113.2
( ) 0.0.0.0

## Security Devices: Firewalls and IPS

### Firewalls and next-generation firewalls

A **firewall** controls which traffic is allowed to pass between networks, typically between a trusted internal network and the untrusted internet. Modern firewalls are **stateful**: they remember connections that started from the inside, so replies to those connections are allowed back in, while unsolicited traffic from outside is blocked.

A **next-generation firewall (NGFW)** adds deeper inspection on top of that. Typical NGFW features include:

- **Application awareness**, recognizing applications such as a video streaming service even when it uses ordinary web ports.
- **URL filtering**, blocking categories of websites.
- A built-in **intrusion prevention system**.
- **Malware protection**, checking files for known threats.

### IDS and IPS

An **intrusion prevention system (IPS)** examines traffic for patterns that match known attacks (signatures) or suspicious behavior. Because an IPS sits **inline**, directly in the traffic path, it can drop malicious traffic before it reaches its target.

An **intrusion detection system (IDS)** looks for the same things but receives only a copy of the traffic, so it can alert administrators but cannot block the attack itself.

![Layers of security from policies and the perimeter down to the data](media/ccna-defense-in-depth.svg)

? [l12-ips-inline] What allows an IPS, unlike an IDS, to block an attack?
( ) It stores a copy of every packet for later analysis
(x) It sits inline in the traffic path
( ) It replaces the need for a firewall
( ) It assigns IP addresses to hosts

? [l12-ngfw-feature] Which feature is typical of a next-generation firewall but not a basic stateful firewall?
( ) Allowing reply traffic for connections started inside
( ) Forwarding frames using MAC addresses
(x) Identifying and controlling specific applications
( ) Providing power to IP phones

## Wireless: Access Points and Controllers

### Access points

An **access point (AP)** lets wireless devices join the wired network. It converts between radio signals and Ethernet: a laptop sends data over Wi-Fi to the AP, and the AP forwards it onto the switched LAN.

Many home "routers" are really several devices in one box: a router, a small switch, a firewall and an access point. In business networks these roles are usually separate devices.

### Wireless LAN controllers and other controllers

Managing a few access points one by one is fine. Managing hundreds is not. A **wireless LAN controller (WLC)** centrally manages many **lightweight access points**: it pushes their configuration, coordinates radio channels and power, and handles roaming as users move around a building. You will see how access points plug into the switched network in Module 7.

The word **controller** also appears in automation. A network controller, such as Cisco Catalyst Center, manages switches, routers and wireless from one place using software rather than device-by-device configuration. You will compare controller-based management with the other approaches in Module 15.

? [l12-ap-role] Which device allows Wi-Fi clients to connect to the wired network? = access point | an access point | AP | wireless access point

? [l12-wlc-role] An office has 200 lightweight access points. Which device would centrally manage their configuration?
( ) A Layer 2 switch
( ) An IPS
(x) A wireless LAN controller
( ) A file server

## Lesson Summary

### Who does what

- **Layer 2 switch**: connects hosts in a LAN and forwards frames by MAC address.
- **Layer 3 switch**: switches like a Layer 2 switch and also routes between networks inside a site.
- **Router**: connects different networks and forwards packets using a routing table; it is usually the hosts' default gateway.
- **Firewall / NGFW**: permits or blocks traffic between networks; an NGFW adds application awareness, URL filtering, IPS and malware protection.
- **IPS**: inline and can block attacks; an **IDS** only detects and alerts.
- **Access point**: connects wireless clients to the wired LAN.
- **Controller**: centrally manages many devices, such as a WLC for lightweight APs.

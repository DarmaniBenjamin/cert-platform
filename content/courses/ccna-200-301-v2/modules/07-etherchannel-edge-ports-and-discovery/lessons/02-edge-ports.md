---
key: 7.2
title: Edge Ports for Every Kind of Device
description: How to configure the switch ports that connect desktops, printers, IoT devices, access points, IP phones, virtualized hosts and network appliances: the right mode and VLANs, Power over Ethernet, PortFast, and port channels with LACP.
lab: none
labTasks: all
objectives: 2.2, 2.2.a, 2.2.b, 2.2.c, 2.2.d, 2.2.e
---

## What an Edge Port Is

### The edge of the switched network

An **edge port** connects the network to something that isn't a switch: a PC, a printer, a camera, an access point, a phone, a server or a firewall. Each kind of device needs slightly different port settings, and the exam expects you to choose them. Four questions decide the configuration:

- **Access or trunk?** Does the device live in **one VLAN**, or does it carry **several** (and tag them itself)?
- **Power?** Does the device need **Power over Ethernet** from the switch?
- **Spanning tree?** Can the port skip the listening and learning wait with **PortFast**? (Yes, unless the device can bridge between ports like a switch.)
- **One link or a bundle?** Does the device connect with **several links** that should act as one, using a **port channel** with LACP?

## Desktops, Printers and IoT Devices

### One device, one VLAN

A desktop, a printer, a badge reader or a sensor belongs to exactly one VLAN and never sends tagged frames. Make the port a static **access** port in the right VLAN, and turn on PortFast so the device gets its DHCP address without waiting for spanning tree:

```cli
SW1(config)# interface fa0/10
SW1(config-if)# description PRINTER-2F
SW1(config-if)# switchport mode access
SW1(config-if)# switchport access vlan 30
SW1(config-if)# spanning-tree portfast
SW1(config-if)# spanning-tree bpduguard enable
```

`switchport mode access` stops the port negotiating a trunk with DTP. **BPDU guard** shuts the port down if someone plugs a switch into it (Module 8). Many networks put printers and IoT devices in their **own VLANs**, so an access list on the router can stop a hacked camera from reaching the servers.

Cameras, phones and small IoT devices often take their power from the switch, which brings us to PoE.

### Power over Ethernet

**PoE** sends DC power down the same copper cable as the data. The switch is the **PSE** (power sourcing equipment) and the device is the **PD** (powered device). Before sending power, the switch **detects** a valid PD, so a normal PC plugged into a PoE port is never harmed.

| Standard | Name | Power at the switch port |
|---|---|---|
| 802.3af | PoE | 15.4 W |
| 802.3at | PoE+ | 30 W |
| 802.3bt | UPOE / PoE++ (Type 3, Type 4) | 60 W, 90 W |

A switch has a **power budget** for all its ports. When the budget runs out, new devices don't get power, even though the port is up. Check it with `show power inline`:

```cli
SW1# show power inline
Available:370.0(w)  Used:45.4(w)  Remaining:324.6(w)

Interface Admin  Oper       Power   Device              Class Max
                            (Watts)
--------- ------ ---------- ------- ------------------- ----- ----
Gi1/0/1   auto   on         15.4    IP Phone 8865       3     30.0
Gi1/0/2   auto   on         30.0    AIR-AP2802I         4     30.0
Gi1/0/3   auto   off        0.0     n/a                 n/a   30.0
```

PoE is **on** (`power inline auto`) by default on a PoE switch. Turn it off on ports that should never power anything, or cap a port:

```cli
SW1(config-if)# power inline never
SW1(config-if)# power inline auto max 15400
```

![A PoE switch powering an IP phone, an access point and a camera over their network cables](media/ccna-poe.svg)

? [l72-poe-plus] What is the maximum power an 802.3at (PoE+) switch port supplies? = 30 W | 30 watts | 30w | 30

? [l72-budget] A new IP camera's port is up, but the camera won't power on. Other PoE devices on the switch work. What should you check first?
( ) The port's native VLAN
(x) The switch's remaining PoE budget with show power inline
( ) Whether the port is a trunk
( ) The camera's default gateway

## IP Phones

### A data VLAN and a voice VLAN on one access port

A desk usually has one cable: the phone plugs into the switch and the PC plugs into the phone. The port is still an **access** port, but with a **voice VLAN** as well as the data VLAN:

```cli
SW1(config)# interface fa0/5
SW1(config-if)# switchport mode access
SW1(config-if)# switchport access vlan 10
SW1(config-if)# switchport voice vlan 150
SW1(config-if)# spanning-tree portfast
```

The switch tells the phone its voice VLAN with **CDP** (Cisco phones) or **LLDP-MED** (other vendors). The phone then **tags** its own frames with VLAN 150, and passes the PC's frames through **untagged**, so they land in data VLAN 10. The phone usually takes PoE from the same port. `show interfaces fa0/5 switchport` shows both: **Access Mode VLAN: 10** and **Voice VLAN: 150**.

? [l72-voice] A port has switchport access vlan 10 and switchport voice vlan 150. Which VLAN does the PC behind the phone use?
(x) VLAN 10, untagged
( ) VLAN 150, tagged
( ) VLAN 10, tagged
( ) The native VLAN

## Wireless Access Points

### Standalone (autonomous) APs

A **standalone** AP makes its own decisions and bridges each **SSID** to a VLAN itself. With one SSID, an access port is enough. With several (say, STAFF in VLAN 10 and GUEST in VLAN 40), the AP must tag each SSID's traffic, so the switch port is a **trunk** allowing those VLANs plus a native VLAN for the AP's own management address.

### Controller-based (lightweight) APs

A **lightweight** AP joined to a **WLC** in **local mode** sends all client traffic to the controller inside a **CAPWAP** tunnel. The switch sees only the AP's own traffic, in one VLAN, so the port is an **access** port. In **FlexConnect** mode, the AP switches some SSIDs locally onto VLANs at the branch, so its port becomes a **trunk** again.

```cli
SW1(config)# interface gi1/0/2
SW1(config-if)# description AP-LOBBY (local mode)
SW1(config-if)# switchport mode access
SW1(config-if)# switchport access vlan 50
SW1(config-if)# spanning-tree portfast
```

![Autonomous APs compared with lightweight APs managed by a WLC over CAPWAP](media/ccna-wireless-architectures.svg)

![A WLC on a LAG trunk, a local-mode AP on an access port with a CAPWAP tunnel, and a FlexConnect AP on a trunk](media/ccna-wlc-connections.svg)

? [l72-ap-local] A lightweight AP in local mode tunnels all client traffic to the WLC. How should its switch port be configured?
(x) As an access port in the AP's management VLAN
( ) As a trunk allowing every SSID's VLAN
( ) As a routed port
( ) As an EtherChannel member

## Virtualized Hosts and Network Appliances

### Hypervisors

A hypervisor host runs many VMs in many VLANs. Its virtual switch (a vSwitch) tags each VM's traffic, so the physical switch port is a **trunk** limited to the VMs' VLANs. Servers usually connect with **two or more links** for bandwidth and redundancy, bundled into a **port channel** with **LACP**, so spanning tree doesn't block any of them:

```cli
SW1(config)# interface range gi1/0/11 - 12
SW1(config-if-range)# channel-group 5 mode active
SW1(config-if-range)# exit
SW1(config)# interface port-channel 5
SW1(config-if)# switchport mode trunk
SW1(config-if)# switchport trunk allowed vlan 10,20,30
SW1(config-if)# spanning-tree portfast trunk
```

`spanning-tree portfast trunk` (or `spanning-tree portfast edge trunk` on newer IOS) lets a trunk to a **host** skip the wait. Never use it on a trunk to another switch. The host's side must use **LACP** too, configured in the hypervisor's virtual switch.

### Firewalls, load balancers and routers

**Network appliances** connect in whichever way their design needs. A firewall that routes between several VLANs often uses a **trunk** (a "firewall-on-a-stick", with subinterfaces per VLAN), usually over an LACP **port channel** to two switches for redundancy. An appliance with one inside network uses an **access** port. Appliances can run spanning tree or bridge traffic, so be careful with PortFast and BPDU guard: follow the vendor's guidance.

? [l72-hypervisor] A server running many VMs in VLANs 10, 20 and 30 connects to the switch with two links. Which configuration fits best?
( ) Two access ports, one in VLAN 10 and one in VLAN 20
(x) An LACP port channel configured as a trunk allowing VLANs 10, 20 and 30
( ) Two trunks with spanning tree blocking one
( ) A routed port with an IP address in each VLAN

## Lesson Summary

### What to remember

| Device | Port mode | Extras |
|---|---|---|
| Desktop, printer, IoT | Access, one VLAN | PortFast, BPDU guard, PoE for cameras and sensors |
| IP phone (+ PC) | Access + voice VLAN | PoE, CDP or LLDP-MED, PortFast |
| Standalone AP, several SSIDs | Trunk | PoE, native VLAN for management |
| Lightweight AP, local mode | Access | PoE; CAPWAP to the WLC |
| Lightweight AP, FlexConnect | Trunk | Local switching of some SSIDs |
| Hypervisor host | Trunk, often over LACP | `spanning-tree portfast trunk` |
| Firewall or appliance | Trunk or access, often LACP | Follow the vendor's design |

- **PoE**: 802.3af 15.4 W, 802.3at (PoE+) 30 W, 802.3bt 60–90 W. Watch the **power budget** with `show power inline`.
- Make edge ports **static** (`switchport mode access` or `trunk`), never left to DTP.

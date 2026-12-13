---
key: 6.2
title: Cisco Wireless Architectures and AP Modes
description: Autonomous, cloud-managed and controller-based wireless, how lightweight APs talk to a WLC with CAPWAP, the AP modes, and how APs and controllers connect to the switched network.
lab: none
labTasks: all
objectives: 2.6, 2.7
---

## Three Architectures

### Autonomous APs

An **autonomous AP** is a self-contained device: each AP has its own configuration, SSIDs, security settings and VLAN mappings, and is managed one by one. That's fine for a few APs, but with fifty, every change has to be made fifty times, and the APs don't coordinate channels or power.

The AP connects to a switch **trunk** port, because each SSID maps to its own VLAN.

### Cloud-managed APs

**Cloud-based** APs, such as **Cisco Meraki**, are managed from a web dashboard in the cloud. The AP connects to the internet, downloads its configuration from the dashboard, and sends monitoring data back. User traffic still flows locally on your network; only management goes to the cloud.

### Lightweight APs and a WLC

In the **controller-based** (split-MAC) architecture, **lightweight APs (LAPs)** do only the real-time radio work: sending beacons, transmitting and receiving frames, and encrypting. A **WLC (Wireless LAN Controller)** does everything else:

![Autonomous APs compared with lightweight APs managed by a WLC over CAPWAP](media/ccna-wireless-architectures.svg)

- configuration of every AP, SSID and security setting from one place;
- RF management: automatic channel and power assignment;
- client authentication, roaming between APs, and QoS;
- detecting rogue APs.

The AP and WLC communicate with **CAPWAP (Control and Provisioning of Wireless Access Points)**, which builds two tunnels between each AP and the controller:

- a **control** tunnel on **UDP 5246**, encrypted with DTLS;
- a **data** tunnel on **UDP 5247**, carrying client traffic.

By default (**local mode**), all client traffic is tunnelled back to the WLC, which puts it on the right VLAN. The WLC can be a hardware appliance (such as a Catalyst 9800), a virtual machine, or embedded in a switch or AP.

? [l62-capwap] Which protocol do lightweight APs use to communicate with a WLC? = capwap

? [l62-ports] Which UDP ports does CAPWAP use for control and data?
( ) 4789 and 4790
(x) 5246 and 5247
( ) 1812 and 1813
( ) 161 and 162

? [l62-split] In the split-MAC architecture, which function stays on the lightweight AP?
(x) Sending beacons and transmitting frames in real time
( ) Choosing channels for all APs
( ) Authenticating clients against RADIUS
( ) Storing the WLAN configuration

## AP Modes

### What a lightweight AP can do

A controller-based AP can be put into one of several **modes**:

- **Local**: the default. Serves clients and tunnels all their traffic to the WLC; scans other channels in spare moments.
- **FlexConnect**: for branch offices. The AP can **switch client traffic locally** onto the branch VLANs, and keeps serving clients even if the WAN link to the WLC goes down.
- **Monitor**: doesn't serve clients; scans all channels for rogue APs and intrusions (wIPS) and for location tracking.
- **Sniffer**: captures 802.11 frames on one channel and sends them to a PC running Wireshark.
- **Rogue detector**: listens on the wired network for MAC addresses of rogue devices.
- **SE-Connect** (spectrum expert): a spectrum analyser that finds non-Wi-Fi interference.
- **Bridge / Mesh**: links APs to each other wirelessly, for outdoor or hard-to-cable areas.
- **Flex+Bridge**: FlexConnect and mesh combined.

? [l62-flex] Which AP mode lets a branch AP switch traffic locally and keep working if the WAN link to the WLC fails? = flexconnect

? [l62-sniffer] Which AP mode captures frames for analysis in Wireshark?
( ) Monitor
(x) Sniffer
( ) Rogue detector
( ) SE-Connect

## Physical Connections

### Connecting the AP

How the switch port for an AP is configured depends on where client traffic is switched:

- **Autonomous AP**: **trunk**, because the AP itself puts each SSID's traffic on its own VLAN.
- **Lightweight AP in local mode**: **access** port. Client traffic is inside the CAPWAP tunnel, so the AP needs just one VLAN, its management VLAN.
- **FlexConnect AP**: **trunk**, because it switches client traffic onto local VLANs.

Most APs are powered over the Ethernet cable with **PoE** (Power over Ethernet), so the switch port must supply enough power (802.3af, at, or bt for the latest APs).

### Connecting the WLC

A hardware WLC has several kinds of ports:

- **Distribution system (DS) ports**: the main data ports to the switched network. They are **802.1Q trunks**, because the WLC places each WLAN's clients on a VLAN. They are often bundled into one logical link with **LAG** (link aggregation). A WLC supports LAG in **mode on** only, without LACP or PAgP, so the switch must be configured with `channel-group N mode on`.
- **Service port**: out-of-band management, used for initial setup and recovery. Connects to an access port.
- **Redundancy port**: links two WLCs for high availability (stateful switchover).
- **Console port**: serial console access.

The WLC also has logical **interfaces**: the **management interface** (how APs and admins reach it), **dynamic interfaces** (one per client VLAN, mapped to WLANs), the **virtual interface** (used for DHCP relay and web authentication), and the **service-port interface**.

![A WLC on a LAG trunk, a local-mode AP on an access port with a CAPWAP tunnel, and a FlexConnect AP on a trunk](media/ccna-wlc-connections.svg)

? [l62-lap-port] Which switch port mode should connect a lightweight AP in local mode? = access | access port | access mode

? [l62-lag] Which EtherChannel mode must the switch use for a LAG to a Cisco WLC?
( ) LACP active
( ) PAgP desirable
(x) on
( ) LACP passive

? [l62-ds] Which WLC ports carry client traffic to the wired network and are configured as trunks? = distribution system | ds ports | distribution system ports

## Lesson Summary

### What to remember

- **Autonomous**: each AP stands alone; trunk port. **Cloud (Meraki)**: dashboard in the cloud. **Lightweight + WLC**: split-MAC, central control.
- **CAPWAP** tunnels: control **UDP 5246** (DTLS) and data **UDP 5247**.
- AP modes: **local** (default), **FlexConnect** (branch, local switching), **monitor**, **sniffer**, **rogue detector**, **SE-Connect**, **bridge/mesh**.
- Switch ports: LAP in local mode = **access**; FlexConnect and autonomous = **trunk**; APs use **PoE**.
- WLC: **DS ports** are trunks, often in a **LAG (mode on)**; **service port** for out-of-band management; **redundancy port** for HA.

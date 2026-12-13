---
key: 1.5
title: Network Cabling and Physical Interfaces
description: Copper and fiber cabling, single-mode versus multimode fiber, the Ethernet standards that run over them, and shared media versus point-to-point connections.
lab: none
objectives: 1.1
---

## Copper Cabling

### Twisted pair

Most connections to end devices use **unshielded twisted pair (UTP)** copper cable with **RJ-45** connectors. Inside the cable are four pairs of wires, each pair twisted together. The twisting cancels out much of the electrical interference from nearby cables and equipment.

Cables are graded in **categories**. The ones you will see most often are:

- **Cat 5e**: supports 1 Gbps up to 100 meters (328 feet). Still common in older buildings.
- **Cat 6**: supports 1 Gbps up to 100 meters (328 feet), and 10 Gbps over shorter runs (up to about 55 meters / 180 feet).
- **Cat 6a**: supports 10 Gbps up to the full 100 meters (328 feet). A common choice for new installations, especially to access points.

The key number for copper Ethernet is **100 meters (328 feet)**: that is the maximum length of a twisted-pair Ethernet link between two devices, such as a switch and a PC.

### Copper Ethernet standards

Ethernet standards have names like **1000BASE-T**. The number is the speed in Mbps, **BASE** means baseband signaling, and the letter after the dash describes the media. **T** means twisted pair:

- **100BASE-TX**: 100 Mbps (Fast Ethernet).
- **1000BASE-T**: 1 Gbps (Gigabit Ethernet), using all four pairs.
- **10GBASE-T**: 10 Gbps.

### Straight-through, crossover and Auto-MDIX

Older equipment needed different cables for different connections. A **straight-through** cable connected unlike devices (a PC to a switch), and a **crossover** cable connected like devices (a switch to a switch). Today almost every interface supports **Auto-MDIX**, which detects the cable type and adjusts automatically, so a straight-through cable works for almost everything. You should still recognize the terms for the exam.

![RJ45 wiring for straight-through and crossover cables, and single-mode and multimode fiber](media/ccna-cabling.svg)

? [l16-copper-distance] What is the maximum length of a twisted-pair Ethernet link (in meters or feet)? = 100 meters | 100 | 100 m | 100m | 100 metres | 328 feet | 328 ft | 328

? [l16-auto-mdix] What does Auto-MDIX do?
( ) Increases a copper link's speed to 10 Gbps
(x) Detects the cable type and adjusts the interface so either cable type works
( ) Converts copper signals into light
( ) Supplies power to connected devices

## Fiber Optic Cabling

### Light instead of electricity

**Fiber optic** cable carries data as pulses of light through a thin glass core. Compared with copper it supports much longer distances and higher speeds, and it is immune to electrical interference, which makes it the choice for links between buildings, between floors, and inside data centers.

There are two kinds of fiber, and the exam expects you to compare them:

- **Multimode fiber (MMF)** has a wider core (50 or 62.5 microns). Light travels along many paths (modes) through the core, which spreads the signal out over distance. It uses cheaper light sources such as LEDs or VCSEL lasers and is used for shorter distances, typically up to a few hundred meters, for example inside a building or data center.
- **Single-mode fiber (SMF)** has a very narrow core (about 9 microns), so light travels along essentially one path. It uses lasers and reaches much longer distances, up to tens of kilometers, for example between buildings, across a campus or to a service provider. The optics cost more.

### What a fiber cable looks like

![Inside a fiber cable, multimode and single-mode core sizes, and jacket colours](media/ccna-fiber-cable.svg)

Light travels in the glass **core**; the **cladding** around it reflects the light back in so it can't escape. Both fiber types have the same 125 micron cladding: only the core differs. The jacket colour usually tells you which type you are holding: **yellow** is single-mode, **orange** or **aqua** is multimode.

### Transceivers

Switches usually connect fiber through a pluggable **transceiver**, most often an **SFP** (or SFP+ for 10 Gbps), that slides into a port on the switch. The transceiver must match the fiber type and the standard. Common fiber standards include:

- **1000BASE-SX**: 1 Gbps over multimode fiber, short distances.
- **1000BASE-LX**: 1 Gbps over single-mode fiber, longer distances.
- **10GBASE-SR**: 10 Gbps over multimode fiber, short reach.
- **10GBASE-LR**: 10 Gbps over single-mode fiber, long reach (up to 10 km / 6.2 miles).

### Fiber connectors

The cable plugs in with a fiber **connector**. Four types are worth recognising:

| Connector | Looks like | Where you'll see it |
|---|---|---|
| **LC** (Lucent Connector) | Small, with a latch clip; usually a duplex pair | SFP and SFP+ transceivers: the most common today |
| **SC** (Subscriber Connector, also called Square or Standard Connector) | Square, push-pull | Patch panels, older equipment, fiber to the home |
| **ST** (Straight Tip) | Round, twist-lock bayonet | Older multimode networks |
| **MPO/MTP** (Multi-fiber Push-On; MTP is a brand of MPO) | One wide connector holding 12 or 24 fibers | 40 and 100 Gbps links in data centers |

![LC, SC, ST and MPO connectors, and an SFP with a duplex LC cable crossing transmit to receive](media/ccna-fiber-connectors.svg)

Each link uses **two fibers**, one in each direction: the transmit (**TX**) of one end must reach the receive (**RX**) of the other, which a standard duplex patch cable does for you. If a fiber link stays down, check for a reversed pair, a dirty connector, or optics that don't match (for example an SX transceiver on one end and LX on the other).

You can see the media type of each port with `show interfaces status`:

```cli
Switch# show interfaces status

Port      Name               Status       Vlan       Duplex  Speed Type
Gi1/0/1   Reception-PC       connected    10         a-full a-1000 10/100/1000BaseTX
Gi1/0/2                      notconnect   1            auto   auto 10/100/1000BaseTX
Gi1/1/1   Uplink-to-Core     connected    trunk        full   1000 1000BaseSX SFP
```

`show interfaces status` gives one line per switch port: its description (**Name**), whether something is plugged in and working (**Status**), its VLAN, duplex and speed (an `a-` in front means the value was negotiated automatically) and, in the **Type** column, the kind of port or transceiver.

Ports `Gi1/0/1` and `Gi1/0/2` are copper (10/100/1000BaseTX). Port `Gi1/1/1` is a fiber uplink using a 1000BASE-SX SFP, so it is running over multimode fiber.

? [l16-smf-distance] A company needs to connect two buildings 8 km (5 miles) apart at 10 Gbps. Which cabling fits best?
( ) Cat 6a UTP
( ) Multimode fiber
(x) Single-mode fiber
( ) Cat 5e UTP

? [l16-mmf-core] Which fiber type has the wider core and is used for shorter distances? = multimode | multimode fiber | MMF

? [l16-sfp-port] In the show interfaces status output above, which port is connected with a fiber transceiver? = Gi1/1/1 | GigabitEthernet1/1/1

? [l16-lc] Which fiber connector is small, has a latch clip and is the one normally used with SFP transceivers?
(x) LC
( ) SC
( ) ST
( ) RJ45

? [l16-yellow] A technician holds a yellow fiber patch cable. Which fiber type is it most likely to be?
( ) Multimode
(x) Single-mode
( ) Copper twisted pair

## Shared Media and Point-to-Point Connections

### Shared media and collisions

Early Ethernet connected many devices to one **shared medium**: originally a single coaxial cable, later a **hub**, which simply repeats every signal out of every port. Only one device could transmit at a time, so devices operated in **half duplex** (send or receive, never both).

If two devices transmitted at the same moment, their signals collided. Shared Ethernet handled this with **CSMA/CD** (Carrier Sense Multiple Access with Collision Detection): listen before sending, detect a collision, stop, wait a random time, and try again. All the devices sharing the medium form one **collision domain**, and the more devices there are, the more collisions and the less useful bandwidth.

### Point-to-point and full duplex

Modern Ethernet connects each device to its own switch port. Each link is **point-to-point**: only two devices, the host and the switch. With separate wire pairs for sending and receiving, both ends can send and receive at the same time, in **full duplex**. There are no collisions, so CSMA/CD is not needed, and each device gets the full speed of its link.

Each switch port is therefore its own collision domain. Links between routers, switch uplinks and WAN circuits are also point-to-point connections.

> Note: Both ends of a link must agree on speed and duplex. If one side runs full duplex and the other half duplex, the link still comes up but performs badly, with collisions and errors. You will learn to spot this in the next lesson.

? [l16-half-duplex] Which type of connection requires devices to use half duplex and CSMA/CD?
(x) Shared media, such as a hub
( ) A point-to-point link between a PC and a switch
( ) A single-mode fiber uplink
( ) A link between two routers

? [l16-full-duplex] A device that can send and receive at the same time is operating in which duplex mode? = full | full duplex | full-duplex

## Lesson Summary

### What to remember

- **UTP copper** with RJ-45: Cat 5e and Cat 6 for 1 Gbps, Cat 6a for 10 Gbps at full length. Maximum twisted-pair link length is **100 meters (328 feet)**.
- Standards: 100BASE-TX, 1000BASE-T, 10GBASE-T over copper; the **T** means twisted pair.
- **Multimode fiber**: wider core, cheaper optics, shorter distances. **Single-mode fiber**: narrow core, lasers, long distances up to tens of kilometers.
- Fiber connects through transceivers such as **SFP/SFP+**; know 1000BASE-SX/LX and 10GBASE-SR/LR.
- Recognise the connectors: **LC** (Lucent Connector: small, latch, used on SFPs), **SC** (Subscriber Connector: square), **ST** (Straight Tip: round, bayonet), **MPO** (Multi-fiber Push-On: many fibers). A fiber link needs TX connected to RX.
- **Shared media** (hubs) means half duplex, collisions and CSMA/CD. **Point-to-point** switched links run full duplex with no collisions.
- Both ends of a link must match **speed and duplex**.

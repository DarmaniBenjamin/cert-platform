---
key: 6.1
title: Wireless Principles
description: How Wi-Fi uses radio frequency, the 2.4, 5 and 6 GHz bands, non-overlapping channels, SSIDs and BSSIDs, 802.11 frame types and format, and why wireless traffic must be encrypted.
lab: none
labTasks: all
objectives: 1.11, 1.11.a, 1.11.b, 1.11.c, 1.11.d
---

## Radio Frequency

### Wi-Fi is shared radio

A wired switch gives every device its own full-duplex link. Wi-Fi is different: every device in range shares the same **radio frequency (RF)** channel, like people in one room taking turns to speak. Only one device can transmit on a channel at a time, so wireless is **half duplex**, and devices use **CSMA/CA** (collision avoidance): they listen, wait a random time, then transmit, and expect an acknowledgment for every frame.

Wireless LANs are defined by the **IEEE 802.11** family of standards and certified by the **Wi-Fi Alliance**:

- **802.11n (Wi-Fi 4)**: 2.4 and 5 GHz.
- **802.11ac (Wi-Fi 5)**: 5 GHz only.
- **802.11ax (Wi-Fi 6 and 6E)**: 2.4 and 5 GHz; 6E adds **6 GHz**.
- **802.11be (Wi-Fi 7)**: 2.4, 5 and 6 GHz.

### Signal behaviour

Radio waves weaken with distance and are changed by everything they meet:

- **Absorption**: walls, water and people soak up the signal.
- **Reflection**: metal surfaces bounce it, causing **multipath** (several copies arriving at slightly different times).
- **Refraction** and **scattering**: the signal bends or spreads through materials and rough surfaces.
- **Interference**: microwave ovens, Bluetooth and neighbouring networks on the same channel.

Signal strength is measured in **dBm**. Values are negative: **-30 dBm** is excellent, **-67 dBm** is a common minimum for voice and video, and **-90 dBm** is barely usable. The **SNR** (signal-to-noise ratio) is how far the signal is above the background noise.

![How radio signals behave: absorption, reflection, refraction, scattering and interference](media/ccna-rf-behaviour.svg)

? [l61-half] Is a Wi-Fi channel half duplex or full duplex? = half | half duplex

? [l61-csma] Which access method do 802.11 devices use?
( ) CSMA/CD
(x) CSMA/CA
( ) Token passing
( ) Full-duplex switching

? [l61-dbm] Which signal strength is the strongest?
(x) -45 dBm
( ) -67 dBm
( ) -80 dBm
( ) -92 dBm

## Bands and Channels

### 2.4 GHz

The **2.4 GHz** band travels further and goes through walls better, but it is crowded and has only enough room for **three non-overlapping 20 MHz channels: 1, 6 and 11** (in North America). Neighbouring access points should use different channels from this set. Two APs on channels 1 and 3 interfere with each other more than two APs both on channel 1, because overlapping channels can't even coordinate their turns.

![Overlapping 2.4 GHz channels, with 1, 6 and 11 highlighted as the non-overlapping set](media/ccna-24ghz-channels.svg)

### 5 GHz and 6 GHz

The **5 GHz** band has many more non-overlapping channels (around 20 to 25, depending on the country), so APs can be placed closer together without interfering. It has a shorter range than 2.4 GHz. Channels can be **bonded** (40, 80 or 160 MHz) for more speed, at the cost of fewer channels.

The **6 GHz** band (Wi-Fi 6E and 7) adds up to 59 more 20 MHz channels and is used only by newer devices, so it is far less crowded. WPA3 is mandatory there.

> Note: When designing coverage, adjacent APs should overlap by about 15–20 % so clients can roam, while using different channels so they don't interfere.

? [l61-nonoverlap] Which three 2.4 GHz channels don't overlap in North America? = 1, 6 and 11 | 1, 6, 11 | 1 6 11

? [l61-5ghz] Why is 5 GHz usually preferred for a dense office?
( ) It travels further through walls
(x) It has many more non-overlapping channels
( ) Older devices only support 5 GHz
( ) It doesn't need encryption

## SSIDs and Service Sets

### Names for a wireless network

- **SSID (Service Set Identifier)**: the network name users see, such as `CORP` or `GUEST`, up to 32 characters. One AP can advertise several SSIDs, each mapped to a different VLAN.
- **BSS (Basic Service Set)**: one AP and its clients. It is identified by the **BSSID**, the AP radio's MAC address for that SSID.
- **ESS (Extended Service Set)**: several APs advertising the same SSID on a shared wired network, so clients can **roam** between them.
- **IBSS** (ad hoc): devices talking directly without an AP.

The AP announces each SSID in **beacon** frames, about ten times a second. Hiding the SSID (not putting it in beacons) is **not** a security feature: the name is still visible in clients' probe requests.

The area an AP covers is its **BSA (basic service area)** or cell. An AP connects its wireless clients to the wired **distribution system (DS)**, normally an Ethernet switch.

![A BSS with one AP, and an ESS of two APs on the same SSID that a client roams between](media/ccna-service-sets.svg)

? [l61-bssid] What uniquely identifies one AP radio's basic service set? = bssid | the bssid

? [l61-ess] Several APs advertise the same SSID so users can roam between them. What is this called?
( ) BSS
(x) ESS
( ) IBSS
( ) DS

## Wi-Fi Frames (802.11)

### Three types of frame

Wi-Fi sends three types of frame, and the **Type** and **Subtype** bits at the start of every frame say which one it is:

| Type | Purpose | Examples (subtypes) |
|---|---|---|
| Management | Find, join and leave a network | Beacon, probe request and response, authentication, association request and response, reassociation, disassociation, deauthentication |
| Control | Help deliver frames on the shared radio | RTS, CTS, ACK |
| Data | Carry user traffic | Data, QoS data |

Because radio is half duplex and collisions can't be detected, every unicast data frame is **acknowledged** with an ACK; if no ACK comes back, the sender retransmits and sets the **Retry** bit.

### Joining a network

A client joins a BSS with management frames, in this order:

1. **Probe**: the client sends a probe request (or listens for beacons) and the AP answers with a probe response listing its SSID and capabilities.
2. **Authentication**: an open-system exchange (802.11 authentication, not a password check).
3. **Association**: the client sends an association request and the AP replies with an association response and an association ID.

With WPA2 or WPA3, the real security comes next: 802.1X/EAP or the passphrase exchange, then the four-way handshake that creates the encryption keys.

### The frame format

![The 802.11 frame: the MAC header fields, and the 11 sub-fields of Frame Control](media/ccna-80211-frame.svg)

| Field | Size | What it does |
|---|---|---|
| Frame Control (FC) | 2 bytes | Protocol version, **Type** and **Subtype** (management, control or data, and which one), plus the To DS, From DS, More Fragments, Retry, Power Management, More Data, Protected and Order flags |
| Duration/ID | 2 bytes | How long the medium will be busy, so other stations wait (or a power-save association ID) |
| Address 1 to 4 | 6 bytes each | Receiver, transmitter, and source or destination; Address 4 is used only between two APs (a wireless bridge) |
| Sequence Control | 2 bytes | Sequence and fragment numbers, to put fragments in order and spot duplicates |
| Frame body | 0 to 2312 bytes | The payload, encrypted when Protected is set |
| FCS | 4 bytes | Frame check sequence: a CRC to detect corrupted frames, as in Ethernet |

The **To DS** and **From DS** bits say which way a data frame is going relative to the wired network (the distribution system). A frame from a client to the AP has **To DS = 1**: Address 1 is the AP's **BSSID**, Address 2 the client, Address 3 the final destination. A frame from the AP to a client has **From DS = 1**: Address 1 is the client, Address 2 the BSSID, Address 3 the original source.

? [wl-fc-type] Which field of an 802.11 frame shows whether it is a management, control or data frame?
(x) Frame Control
( ) Duration/ID
( ) Sequence Control
( ) FCS

? [wl-ack-type] An ACK frame belongs to which 802.11 frame type?
( ) Management
(x) Control
( ) Data

? [wl-join-order] In what order does a client join an AP?
( ) Association, probe, authentication
(x) Probe, authentication, association
( ) Authentication, association, probe
( ) Probe, association, authentication

## Encryption

### Why it's essential

Anyone within range can receive radio frames, so wireless traffic must be **encrypted**. The CCNA expects you to know the main generations, covered fully in Lesson 6.3:

- **WEP**: broken, never use it.
- **WPA**: a temporary fix using TKIP; deprecated.
- **WPA2**: AES encryption with **CCMP**; still the most common.
- **WPA3**: AES with **GCMP**, stronger authentication (SAE) and mandatory protected management frames.

Each can use a shared password (**Personal**, PSK or SAE) or individual logins checked by a RADIUS server (**Enterprise**, 802.1X).

? [l61-wep] Which wireless security option should never be used because it is broken? = wep

## Lesson Summary

### What to remember

- Wi-Fi is **802.11**, shared and **half duplex**, using **CSMA/CA**.
- RF suffers absorption, reflection, refraction, scattering and interference; strength in **dBm** (closer to 0 is stronger).
- 2.4 GHz: longer range, only **channels 1, 6 and 11** don't overlap. 5 GHz: many channels. 6 GHz: Wi-Fi 6E/7 only.
- **SSID** = network name; **BSSID** = AP radio MAC; **ESS** = many APs, one SSID, roaming.
- Always encrypt: **WPA2** or **WPA3**, never WEP.

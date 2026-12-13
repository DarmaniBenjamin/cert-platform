---
key: 6.3
title: Wireless Security and Configuring a WLAN
description: WPA, WPA2 and WPA3, Personal versus Enterprise authentication, and how to create a WPA2-PSK WLAN step by step in the wireless controller's web interface.
lab: none
labTasks: all
objectives: 5.9, 2.9, 5.10
---

## Wireless Security Protocols

### Three jobs

Wireless security has to do three things:

- **Authentication**: only allowed users and devices join.
- **Encryption**: no one can read frames captured from the air.
- **Integrity**: frames can't be changed in transit (a **MIC**, message integrity check, is added to each frame).

### The generations

- **WEP**: RC4 encryption with static keys. Cracked in minutes. **Never use it.**
- **WPA** (2003): a stopgap using **TKIP**, which could run on old WEP hardware. Deprecated.
- **WPA2** (2004): **AES** encryption with **CCMP** for integrity. The standard for many years and still very common.
- **WPA3** (2018): **AES** with **GCMP** and stronger key sizes, **SAE** instead of PSK for personal networks, and **Protected Management Frames (PMF)** to stop attackers forging disconnect messages.

**SAE (Simultaneous Authentication of Equals)** fixes WPA2-Personal's main weakness: with WPA2-PSK, an attacker who captures one handshake can guess passwords offline as fast as their computer allows. SAE makes every guess require a live exchange with the AP, and it gives **forward secrecy**: learning the password later doesn't decrypt traffic captured earlier.

? [l63-wpa2-cipher] Which encryption and integrity method does WPA2 use?
( ) RC4 and TKIP
(x) AES and CCMP
( ) AES and GCMP
( ) DES and MD5

? [l63-sae] Which WPA3 method replaces the pre-shared key in personal mode? = sae | simultaneous authentication of equals

? [l63-pmf] Which WPA3 feature stops attackers forging deauthentication frames? = pmf | protected management frames

## Personal and Enterprise

### Shared password or individual login

Each WPA version has two modes:

- **Personal**: everyone uses the same **pre-shared key (PSK)** (WPA2) or password with SAE (WPA3). Simple, but when one person leaves, the key must be changed on every device.
- **Enterprise**: every user logs in with their **own** credentials using **802.1X**. The AP or WLC is the **authenticator**: it passes the user's credentials, inside **EAP**, to a **RADIUS** server (the **authentication server**, such as Cisco ISE), which checks them against a directory like Active Directory. The client is the **supplicant**.

Common EAP methods include **PEAP** (username and password inside a TLS tunnel), **EAP-TLS** (certificates on both client and server, the most secure), and **EAP-FAST** (Cisco).

![WPA Personal with one shared passphrase compared with WPA Enterprise using a supplicant, authenticator and RADIUS server](media/ccna-wpa-modes.svg)

? [l63-enterprise] In WPA2-Enterprise, which server checks the user's credentials? = radius | a radius server

? [l63-8021x-roles] In 802.1X, what is the role of the wireless client?
(x) Supplicant
( ) Authenticator
( ) Authentication server
( ) Relay agent

## Creating a WLAN in the GUI

### The scenario

The CCNA exam shows screenshots of a WLC's web interface and asks what a setting does, or which settings produce a working WLAN. In the AireOS-style GUI (WLC 3504/5520, used in the exam topics), creating a WLAN with WPA2-PSK goes like this.

### Step 1: a dynamic interface for the VLAN

Clients of the new WLAN need a VLAN and subnet. Under **Controller › Interfaces › New**, create a **dynamic interface**:

- **Interface Name**: `guest`
- **VLAN Id**: 30
- **IP Address**, **Netmask** and **Gateway**: an address for the WLC in VLAN 30, for example 192.168.30.2 /24 with gateway 192.168.30.1.
- **Port Number**: the distribution system port (or the LAG).
- **Primary DHCP Server**: the DHCP server for that subnet. The WLC relays clients' DHCP requests to it.

The switch port to the WLC must be a trunk that allows VLAN 30.

### Step 2: the WLAN

Under **WLANs › Create New › Go**:

- **Type**: WLAN
- **Profile Name**: an internal name, such as `GUEST-WLAN`
- **SSID**: the name users see, such as `GUEST`
- **ID**: a number from 1 to 512 (only IDs 1–16 are advertised by default AP groups)

Then on the WLAN's **General** tab:

- **Status**: tick **Enabled**. A common mistake is leaving the WLAN disabled.
- **Interface/Interface Group(G)**: choose `guest`, mapping the SSID to VLAN 30.
- **Radio Policy**: All, or limit it to 2.4/5 GHz.
- **Broadcast SSID**: ticked, so the SSID appears in beacons.

### Step 3: security

On **Security › Layer 2**:

- **Layer 2 Security**: **WPA+WPA2**
- **WPA2 Policy**: ticked, with **AES** encryption (untick WPA and TKIP)
- **Authentication Key Management**: tick **PSK**, untick **802.1X**
- **PSK Format**: ASCII, and type the passphrase (8–63 characters)

For WPA2-Enterprise you would tick **802.1X** instead and, under **Security › AAA Servers**, choose the RADIUS server defined in **Security › RADIUS › Authentication**.

### Step 4: QoS and Advanced

- **QoS** tab: **Quality of Service**: Silver (best effort) is the default; Platinum is for voice, Gold for video, Bronze for background traffic.
- **Advanced** tab: options such as **Allow AAA Override**, **FlexConnect Local Switching**, the **client exclusion** timeout, and the **session timeout**.

Click **Apply**. Clients can now see the SSID, authenticate with the passphrase, get an address in 192.168.30.0/24, and reach the network.

? [l63-disabled] Clients can't see a new SSID, although all settings look correct. What is the most common cause?
( ) The PSK is too long
(x) The WLAN's Status is not set to Enabled
( ) QoS is set to Silver
( ) The WLAN ID is 1

? [l63-interface] Which WLC setting maps a WLAN's clients to a VLAN? = interface | the interface | interface/interface group

? [l63-akm] To configure WPA2-Personal, which authentication key management option is ticked? = psk

? [l63-platinum] Which WLC QoS level is meant for voice traffic?
(x) Platinum
( ) Gold
( ) Silver
( ) Bronze

## Lesson Summary

### What to remember

- **WEP** broken; **WPA** (TKIP) deprecated; **WPA2** = AES + **CCMP**; **WPA3** = AES + **GCMP**, **SAE**, **PMF**, forward secrecy.
- **Personal** = one shared key (PSK/SAE). **Enterprise** = **802.1X**: supplicant, authenticator (AP/WLC), **RADIUS** server, using EAP (PEAP, EAP-TLS, EAP-FAST).
- WLC GUI: create a **dynamic interface** (VLAN, IP, DHCP server), then **WLANs › Create New** (profile, SSID, ID), set **Status: Enabled** and the **interface**, then **Security › Layer 2: WPA2, AES, PSK** with the passphrase.
- QoS levels: **Platinum** (voice), **Gold** (video), **Silver** (default), **Bronze** (background).

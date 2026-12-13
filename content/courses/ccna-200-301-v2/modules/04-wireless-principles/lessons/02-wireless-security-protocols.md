---
key: 4.2
title: Wireless Security Protocols
description: WEP, WPA, WPA2 and WPA3, Personal versus Enterprise authentication with 802.1X, choosing the right protocol, and the security problems that stop clients joining.
lab: none
labTasks: all
objectives: 1.5.c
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

## Choosing the Right Protocol

### What to use today

- **New networks**: **WPA3**. Use **WPA3-Personal (SAE)** for a small office or home, and **WPA3-Enterprise** wherever users have their own accounts.
- **Older clients**: some printers, scanners and IoT devices only support WPA2. **WPA3 transition mode** (also called WPA2/WPA3 mixed mode) advertises both on one SSID, so new devices use SAE and old ones use WPA2-PSK.
- **Never** WEP or WPA with TKIP. If a device only supports them, it needs replacing or its own isolated network.

A **guest network** usually has a separate SSID in its own VLAN, often with a web login page (a **captive portal**), so visitors reach the internet but not the company network.

? [l63-transition] An office has new laptops that support WPA3 and old printers that only support WPA2. Which setting lets both join one SSID?
( ) WPA3-only with SAE
(x) WPA3 transition mode (WPA2/WPA3 mixed)
( ) WEP for the printers
( ) Turning off the SSID broadcast

## When Security Stops a Client Joining

### Symptoms and causes

Most wireless "connectivity" tickets are really **authentication** problems. What the user sees points to the cause:

- **"Can't connect to this network"** straight after typing the passphrase: a **wrong PSK**. The 4-way handshake fails, and the client never gets an IP address.
- **The SSID appears, but the device never offers a password box, or refuses to join**: the client doesn't support the SSID's security. An old device can't join a **WPA3-only** SSID, and a device whose saved profile says WPA2 may refuse when the SSID changes to WPA3.
- **Enterprise login fails, or the device warns about a certificate**: an **802.1X** problem. Wrong username or password, an expired account, or the client doesn't trust the RADIUS server's certificate. The RADIUS server's log says which.
- **Joined, but no internet**: security worked. Now it's an IP problem (DHCP, gateway or DNS), which Module 5 troubleshoots.

> Note: A wireless client that has joined but has a **169.254.x.x** address passed authentication and then failed DHCP. Don't change the Wi-Fi security; troubleshoot DHCP.

On the client, the saved network profile shows what it expects. On Windows, `netsh wlan show profiles` lists them and `netsh wlan show interfaces` shows the current SSID, authentication and cipher:

```cli
C:\> netsh wlan show interfaces

    Name                   : Wi-Fi
    State                  : connected
    SSID                   : OFFICE
    Radio type             : 802.11ax
    Authentication         : WPA3-Personal
    Cipher                 : CCMP
    Signal                 : 82%
```

`netsh wlan show interfaces` asks Windows about its wireless adapter ("wlan" means wireless LAN). The lines to read are **SSID** (which network it joined), **Authentication** (the security it used) and **Signal**. `netsh wlan show profiles` lists the Wi-Fi networks the PC has saved.

? [l63-wrong-psk] A user types the Wi-Fi passphrase and immediately sees "can't connect to this network". What is the most likely cause?
(x) The pre-shared key is wrong
( ) The DHCP pool is full
( ) The default gateway is down
( ) The DNS server is unreachable

? [l63-apipa-wifi] A laptop joins the WPA2 SSID but gets 169.254.10.7. Which part has failed?
( ) Wireless authentication
( ) The PSK
(x) DHCP, after authentication succeeded
( ) The radio band

? [l63-old-device] An old scanner can see the SSID but can't join since the network was changed to WPA3-only. What fixes it while keeping WPA3 for everyone else?
( ) Switch the SSID back to WEP
(x) Turn on WPA3 transition mode, or give the scanner a separate WPA2 SSID
( ) Hide the SSID
( ) Move the scanner to 2.4 GHz

## Lesson Summary

### What to remember

- **WEP** broken; **WPA** (TKIP) deprecated; **WPA2** = AES + **CCMP**; **WPA3** = AES + **GCMP**, **SAE**, **PMF**, forward secrecy.
- **Personal** = one shared key (PSK/SAE). **Enterprise** = **802.1X**: supplicant, authenticator (AP/WLC), **RADIUS** server, using EAP (PEAP, EAP-TLS, EAP-FAST).
- Use **WPA3** where clients support it; **transition mode** lets WPA2-only devices join the same SSID.
- A **wrong PSK** fails straight away; a client that **can't do the SSID's security** won't join; **802.1X** failures show in the RADIUS log; a **169.254** address after joining is a **DHCP** problem, not a Wi-Fi one.

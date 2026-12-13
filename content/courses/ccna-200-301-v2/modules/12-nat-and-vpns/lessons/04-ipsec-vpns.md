---
key: 12.4
title: IPsec VPNs
description: How VPNs protect traffic across the internet, what IPsec provides, and the difference between site-to-site and remote access VPNs.
lab: none
labTasks: all
objectives: 4.5
---

## Why VPNs?

### Private traffic over a public network

A company with an office in St. George's and another in Brooklyn could rent a private line between them, but that's expensive. The internet is cheap and everywhere, but anyone along the path could read or change the traffic. A **VPN (virtual private network)** builds an encrypted **tunnel** across the internet so the two ends behave as if they were on a private link.

A VPN protects traffic in four ways:

- **Confidentiality**: encryption, so a captured packet is unreadable.
- **Integrity**: a hash proves the packet wasn't changed on the way.
- **Authentication**: each end proves who it is, with a pre-shared key or certificates.
- **Anti-replay**: sequence numbers stop an attacker resending captured packets.

? [l124-why] What does a VPN build across the internet between two sites? = an encrypted tunnel | a tunnel | encrypted tunnel | tunnel

## IPsec

### A framework, not one protocol

**IPsec** is a framework of protocols that protects IP packets:

- **IKE (Internet Key Exchange)** negotiates the security settings and creates the keys. It first builds a secure channel between the two peers, then uses it to agree the keys for the actual data.
- **ESP (Encapsulating Security Payload)**, IP protocol 50: encrypts **and** authenticates the data. This is what almost every VPN uses.
- **AH (Authentication Header)**, IP protocol 51: authenticates but does **not** encrypt. Rarely used, and it doesn't work through NAT.

Common building blocks: **AES** for encryption, **SHA** for integrity hashes, **Diffie-Hellman** to agree keys over an untrusted network without ever sending the key itself.

? [l124-esp] Which IPsec protocol provides encryption?
(x) ESP
( ) AH
( ) IKE
( ) GRE

? [l124-dh] Which algorithm lets two peers agree a secret key without sending the key itself? = diffie-hellman | diffie hellman | dh

### Tunnel mode and transport mode

- **Tunnel mode** encrypts the **whole original packet** and adds a new IP header with the two VPN gateways' addresses. Used between sites, so the internal addresses are hidden.
- **Transport mode** encrypts only the **payload** and keeps the original IP header. Used when the two hosts themselves are the endpoints.

### IPsec and GRE

Plain IPsec only carries unicast IP. Routing protocols such as OSPF use **multicast**, so to run them over a VPN, companies use **GRE over IPsec**: GRE builds the tunnel and carries any kind of traffic, and IPsec encrypts the GRE packets. Cisco's **DMVPN** builds on this to connect many branches without configuring every tunnel by hand.

? [l124-gre] Why is GRE added to an IPsec site-to-site VPN?
( ) To make the encryption stronger
(x) To carry multicast traffic such as routing protocol updates
( ) To replace IKE
( ) To translate private addresses

## Site-to-Site and Remote Access

### Site-to-site VPNs

A **site-to-site VPN** joins whole networks. The VPN runs between two gateways (routers or firewalls) at each office. The PCs behind them don't run any VPN software and don't even know the tunnel exists; they send traffic to their default gateway, and the gateway encrypts it if it's going to the other site.

![A site-to-site IPsec VPN between two offices](media/ccna-ipsec-site-to-site.svg)

### Remote access VPNs

A **remote access VPN** connects **one user's device** to the company network, for staff working from home or a hotel. The device runs a **VPN client**, such as Cisco **AnyConnect** (Secure Client), and connects to a VPN gateway or firewall at the office. Two common types:

- **TLS/SSL VPN**: uses TLS, the same protection as HTTPS, usually on TCP 443, so it gets through almost any hotel firewall. The most common choice today. A **clientless** version runs in the web browser for a few web apps.
- **IPsec remote access**: uses IPsec from the client.

The gateway usually checks the user with AAA (often RADIUS and MFA) and can push a policy such as **split tunnelling**: only company traffic goes through the tunnel, internet browsing goes straight out.

![A remote worker connecting to the office through an encrypted VPN tunnel](media/ccna-remote-vpn.svg)

? [l124-s2s] In a site-to-site VPN, what do the PCs behind the gateways need to run?
(x) Nothing; the gateways handle the VPN
( ) A VPN client such as AnyConnect
( ) A web browser plug-in
( ) An IPsec driver on each PC

? [l124-tls] Which kind of remote access VPN normally uses TCP port 443? = tls | ssl | tls vpn | ssl vpn | tls/ssl

## Lesson Summary

### What to remember

- VPNs give **confidentiality, integrity, authentication and anti-replay** over the internet.
- **IPsec**: IKE negotiates keys, **ESP** encrypts and authenticates, AH only authenticates.
- **Tunnel mode** (whole packet, between gateways) vs **transport mode** (payload only).
- **GRE over IPsec** carries multicast and routing protocols; DMVPN scales it.
- **Site-to-site**: gateway to gateway, nothing on the PCs. **Remote access**: client to gateway, often TLS/SSL (AnyConnect) on port 443.

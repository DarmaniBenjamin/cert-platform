---
key: 6.2
title: Planes, IP Services, Ports and Application Connectivity
description: The management, control and data planes, DHCP, DNS, NAT, SNMP and NTP, the port numbers to know, and how NAT, blocked ports, proxies, VPNs and network constraints such as latency and bandwidth affect applications.
objectives: 6.5, 6.6, 6.7, 6.8, 6.9
---

## Three Planes

### Every device has three jobs

- **Data plane**: forwards user traffic (frames and packets) in hardware, as fast as possible.
- **Control plane**: decides **how** to forward: routing protocols (OSPF, BGP), spanning tree, ARP; builds the tables the data plane uses.
- **Management plane**: how people and tools **manage** the device: SSH, SNMP, NETCONF, RESTCONF, syslog.

Automation tools work through the **management plane**; SDN controllers centralize parts of the **control plane**.

? [a62-mgmt] NETCONF and SSH sessions to a router use which plane? = management | management plane | the management plane

## IP Services

### Five to know

| Service | What it does | Port |
|---|---|---|
| **DHCP** | Gives hosts an address, mask, gateway and DNS server automatically | UDP 67/68 |
| **DNS** | Resolves names to addresses | UDP/TCP 53 |
| **NAT** | Translates private addresses to public ones (PAT shares one address using ports) | — |
| **SNMP** | Monitoring: managers poll agents and receive traps | UDP 161, traps 162 |
| **NTP** | Keeps clocks in sync, so logs and certificates line up | UDP 123 |

## Ports to Know

| Protocol | Port |
|---|---|
| SSH | TCP 22 |
| Telnet | TCP 23 |
| HTTP | TCP 80 |
| HTTPS (and RESTCONF) | TCP 443 |
| NETCONF | TCP 830 |

? [a62-telnet] Which port does Telnet use? = 23 | tcp 23

? [a62-ntp] Which service keeps device clocks synchronized? = ntp

## When an Application Can't Connect

### Common causes

- **NAT**: a server behind NAT is unreachable from outside without a static NAT or port forward; some protocols that embed addresses in their payload break through NAT; an API that whitelists client IPs sees the NAT's public address, not the client's.
- **Blocked port**: a firewall or ACL drops the application's port. Symptom: `ping` works but the connection times out. Test the port itself (`nc -vz host 443`, `curl -v https://host`).
- **Proxy**: corporate traffic must go through a proxy; scripts need `HTTPS_PROXY` set, and a TLS-inspecting proxy can cause certificate errors.
- **VPN**: split tunnelling may send traffic the wrong way; overlapping address ranges; a VPN's DNS servers may not resolve internal names.

Work through them in order: does the name **resolve** (`nslookup`)? Is the host **reachable** (`ping`, `traceroute`)? Is the **port** open (`nc -vz host 443`)? Does the **application** answer (`curl -v`)? The first step that fails tells you which layer to fix.

### Network constraints

- **Latency** (delay): chatty applications making many sequential calls suffer most; real-time voice and video need low latency.
- **Jitter**: variation in delay; voice and video need buffers.
- **Bandwidth**: limits throughput; large transfers or many users saturate links.
- **Packet loss**: TCP retransmits and slows down; UDP media degrades.

Design to the constraint: batch API calls, cache results, compress, use QoS for real-time traffic, place processing at the **edge**.

? [a62-blocked] Ping to an API server works, but the HTTPS connection times out. What's the most likely cause?
( ) Wrong default gateway
(x) TCP port 443 is blocked by a firewall or ACL
( ) DNS isn't resolving the name
( ) The server's MAC address changed

## Lesson Summary

### What to remember

- **Data** (forward), **control** (decide: routing protocols), **management** (SSH, SNMP, NETCONF) planes.
- DHCP (67/68), DNS (53), NAT, SNMP (161/162), NTP (123).
- SSH **22**, Telnet **23**, HTTP **80**, HTTPS/RESTCONF **443**, NETCONF **830**.
- App failures: **NAT**, **blocked ports** (ping OK, connection fails), **proxies**, **VPN** routing and DNS.
- Constraints: **latency**, **jitter**, **bandwidth**, **loss**: batch, cache, compress, QoS, edge.

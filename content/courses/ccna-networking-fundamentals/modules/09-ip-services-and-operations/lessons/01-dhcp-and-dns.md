---
key: 9.1
title: DHCP and DNS
description: How DHCP hands out addresses with the DORA exchange, how to run a DHCP server on a router, relay requests across subnets, make a router a DHCP client, and how DNS turns names into addresses.
lab: dhcp-relay
labTasks: all
objectives: 4.3, 4.6
labObjectives:
- Create a DHCP pool with exclusions, a default router and a DNS server
- Relay DHCP broadcasts to a remote server with ip helper-address
- Lease addresses to Windows clients and read the lease details
- Configure a router interface as a DHCP client
- Verify bindings and end-to-end connectivity
---

## DHCP

### What it does

**DHCP (Dynamic Host Configuration Protocol)** gives hosts their IP settings automatically: address, mask, default gateway, DNS servers, domain name and lease time. Without it, every device would need configuring by hand. Servers and network devices usually keep static addresses; PCs, phones and printers use DHCP.

DHCP uses **UDP**: the server listens on port **67**, the client on port **68**.

### The DORA exchange

- **Discover**: the client, with no address yet, **broadcasts** "is there a DHCP server?" (from 0.0.0.0 to 255.255.255.255).
- **Offer**: a server offers an address.
- **Request**: the client broadcasts that it accepts that offer (so other servers know their offers weren't taken).
- **Acknowledgment**: the server confirms, and the lease starts.

A client renews its lease halfway through (at 50 %) directly with the server. If a client gets no answer at all, Windows gives itself an **APIPA** address in 169.254.0.0/16.

![DHCP Discover, Offer, Request and Acknowledge between a client and a DHCP server](media/ccna-dhcp-dora.svg)

? [l91-dora] What does the D at the start of DORA stand for? = discover

? [l91-ports] Which UDP port does a DHCP server listen on? = 67

? [l91-broadcast] Why does a DHCP Discover use a broadcast?
(x) The client doesn't know the server's address and has no address of its own yet
( ) Broadcasts are faster than unicasts
( ) DHCP servers only listen for broadcasts on port 68
( ) Routers forward broadcasts to all subnets

### Following the exchange

```walkthrough PC1 gets an address with DHCP
devices: PC1 | SW1 | R1
---
at: PC1
title: PC1 starts with no address
IP: 0.0.0.0 > 255.255.255.255
text: A new host has no IP address, gateway or DNS server. It can only broadcast.
---
at: PC1 > R1
title: Discover: is there a DHCP server?
Ethernet: PC1 MAC > FFFF.FFFF.FFFF
IP: 0.0.0.0 > 255.255.255.255
UDP: 68 > 67
DHCP: Discover
text: The broadcast floods through SW1 to every device in the VLAN, including R1, which runs the DHCP server.
---
at: R1 > PC1
title: Offer: here's an address you can use
Ethernet: R1 MAC > PC1 MAC
IP: 192.168.10.1 > 192.168.10.11
UDP: 67 > 68
DHCP: Offer 192.168.10.11, mask /24, gateway .1, DNS 8.8.8.8, lease 1 day
text: R1 picks a free address from its pool and offers it with the other settings.
---
at: PC1 > R1
title: Request: I'll take 192.168.10.11
Ethernet: PC1 MAC > FFFF.FFFF.FFFF
IP: 0.0.0.0 > 255.255.255.255
DHCP: Request 192.168.10.11
text: Still a broadcast, so any other DHCP server that made an offer knows it wasn't chosen.
---
at: R1 > PC1
title: Acknowledge: it's yours
Ethernet: R1 MAC > PC1 MAC
IP: 192.168.10.1 > 192.168.10.11
DHCP: Ack, lease 1 day
text: PC1 configures 192.168.10.11 with its gateway and DNS server. Halfway through the lease it asks R1 directly to renew.
```

## A Router as DHCP Server

### Pools

```cli
R1(config)# ip dhcp excluded-address 192.168.10.1 192.168.10.10
R1(config)# ip dhcp pool BRANCH
R1(dhcp-config)# network 192.168.10.0 255.255.255.0
R1(dhcp-config)# default-router 192.168.10.1
R1(dhcp-config)# dns-server 8.8.8.8
R1(dhcp-config)# domain-name ccna.lab
R1(dhcp-config)# lease 7
```

- **excluded-address** keeps addresses for routers, servers and printers out of the pool. It is a **global** command, not inside the pool.
- **network** chooses the subnet. A request is served from the pool matching the subnet it came from.
- **default-router**, **dns-server**, **domain-name** and **lease** (days) are the options handed to clients.

Verify with `show ip dhcp binding` (who has which address), `show ip dhcp pool` and `show ip dhcp conflict`.

The lab for this lesson is a branch LAN (192.168.10.0/24) behind R2, with the company DHCP server at head office on R1. Create the branch pool on R1.

[task 1]

? [l91-excluded] Which command stops a DHCP server handing out 192.168.10.1 to 192.168.10.10? = ip dhcp excluded-address 192.168.10.1 192.168.10.10

? [l91-gateway-opt] Which pool command gives clients their default gateway? = default-router

## DHCP Relay

### Crossing a router

Routers **don't forward broadcasts**, so a Discover from the branch LAN never reaches R1. The router on the client's LAN must act as a **DHCP relay agent**, converting the broadcast into a **unicast** to the server:

```cli
R2(config)# interface g0/0
R2(config-if)# ip helper-address 10.0.0.1
```

The command goes on the interface **facing the clients**. R2 puts its own interface address (192.168.10.1) in the **giaddr** field, which tells the server which pool to use and where to send the reply. The server also needs a **route back** to the client subnet.

[task 2]

Renew the PCs' leases and check `ipconfig /all` on PC1: the DHCP Server is 10.0.0.1, on another subnet.

[task 3]

![A router relaying a DHCP Discover from its LAN to a DHCP server on another network with ip helper-address](media/ccna-dhcp-relay.svg)

? [l91-helper] On which interface is ip helper-address configured?
( ) The interface facing the DHCP server
(x) The interface facing the DHCP clients
( ) Every interface on the router
( ) The loopback interface

? [l91-giaddr] Which field in a relayed DHCP message tells the server which subnet the client is on? = giaddr

## A Router as DHCP Client

### ip address dhcp

Many ISPs hand out the customer router's WAN address with DHCP. An IOS interface can be a DHCP client:

```cli
R2(config)# interface g0/2
R2(config-if)# ip address dhcp
%DHCP-6-ADDRESS_ASSIGN: Interface GigabitEthernet0/2 assigned DHCP address 203.0.113.2, mask 255.255.255.248, hostname R2
```

`show ip interface brief` shows the method as **DHCP**, and the router installs a **default route** towards the gateway the server offered, with administrative distance **254**:

```cli
S*    0.0.0.0/0 [254/0] via 203.0.113.1
```

The high AD means any default route you configure yourself takes priority.

[task 4]

? [l91-dhcp-ad] What administrative distance does IOS give a default route learned from DHCP? = 254

### Verify

On R1, `show ip dhcp binding` lists both PCs' leases. From PC1, ping 8.8.8.8 on the internet.

[task 5]

## DNS

### Names to addresses

People use names; packets use addresses. **DNS (Domain Name System)** translates names such as `www.cisco.com` into addresses:

- A client asks its configured **DNS server** (often learned from DHCP) with a query on **UDP port 53** (TCP 53 for large responses and zone transfers).
- If the server doesn't know the answer, it asks other DNS servers on the client's behalf (a **recursive** lookup), starting from the root servers, then the `.com` servers, then Cisco's own.
- Answers are cached for a time set by the record's **TTL**.

Common record types: **A** (name to IPv4 address), **AAAA** (name to IPv6), **CNAME** (an alias), **MX** (mail server), **PTR** (address to name, reverse lookup), **NS** (a zone's name servers).

On a Cisco device:

- `ip domain-lookup` (on by default) makes the router try DNS for any unknown word you type, which is why a mistyped command can freeze the console for a few seconds. `no ip domain-lookup` turns it off.
- `ip name-server 8.8.8.8` tells the router which DNS server to use.
- `ip domain-name ccna.lab` sets the router's own domain (also needed for SSH keys).

On a PC, test DNS with `nslookup`, and clear the cache with `ipconfig /flushdns`.

![A DNS resolver asking the root, .com and authoritative servers to resolve www.example.com](media/ccna-dns.svg)

? [l91-dns-port] Which port does DNS use for normal queries? = 53 | udp 53

? [l91-aaaa] Which DNS record maps a name to an IPv6 address?
( ) A
(x) AAAA
( ) CNAME
( ) PTR

## Lesson Summary

### What to remember

- DHCP: **DORA** (Discover, Offer, Request, Ack), UDP **67** server / **68** client; no answer gives APIPA.
- Router server: `ip dhcp excluded-address` (global), `ip dhcp pool`, `network`, `default-router`, `dns-server`; verify `show ip dhcp binding`.
- **Relay**: `ip helper-address SERVER` on the **client-facing** interface; giaddr selects the pool; the server needs a route back.
- **Client**: `ip address dhcp`; installs a default route with **AD 254**.
- DNS on **UDP 53**; records **A, AAAA, CNAME, MX, PTR, NS**; `ip name-server`, `no ip domain-lookup`.

---
key: 2.5
title: Private IPv4, Subnet Design and ARP
description: The private IPv4 ranges, how to size and plan subnets with VLSM, and how ARP finds the MAC address for a local host or for the default gateway.
lab: arp-explorer
labTasks: all
objectives: 1.3
labObjectives:
- Read an empty ARP cache with arp -a
- Resolve a local neighbor's MAC address
- See that a remote destination resolves the default gateway's MAC address
- Read a router's ARP table with show ip arp
- Clear the ARP cache with arp -d
---

## Private IPv4 Addressing

### Addresses for inside networks

There are only about 4.3 billion IPv4 addresses, nowhere near enough for every device in the world. To make them last, **RFC 1918** sets aside three ranges as **private addresses**:

- **10.0.0.0/8**: 10.0.0.0 to 10.255.255.255
- **172.16.0.0/12**: 172.16.0.0 to 172.31.255.255
- **192.168.0.0/16**: 192.168.0.0 to 192.168.255.255

Anyone can use these addresses inside their own network, and thousands of organizations reuse the same ranges. Because of that, private addresses are **not routed on the internet**. When a host with a private address needs the internet, the edge router translates it to a public address with **NAT (Network Address Translation)**, which you will configure in Module 12.

> Note: The 172.16.0.0/12 range is the one people get wrong. It covers 172.16 through **172.31**, so 172.20.1.1 is private, but 172.32.1.1 is public.

![Private RFC 1918 addresses inside a network, translated to a public address at the edge router](media/ccna-private-public.svg)

? [l25-private-172] Which of these addresses is private?
( ) 172.32.10.1
(x) 172.20.10.1
( ) 192.169.1.1
( ) 11.0.0.1

? [l25-nat] What must happen before a host with a private address can communicate on the internet? = NAT | network address translation | translation

## Planning Subnets

### Sizing a subnet for a number of hosts

To size a subnet, find the smallest number of host bits **h** where **2ʰ − 2** is at least the number of hosts you need:

- 50 hosts: 2⁶ − 2 = 62 is enough, so 6 host bits, a **/26**.
- 100 hosts: 2⁷ − 2 = 126, so 7 host bits, a **/25**.
- 12 hosts: 2⁴ − 2 = 14, so a **/28**.

### Borrowing bits for more subnets

Going the other way, every bit you **borrow** from the host portion doubles the number of subnets: borrowing **s** bits gives **2ˢ** subnets. Splitting `192.168.1.0/24` into four equal subnets means borrowing 2 bits, giving four **/26** networks: `.0`, `.64`, `.128` and `.192`.

### VLSM: right-sizing every subnet

With **VLSM (Variable Length Subnet Masking)**, each subnet gets its own mask, sized to what it needs. A small office has been given `192.168.50.0/24` and needs:

- LAN A: 100 hosts, so a **/25**
- LAN B: 50 hosts, so a **/26**
- LAN C: 20 hosts, so a **/27**
- A router-to-router link: 2 hosts, so a **/30**

Allocate the **largest subnet first**, each one starting right where the previous one ended:

```text
LAN A   192.168.50.0/25     hosts .1   - .126   broadcast .127
LAN B   192.168.50.128/26   hosts .129 - .190   broadcast .191
LAN C   192.168.50.192/27   hosts .193 - .222   broadcast .223
WAN     192.168.50.224/30   hosts .225 - .226   broadcast .227
```

Starting with the largest keeps every subnet on a valid boundary and leaves the rest of the space (`.228` onward) free for growth.

? [l25-size-60] What is the smallest subnet that can hold 60 hosts? = /26 | 26 | 255.255.255.192

? [l25-borrow-8] How many bits must you borrow to create 8 equal subnets? = 3 | three

? [l25-vlsm-order] When planning with VLSM, which subnet should you allocate first?
(x) The one that needs the most hosts
( ) The one that needs the fewest hosts
( ) The router-to-router links
( ) It doesn't matter

[drill hosts-needed, borrow-bits, same-subnet 6]

## ARP: From IP Address to MAC Address

### Why ARP is needed

To send a packet on an Ethernet LAN, a host must put it in a frame with a **destination MAC address**. But applications only know IP addresses. **ARP (Address Resolution Protocol)** bridges the gap by finding the MAC address that belongs to an IPv4 address on the local network.

### How ARP works

- The host first checks its **ARP cache**, a table of recently resolved addresses.
- If the address isn't there, it sends an **ARP request** as a **broadcast** to `FFFF.FFFF.FFFF`: "Who has 192.168.30.12? Tell 192.168.30.11."
- Every host on the LAN receives the request, but only the owner of that IP address answers with a **unicast ARP reply** containing its MAC address.
- The sender stores the answer in its cache and sends the frame.

```walkthrough PC1 finds PC2's MAC address
devices: PC1 | S1 | PC2
---
at: PC1
title: PC1 checks its ARP cache first
IP: 192.168.30.11 > 192.168.30.12
text: PC1 wants to ping PC2. The mask says PC2 is on the same network, so PC1 can deliver directly, but it has no MAC address for 192.168.30.12 yet.
---
at: PC1 > S1
title: PC1 broadcasts an ARP request
Ethernet: PC1 MAC > FFFF.FFFF.FFFF
ARP: Request. Who has 192.168.30.12? Tell 192.168.30.11
text: The destination MAC is the broadcast address, because PC1 doesn't know who to ask.
---
at: S1 > PC2
title: S1 floods it out of every other port
Ethernet: PC1 MAC > FFFF.FFFF.FFFF
ARP: Request. Who has 192.168.30.12? Tell 192.168.30.11
text: A switch sends a broadcast everywhere in the VLAN. Every host gets it, and every host except the owner of 192.168.30.12 ignores it. S1 also learns which port PC1 is on.
---
at: PC2
title: PC2 recognises its own address
Ethernet: PC1 MAC > FFFF.FFFF.FFFF
ARP: Request. Who has 192.168.30.12? Tell 192.168.30.11
text: PC2 saves PC1's IP and MAC address in its own cache straight away, since it will need them to answer.
---
at: PC2 > S1
title: PC2 answers with a unicast ARP reply
Ethernet: PC2 MAC > PC1 MAC
ARP: Reply. 192.168.30.12 is at PC2 MAC
text: The reply goes only to PC1, not to everyone.
---
at: S1 > PC1
title: S1 delivers the reply to PC1's port
Ethernet: PC2 MAC > PC1 MAC
ARP: Reply. 192.168.30.12 is at PC2 MAC
text: S1 already learned where PC1 is from the request, so it doesn't need to flood.
---
at: PC1 > S1
title: PC1 caches the answer and sends the ping
Ethernet: PC1 MAC > PC2 MAC
IP: 192.168.30.11 > 192.168.30.12
ICMP: Echo request
text: Now the frame has a real destination MAC. The next pings skip ARP entirely until the cache entry ages out.
---
at: S1 > PC2
title: Delivered
Ethernet: PC1 MAC > PC2 MAC
IP: 192.168.30.11 > 192.168.30.12
ICMP: Echo request
text: This is why the first ping to a new neighbour can be a little slower, or even time out, while every ping after it is quick.
```

Try it in the lab. Select **PC1** and look at its ARP cache, which starts empty:

```cli
C:\> arp -a
```

`arp -a` shows the PC's **ARP cache**: the list of IP addresses it has already matched to MAC addresses. The `-a` means "show all entries".

[task 1]

Now ping PC2, a host on the **same** network, and check the cache again. PC1 has learned PC2's MAC address:

```cli
C:\> ping 192.168.30.12
C:\> arp -a
```

[task 2]

? [l25-arp-request] How is an ARP request sent?
( ) As a unicast to the default gateway
(x) As a broadcast to every host on the LAN
( ) As a multicast to all routers
( ) As a unicast to the DNS server

### Remote destinations: ARP for the gateway

What happens when the destination is on **another** network? PC1 can't send a frame directly to a host behind a router, because frames never cross a router. Instead, PC1 sends the packet to its **default gateway**. It uses ARP to find the **router's** MAC address, and puts that in the frame. The IP packet inside still has the server's IP address as its destination.

Ping the server on the other side of R1, then look at the cache:

```cli
C:\> ping 10.0.0.100
C:\> arp -a
```

[task 3]

There is no entry for `10.0.0.100`. The new entry is `192.168.30.1`, the default gateway. This is the idea from Module 1 in action: **IP addresses stay the same end to end, while MAC addresses only cover one link**.

> Note: You may see the first ping reply time out. While ARP resolves an address, the first packet is often dropped. This is normal on Cisco devices and in real networks.

? [l25-remote-arp] PC1 sends a packet to a server on a different network. Which IP address does PC1 resolve with ARP? = 192.168.30.1 | the default gateway | default gateway | the gateway

Routers keep ARP tables too, one entry per neighbor on each of their networks. On **R1**:

```cli
R1> enable
R1# show ip arp
```

`show ip arp` is the router's version of `arp -a`: every IP address it has matched to a MAC address, and the interface it was learned on.

[task 4]

Finally, clear PC1's cache and confirm it is empty. Entries also age out on their own after a few minutes:

```cli
C:\> arp -d
C:\> arp -a
```

`arp -d` deletes the cached entries ("d" for delete), and `arp -a` shows the now-empty list.

[task 5]

## Lesson Summary

### What to remember

- **RFC 1918 private ranges**: **10.0.0.0/8**, **172.16.0.0/12** (172.16–172.31) and **192.168.0.0/16**. They aren't routed on the internet; NAT translates them.
- To size a subnet, find the smallest **h** where **2ʰ − 2** fits the hosts; borrowing **s** bits creates **2ˢ** subnets.
- **VLSM** gives each subnet its own mask. Allocate the **largest first**.
- **ARP** maps IPv4 addresses to MAC addresses: a **broadcast request**, then a **unicast reply**, stored in the **ARP cache**.
- For a **remote** destination, a host ARPs for its **default gateway's** MAC address.
- Commands: `arp -a` and `arp -d` on Windows; `show ip arp` on Cisco IOS.

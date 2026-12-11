---
key: 2.7
title: Troubleshooting IPv4 Addressing
description: A step-by-step method for IPv4 faults, then find and fix a wrong subnet mask, a wrong default gateway, a router interface in the wrong subnet, duplicate addresses and invalid host addresses.
lab: ts-ipv4-addressing
labTasks: all
objectives: 1.3
labObjectives:
- Gather each host's address, mask and gateway with ipconfig and the router's with show ip interface brief
- Find and fix a wrong subnet mask on a PC
- Find and fix a default gateway outside the host's subnet
- Find and fix a router interface configured with the wrong mask
- Verify connectivity between the two LANs
---

## A Method for IPv4 Faults

### Four questions about every host

Most IPv4 problems come down to one of four settings being wrong. For each host involved, ask:

- **Is the address in the right subnet?** Work out the subnet from the address and mask, and compare it with the subnet the LAN really uses.
- **Is the mask the same as everyone else's on the LAN?** A host and its router must agree on where the subnet starts and ends.
- **Is the default gateway the router's address on this subnet?** A gateway outside the host's own subnet can never be reached.
- **Is the address unique, and a valid host address?** Not the subnet's network or broadcast address, and not used by anyone else.

The CCNA v2.0 exam asks you to **troubleshoot** addressing, not just calculate it, so expect a scenario, some `ipconfig` and `show` output, and a question about what's wrong.

### Ping outwards, one step at a time

Test from the host towards the destination, and stop at the first step that fails:

- `ping 127.0.0.1`: the host's own TCP/IP stack works.
- Ping **the host's own address**: the address is configured and the NIC is up.
- Ping **the default gateway**: the host reaches its LAN and its router.
- Ping **a host on the remote network**: routing works in both directions.
- Ping **a name**: DNS works.

The step that fails tells you where to look. In this lesson's lab, three PCs on two LANs can't reach each other, and each has a different fault. Start by gathering the evidence: run `ipconfig` on PC1, PC2 and PC3, and `show ip interface brief` on R1.

[task 1]

? [l27-gateway-step] A host can ping its own address but not its default gateway. Where is the problem most likely to be?
( ) In the remote network's routing
(x) Between the host and its router: the LAN, the host's settings or the router's interface
( ) In DNS
( ) In the host's TCP/IP stack

## A Wrong Subnet Mask

### Local or remote?

Before sending anything, a host compares the destination with its own subnet. If the destination is **local**, the host ARPs for it directly. If it is **remote**, the host sends the packet to its default gateway. The mask decides which.

PC1 is `192.168.10.11` with mask `255.255.0.0`, so it thinks every address from `192.168.0.0` to `192.168.255.255` is local. When it pings PC3 at `192.168.20.13`, it never asks the router. It sends an ARP request on its own LAN for `192.168.20.13`, nobody answers, and Windows reports the failure itself:

```cli
C:\> ping 192.168.20.13

Pinging 192.168.20.13 with 32 bytes of data:
Reply from 192.168.10.11: Destination host unreachable.
```

Notice who replied: **PC1's own address**. A "Destination host unreachable" that comes from the host itself means it never got an answer to its ARP request.

The opposite mistake causes a different symptom. A mask that is **too long** (say `/28` on a `/24` LAN) makes some local hosts look remote, so the host sends them to the router, and traffic within the LAN works for some neighbours and not others.

> Note: Many routers answer ARP requests on behalf of remote hosts (**proxy ARP**, on by default in Cisco IOS), which can hide a mask that is too short: traffic still works, through the router. That's why the lab's R1 has proxy ARP turned off. Don't rely on it in real networks.

Fix PC1's mask. In the simulator, as on a real Windows PC, `netsh` sets the address, mask and gateway in one command:

```cli
C:\> netsh interface ip set address "Ethernet" static 192.168.10.11 255.255.255.0 192.168.10.1
```

**What each part does:**

- `netsh interface ip set address`: Windows' command for changing an adapter's IPv4 settings ("netsh" is short for network shell).
- `"Ethernet"`: the name of the adapter to change, as shown by `ipconfig`.
- `static`: type the settings in by hand, instead of getting them from DHCP.
- `192.168.10.11`: the PC's address (unchanged).
- `255.255.255.0`: the corrected mask, a /24, the same as the rest of the LAN.
- `192.168.10.1`: the default gateway, the router.

On a normal Windows PC you would usually do the same thing in **Settings > Network > Edit IP settings**; the command is quicker when you know it.

[task 2]

? [l27-mask-short] PC1 has address 192.168.10.11 and mask 255.255.0.0. How does it try to reach 192.168.20.13?
( ) It sends the packet to its default gateway
(x) It ARPs for 192.168.20.13 directly on its own LAN
( ) It broadcasts the packet to every subnet
( ) It asks the DNS server

? [l27-who-replied] A ping shows "Reply from 192.168.10.11: Destination host unreachable", and 192.168.10.11 is the PC's own address. Which device gave up?
(x) The PC itself
( ) The default gateway
( ) The destination host
( ) The DNS server

## A Wrong Default Gateway

### Stuck on the LAN

PC2 can ping PC1, so its address and mask are fine, but nothing outside `192.168.10.0/24` works:

```cli
C:\> ipconfig
   IPv4 Address. . . . . . . . . . . : 192.168.10.12
   Subnet Mask . . . . . . . . . . . : 255.255.255.0
   Default Gateway . . . . . . . . . : 192.168.1.1

C:\> ping 192.168.20.13
PING: transmit failed. General failure.
```

`192.168.1.1` isn't in PC2's subnet (it starts `192.168.1.`, not `192.168.10.`), so PC2 has no way to reach it, and Windows refuses to send at all. A gateway that is in the right subnet but is the **wrong address** (a typo such as `.10.2` when the router is `.10.1`) gives **Request timed out** instead, because the PC ARPs for an address nobody owns.

Fix it with the same `netsh` command, keeping PC2's own address and mask and changing only the last value, the gateway, to `192.168.10.1`:

```cli
C:\> netsh interface ip set address "Ethernet" static 192.168.10.12 255.255.255.0 192.168.10.1
```

[task 3]

? [l27-gw-out] A PC is 192.168.10.12/24 with default gateway 192.168.1.1. What can it reach?
(x) Only hosts in 192.168.10.0/24
( ) Everything, through 192.168.1.1
( ) Nothing at all, not even its own LAN
( ) Only the internet

## The Router's Side

### Both ends must agree

The router's interface is a host on the LAN too, and it needs the **same mask** as the PCs. PC3's settings are perfect, yet it can't ping its gateway. On R1:

```cli
R1# show running-config interface gigabitethernet0/1
interface GigabitEthernet0/1
 ip address 192.168.20.1 255.255.255.252
```

`show running-config` displays the router's current settings, and adding `interface gigabitethernet0/1` shows just the part for that one port. The mask `255.255.255.252` is a `/30`, which only holds four addresses.

A `/30` makes R1's connected subnet `192.168.20.0` to `192.168.20.3`. PC3's ARP request reaches R1, but R1 only answers for addresses in its own subnet, and `192.168.20.13` is outside it.

`show ip interface brief` doesn't show masks, so check `show running-config interface`, `show ip interface` or the connected route in `show ip route`:

```cli
R1# show ip route connected
C        192.168.20.0/30 is directly connected, GigabitEthernet0/1
```

`show ip route connected` lists only the networks plugged directly into the router's ports (the **C** routes). It confirms the router thinks this port's network is just `192.168.20.0/30`.

Fix the mask on R1 Gi0/1 by typing the address again with the right mask. The new `ip address` replaces the old one:

```cli
R1# configure terminal
R1(config)# interface gigabitethernet0/1
R1(config-if)# ip address 192.168.20.1 255.255.255.0
R1(config-if)# end
```

[task 4]

? [l27-brief-mask] Which command shows a router interface's subnet mask?
( ) show ip interface brief
(x) show running-config interface gigabitethernet0/1
( ) show interfaces status
( ) show cdp neighbors

## Duplicate and Invalid Addresses

### Two hosts, one address

When two devices use the same address, traffic for it goes to whichever one answered the last ARP request, so connections work for a while and then drop. Signs:

- Windows shows an **address conflict** warning, and its `ipconfig` may list the address as a **Duplicate**, falling back to 169.254.x.x.
- Cisco IOS logs **%IP-4-DUPADDR** with the other device's MAC address.
- `arp -a` on a PC, or `show ip arp` on a router, shows the address with a MAC that keeps changing.

```cli
%IP-4-DUPADDR: Duplicate address 192.168.10.1 on GigabitEthernet0/0, sourced by 0050.7966.6812
```

In plain words: "someone else is using my address `192.168.10.1` on port Gi0/0, and their MAC address is `0050.7966.6812`."

The fix is to find the device with that MAC (the switch's MAC address table points to its port) and change its address, then reserve static addresses outside the DHCP pool.

### Addresses that can't be hosts

Every subnet has two addresses no host may use: the **network address** (all host bits 0) and the **broadcast address** (all host bits 1). On a `/24` they are easy to spot (`.0` and `.255`), but on other prefixes they hide in plain sight. `10.1.1.64/26` looks like an ordinary host, but `.64` is a `/26` network address, so Windows rejects it.

### Public and private

Private addresses (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`) work inside the organisation but need **NAT** to reach the internet. A host given a **public** address that belongs to someone else, perhaps copied from an old setup, can reach local hosts but its replies from the internet go to the real owner.

? [l27-dupaddr] Which IOS log message reports that another device is using the router's IP address? = %IP-4-DUPADDR | ip-4-dupaddr | dupaddr

? [l27-invalid] Which of these can't be assigned to a host?
( ) 10.1.1.65/26
(x) 10.1.1.64/26
( ) 10.1.1.126/26
( ) 10.1.1.1/26

Practise spotting which addresses share a subnet and where subnets start and end:

[drill same-subnet, subnet-facts 6]

### Verify

With all three faults fixed, ping PC3 from PC1 and from PC2.

[task 5]

## Lesson Summary

### What to remember

- Check **address, mask, gateway, uniqueness** on every host involved, and test outwards: loopback, own address, gateway, remote host, name.
- A mask that is **too short** makes remote hosts look local: the host ARPs for them and reports **Destination host unreachable** from its **own** address. Proxy ARP can hide it.
- A gateway **outside the host's subnet** gives **General failure**; a wrong gateway inside the subnet gives **Request timed out**.
- The router's interface needs the **same mask** as the hosts; check it with `show running-config interface` or `show ip route connected`.
- Duplicates: Windows **address conflict**, IOS **%IP-4-DUPADDR**, and MAC addresses that keep changing in the ARP table.
- Network and broadcast addresses can't be hosts; **private** addresses need **NAT** to reach the internet.

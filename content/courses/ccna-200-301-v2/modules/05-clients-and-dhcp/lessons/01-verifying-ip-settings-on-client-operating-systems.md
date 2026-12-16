---
key: 5.1
title: Verifying IP Settings on Windows, macOS and Linux
description: Find a host's IPv4 and IPv6 address, mask, default gateway and DNS servers on Windows, macOS and Linux, and read the clues that point to common problems.
lab: none
labTasks: all
objectives: 1.6
---

## What to Check on Any Host

### The four settings

Whatever the operating system, a host needs four things to communicate beyond its own LAN:

- An **IP address** (IPv4, IPv6 or both).
- A **subnet mask** or **prefix length**, so it knows which destinations are local.
- A **default gateway**, the router it sends everything else to.
- One or more **DNS servers**, to turn names into addresses.

When a user says "the network is down", checking these four settings is usually the first step. The CCNA expects you to know the commands that show them on Windows, macOS and Linux, and to recognise what the output tells you.

![A host's IPv4 address, mask, default gateway and DNS server, and what each one is for](media/ccna-host-settings.svg)

![A DNS resolver asking the root, .com and authoritative servers to resolve www.example.com](media/ccna-dns.svg)

### Clues in the output

- An IPv4 address in **169.254.0.0/16** is an **APIPA** (Automatic Private IP Addressing) address. The host was set to use DHCP but **no DHCP server answered**. It can only talk to other APIPA hosts on the same LAN.
- A host with **only a link-local IPv6 address** (fe80::) has not heard a router advertisement.
- A **wrong mask** makes the host think local devices are remote or remote devices are local.
- A **default gateway in a different subnet** from the host's address can never be reached.
- A blank default gateway means the host can only reach its own subnet.

? [l34-apipa] A Windows PC shows the address 169.254.33.7. What is the most likely cause?
( ) The PC has a static address
(x) The PC uses DHCP but no DHCP server answered
( ) The default gateway is down
( ) The DNS server is unreachable

? [l34-four] Besides the address, mask and default gateway, which setting does a host need to reach websites by name? = DNS | dns server | dns servers

## Windows

### ipconfig

`ipconfig` shows the address, mask and default gateway of each adapter:

```cli
C:\> ipconfig

Ethernet adapter Ethernet:

   Connection-specific DNS Suffix  . : 
   IPv6 Address. . . . . . . . . . . : 2001:db8:acad:1:260:2fff:fe81:4ab1
   Link-local IPv6 Address . . . . . : fe80::260:2fff:fe81:4ab1%12
   IPv4 Address. . . . . . . . . . . : 192.168.10.11
   Subnet Mask . . . . . . . . . . . : 255.255.255.0
   Default Gateway . . . . . . . . . : fe80::1%12
                                       192.168.10.1
```

`ipconfig /all` adds the **MAC address** (Physical Address), whether **DHCP** is enabled, the **DHCP server**, the **lease** times and the **DNS servers**.

### Other Windows commands

- `ipconfig /release` and `ipconfig /renew`: give up and request a DHCP lease (`/release6` and `/renew6` for DHCPv6).
- `ipconfig /flushdns`: clear the local DNS cache.
- `route print` or `netstat -r`: show the routing table, including the default route `0.0.0.0` to the gateway.
- `arp -a`: show the ARP cache.
- `netsh interface ipv6 show neighbors`: show the IPv6 neighbor cache.
- `nslookup www.cisco.com`: test DNS resolution.

In the graphical interface the same information is under **Settings › Network & internet › Ethernet (or Wi-Fi) › Hardware properties**.

? [l34-win-mac] Which Windows command shows the MAC address and DNS servers? = ipconfig /all

? [l34-renew] Which command asks a Windows host's DHCP server for a new lease? = ipconfig /renew

## macOS

### ifconfig and friends

macOS is based on BSD Unix. Its interfaces are named **en0**, **en1** and so on (en0 is usually Wi-Fi on a laptop):

```cli
mac$ ifconfig en0
en0: flags=8863<UP,BROADCAST,SMART,RUNNING,SIMPLEX,MULTICAST> mtu 1500
	ether 3c:22:fb:8a:10:4e
	inet6 fe80::1c2b:5f3e:9d1a:72c4%en0 prefixlen 64 secured scopeid 0xb
	inet 192.168.10.25 netmask 0xffffff00 broadcast 192.168.10.255
	inet6 2001:db8:acad:1:14d2:8a3b:c0e1:5f17 prefixlen 64 autoconf secured
	status: active
```

`ifconfig en0` shows the settings of one network interface; `en0` is usually the Mac's Wi-Fi or main Ethernet port. The IPv4 address is on the `inet` line and the IPv6 addresses on the `inet6` lines.

Note that macOS shows the IPv4 mask in **hexadecimal**: `0xffffff00` is 255.255.255.0. Read it two hex digits per octet: `ff` = 255, `fe` = 254, `fc` = 252, `f8` = 248, `f0` = 240, `e0` = 224, `c0` = 192, `80` = 128 and `00` = 0. Each `f` is four 1 bits, so you can also count the prefix length directly: `0xfffffe00` is ff.ff.fe.00 = **255.255.254.0**, which is 8 + 8 + 7 = **/23**. The MAC address is on the `ether` line.

Other useful commands:

- `netstat -rn`: the routing table; the `default` line shows the gateway.
- `networksetup -getinfo Wi-Fi`: address, mask and router for a service.
- `scutil --dns`: the DNS servers in use.

The graphical version is **System Settings › Network › (interface) › Details › TCP/IP and DNS**.

? [l34-mac-mask] macOS shows netmask 0xffffff00. Which mask is that? = 255.255.255.0 | /24

## Linux

### The ip command

Modern Linux uses the `ip` command (the older `ifconfig` may not even be installed). Interfaces have names such as **eth0**, **ens33** or **enp0s3**:

```cli
user@linux:~$ ip address show ens33
2: ens33: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP
    link/ether 00:0c:29:4f:8e:35 brd ff:ff:ff:ff:ff:ff
    inet 192.168.10.30/24 brd 192.168.10.255 scope global dynamic ens33
    inet6 2001:db8:acad:1:20c:29ff:fe4f:8e35/64 scope global dynamic
    inet6 fe80::20c:29ff:fe4f:8e35/64 scope link
```

`ip address show ens33` displays the addresses of the interface named `ens33` (Linux names its network ports like this; leave the name off to see all of them). The IPv4 address is on the `inet` line.

Linux writes the mask as a **prefix length**, `/24`. `scope link` marks the link-local address, `scope global` the routable ones, and `dynamic` means the address was learned (DHCP or SLAAC).

- `ip route` (or `ip route show`): the routing table. The gateway is on the `default via` line, for example `default via 192.168.10.1 dev ens33`.
- `ip -6 route`: the IPv6 routing table.
- `ip neigh`: the ARP and NDP neighbor caches together.
- `resolvectl status` or `cat /etc/resolv.conf`: the DNS servers.

? [l34-linux-route] Which Linux command shows the routing table, including the default gateway? = ip route | ip route show | ip r

? [l34-scope-link] In ip address output, what does scope link mean?
( ) The address was learned from DHCP
(x) It is a link-local address
( ) The link is down
( ) It is the default gateway

## Testing Connectivity

### The same tools everywhere

After checking the settings, test them step by step, from nearest to farthest:

- **Ping the gateway**. If it fails, the problem is local: cable, VLAN, address or mask.
- **Ping a remote address** such as a server's IP. If the gateway works but this fails, look at routing beyond the gateway.
- **Ping or look up a name**. If addresses work but names fail, the problem is DNS.

The commands differ slightly:

- Windows: `ping`, `tracert`, `nslookup`. Windows pings 4 times by default.
- macOS and Linux: `ping` (runs until you press Ctrl+C), `traceroute`, `nslookup` or `dig`. Older Linux versions use `ping6` for IPv6.

? [l34-dns-symptom] A user can ping 8.8.8.8 but not www.cisco.com. What is the most likely problem?
( ) The default gateway
( ) The subnet mask
(x) DNS
( ) The network cable

? [l34-win-trace] What is the Windows version of the traceroute command? = tracert

## Lesson Summary

### What to remember

- Check four settings: **address, mask/prefix, default gateway, DNS**.
- **Windows**: `ipconfig`, `ipconfig /all` (MAC, DHCP, DNS), `/release` and `/renew`, `route print`, `tracert`.
- **macOS**: `ifconfig en0` (mask in hex), `netstat -rn`, `networksetup -getinfo`, `scutil --dns`.
- **Linux**: `ip address`, `ip route` (`default via`), `ip neigh`, `resolvectl status` or `/etc/resolv.conf`.
- **169.254.x.x** means DHCP failed; **only fe80::** means no router advertisement.
- Test from near to far: gateway, remote address, then names.

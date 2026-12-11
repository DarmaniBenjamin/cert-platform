---
key: 5.2
title: Troubleshooting Wired and Wireless Clients
description: A layer-by-layer method for "I can't connect" tickets on Windows, macOS and Linux, covering link and Wi-Fi association, IP settings, reachability, name resolution and wireless security.
lab: none
labTasks: all
objectives: 1.6
---

## Work Up the Layers

### Start at the bottom

When a user says "the internet is down", the fastest route to the fault is to check each layer in order and stop at the first one that fails:

- **Link**: is the cable plugged in with a link light, or is the device associated to the right Wi-Fi network?
- **IP settings**: does it have a valid address, mask, gateway and DNS server for this network?
- **Reachability**: can it ping its gateway, then something beyond it?
- **Names**: does DNS turn names into addresses?

Each step has its own command on each operating system. You met the IP-settings commands in Lesson 5.1; this lesson uses them to find faults.

? [l52-order] A laptop shows a valid address, mask and gateway, but can't ping its gateway. Which layer do you investigate next?
( ) DNS
(x) The link and the LAN between the laptop and the router
( ) The web browser
( ) The remote server

## Wired Clients

### Link first

On a wired PC, check that the port shows a link (the light on the NIC and the switch port), then confirm the adapter is up:

- **Windows**: `ipconfig` shows "Media disconnected" for an adapter with no link.
- **macOS**: `ifconfig en0` shows `status: inactive`.
- **Linux**: `ip link` shows `state DOWN` or `NO-CARRIER`.

On the switch side, `show interfaces status` tells you whether the port is connected, disabled or err-disabled, and **which VLAN** it is in.

### The wrong VLAN

A PC in the wrong VLAN gets a perfectly valid address, just from the wrong subnet. The giveaway is an address that doesn't match the user's department:

```cli
C:\> ipconfig
   IPv4 Address. . . . . . . . . . . : 192.168.30.25
   Default Gateway . . . . . . . . . : 192.168.30.1

S1# show interfaces status | include Fa0/7
Fa0/7     Finance-PC12       connected    30         a-full  a-100 10/100BaseTX
```

`show interfaces status | include Fa0/7` shows only the line for port Fa0/7: the `|` filters the output, and `include` keeps just the lines containing that text. The fourth column is the port's VLAN.

Finance is VLAN 10 (`192.168.10.0/24`), but the port is in VLAN 30, the guest VLAN. The PC "works" but can't reach finance servers that only allow finance addresses. Move the port to the right VLAN, then renew the PC's lease:

```cli
S1(config)# interface fastethernet0/7
S1(config-if)# switchport access vlan 10
```

- `interface fastethernet0/7`: choose the finance PC's port.
- `switchport access vlan 10`: put the port in VLAN 10, the finance VLAN. You will learn VLANs fully in Module 6.

? [l52-media] Which Windows ipconfig message means an adapter has no physical link? = media disconnected

? [l52-vlan] A finance PC gets an address in the guest subnet. What is the most likely cause?
( ) The DHCP server is down
(x) Its switch port is in the wrong VLAN
( ) Its DNS server is wrong
( ) Its cable is too long

## Wireless Clients

### Associated, authenticated, addressed

A wireless client has two extra steps before it can use IP: it must **associate** to an access point, and it must **authenticate** with the SSID's security. Check what the client is connected to and how well:

```cli
C:\> netsh wlan show interfaces
    SSID                   : OFFICE
    BSSID                  : 70:6d:15:4a:2b:91
    Radio type             : 802.11ac
    Authentication         : WPA2-Personal
    Channel                : 44
    Signal                 : 31%
```

`netsh wlan show interfaces` shows the Wi-Fi connection: the network name (**SSID**), the access point it's joined to (**BSSID**), the security used, the **channel** and the **signal** strength. 31% is weak.

On macOS, hold **Option** and click the Wi-Fi icon to see the RSSI, channel and band, or run `system_profiler SPAirPortDataType`. On Linux, `nmcli device wifi list` shows each network's signal and security, and `iw dev wlan0 link` shows the current connection.

### Typical wireless faults

- **Weak signal** (a low percentage, or an RSSI below about **-70 dBm**): the user is too far from the AP or behind walls. Expect slow speeds and dropped connections. Move closer, or add or move APs.
- **Interference or a crowded channel**: many networks on the same 2.4 GHz channel, or a microwave oven nearby. The client connects but performs badly. Prefer 5 GHz, and use only channels 1, 6 and 11 on 2.4 GHz.
- **Wrong SSID**: connected to the guest network or a neighbour's network, so it gets an address from the wrong subnet.
- **Security mismatch or wrong passphrase**: the client never finishes joining (Lesson 4.2).
- **Joined, but 169.254.x.x**: Wi-Fi worked and **DHCP** failed. Move on to Lesson 5.4.

? [l52-rssi] A laptop shows an RSSI of -82 dBm and keeps dropping its connection. What is the most likely problem?
(x) The signal is too weak where the user is sitting
( ) The DHCP pool is full
( ) The DNS server is wrong
( ) The switch port is err-disabled

? [l52-mac-wifi] On macOS, what do you hold while clicking the Wi-Fi icon to see the RSSI and channel? = option | option key | alt

## Reachability and Names

### Ping, trace and look up

Once the client has good settings, test outwards:

- **Windows**: `ping`, `tracert`, `nslookup`.
- **macOS and Linux**: `ping` (stop it with Ctrl+C, or use `ping -c 4`), `traceroute`, and `nslookup` or `dig`.

The pattern of results narrows down the fault:

- **Gateway fails**: LAN problem (VLAN, port, Wi-Fi) or a wrong gateway.
- **Gateway works, internet address fails**: routing, NAT or a firewall beyond the gateway. `tracert` shows the last hop that answered.
- **Internet address works, names fail**: **DNS**. Check the DNS server in `ipconfig /all`, and try `nslookup www.cisco.com`.
- **One website fails, others work**: probably not the client at all.

```cli
C:\> ping 8.8.8.8
Reply from 8.8.8.8: bytes=32 time=21ms TTL=117

C:\> ping www.cisco.com
Ping request could not find host www.cisco.com. Please check the name and try again.

C:\> nslookup www.cisco.com
DNS request timed out.
    timeout was 2 seconds.
Server:  UnKnown
Address:  192.168.10.99
```

- `ping 8.8.8.8`: test a well-known internet address (a Google DNS server) directly, without needing a name.
- `ping www.cisco.com`: test the same path using a **name**, which first has to be turned into an address.
- `nslookup www.cisco.com`: ask the DNS server directly for the name's address ("name server lookup"). The **Server** and **Address** lines show which DNS server the PC asked.

The client reaches the internet by address, but its DNS server `192.168.10.99` doesn't answer. Fix the DNS server in the DHCP pool (or the static setting), then flush the cache with `ipconfig /flushdns`.

? [l52-dns] A PC can ping 8.8.8.8 but not www.cisco.com. Which service is failing? = dns

? [l52-linux-trace] Which command traces the path to a destination on Linux and macOS? = traceroute

? [l52-pattern] A PC can ping its gateway but not 8.8.8.8, and tracert stops at the gateway. Where is the fault most likely to be?
( ) The PC's IP settings
(x) Beyond the gateway: routing, NAT or a firewall
( ) DNS
( ) The Wi-Fi signal

## Lesson Summary

### What to remember

- Work **up the layers**: link or Wi-Fi association, then IP settings, then ping the gateway and beyond, then DNS. Stop at the first failure.
- No link: **Media disconnected** (Windows), **status: inactive** (macOS), **NO-CARRIER** (Linux); check `show interfaces status` on the switch.
- An address from the **wrong subnet** usually means the **wrong VLAN** on the port, or the **wrong SSID**.
- Wireless: `netsh wlan show interfaces` (Windows), **Option-click** or `system_profiler` (macOS), `nmcli` and `iw` (Linux). Below about **-70 dBm** is weak.
- Internet by address but not by name: **DNS**. Joined Wi-Fi but **169.254**: **DHCP**.

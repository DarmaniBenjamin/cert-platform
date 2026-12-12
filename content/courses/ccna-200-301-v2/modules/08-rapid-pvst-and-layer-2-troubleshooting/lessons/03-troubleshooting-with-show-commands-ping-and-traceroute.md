---
key: 8.3
title: Troubleshooting with Show Commands, Ping, Traceroute and Captures
description: A repeatable troubleshooting method, then the tools that find Layer 2 and Layer 3 faults - show commands and logs, ping and extended ping, traceroute, and packet captures with SPAN and Wireshark - used on a campus with three faults at once.
lab: ts-combo-campus
labTasks: all
objectives: 2.4
labObjectives:
- Investigate the EtherChannel, trunk and SVIs with show commands before changing anything
- Fix an EtherChannel that never bundled and trunk the port channel
- Allow both VLANs across the trunk
- Fix a wrong SVI address that leaves VLAN 20 without a gateway
- Verify routing between the two VLANs with ping
---

## A Method That Works Under Pressure

### Gather, isolate, fix, verify

Faults rarely announce where they are. A method keeps you from changing random settings and making things worse:

1. **Define the problem.** Who can't reach what? Since when? What changed? "PC1 can't reach its gateway since the weekend change" is a problem; "the network is broken" is not.
2. **Gather information** with show commands and tests, **before** you change anything.
3. **Isolate** the fault to a device, a link and a layer.
4. **Fix one thing at a time**, and test after each change.
5. **Verify** the original symptom is gone, and **document** what you changed.

### Which direction?

- **Bottom-up**: start at Layer 1 (is the link up?) and work upwards. Thorough; good when you have no idea where to start.
- **Top-down**: start at the application and work down. Good when only one application is broken.
- **Divide and conquer**: start in the middle with a **ping**. If the ping works, Layers 1 to 3 are fine and the fault is higher; if it fails, look lower. This is usually the fastest.
- **Follow the path**: trace the route the traffic takes, device by device, checking each hop. Ideal for "A can't reach B".

? [l83-divide] Pinging a server succeeds, but users still can't open its web page. Using divide and conquer, where should you look next?
( ) Layer 1 cabling
( ) The switch's MAC address table
(x) Layers 4 to 7: the web service, ports and any ACLs filtering TCP 443
( ) The default gateway

## Show Commands and Logs

### The commands that answer most questions

| Question | Command |
|---|---|
| Are the interfaces up? | `show ip interface brief`, `show interfaces status` |
| Errors, duplex, speed? | `show interfaces g0/1` (CRC, input errors, collisions) |
| Which VLAN is each port in? | `show vlan brief`, `show interfaces switchport` |
| Is the trunk carrying the VLAN? | `show interfaces trunk` |
| Did the bundle form? | `show etherchannel summary` |
| Is spanning tree blocking it? | `show spanning-tree vlan 10` |
| Which MAC is on which port? | `show mac address-table` |
| Does the router know the route? | `show ip route`, `show ip route 10.1.1.5` |
| Who are my neighbours? | `show cdp neighbors`, `show ip ospf neighbor` |

### Read the log

Devices tell you what went wrong if you ask. `show logging` lists recent messages: interfaces going down, err-disabled ports, duplex mismatches, native VLAN mismatches, OSPF neighbours dropping. Each message has a **facility**, a **severity** (0 is worst) and a **mnemonic**:

```cli
SW1# show logging
%LINK-3-UPDOWN: Interface GigabitEthernet0/1, changed state to down
%PM-4-ERR_DISABLE: bpduguard error detected on Fa0/5, putting Fa0/5 in err-disable state
%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on FastEthernet0/24 (not half duplex), with SW2 FastEthernet0/24 (half duplex).
```

Read the newest messages first, and match their times to when the problem started. You'll study syslog severities fully in Module 15.

? [l83-log] Which command shows the messages a switch logged when a port was err-disabled? = show logging | sh logging | show log

## Ping, Extended Ping and Traceroute

### Ping

`ping` sends ICMP echo requests and waits for replies. On IOS each character is one packet:

- `!` a reply came back.
- `.` no reply before the timeout (a drop somewhere, or no route **back**).
- `U` a router sent **destination unreachable**, often an ACL or a missing route.

The first packet often shows `.` while ARP resolves the next hop; `.!!!!` is normal.

### Extended ping: test the way back

A plain ping from a router uses the **exit interface's** address as the source. That can hide a problem: R1's ping to a remote server works from its WAN address, but users on R1's LAN still fail because the far end has **no route back** to the LAN. Ping from the LAN address instead:

```cli
R1# ping 10.2.2.10 source g0/0
Type escape sequence to abort.
Sending 5, 100-byte ICMP Echos to 10.2.2.10, timeout is 2 seconds:
Packet sent with a source address of 192.168.1.1
.....
Success rate is 0 percent (0/5)
```

Extended ping can also send more packets or bigger ones: `ping 10.2.2.10 repeat 100 size 1500`. Typing `ping` on its own starts the interactive version, which asks for each option in turn.

? [l83-source] R1 can ping a remote server from its own WAN interface, but PCs on R1's LAN can't. Which test shows whether the remote side has a route back to the LAN? = extended ping | ping source | ping with source | ping 10.2.2.10 source g0/0 | extended ping with source

### Traceroute

`traceroute` (on Windows, `tracert`) lists every router on the path. It sends packets with a TTL of 1, then 2, then 3, and each router that drops a packet because the TTL ran out sends back an ICMP **time exceeded**, revealing itself:

```cli
R1# traceroute 10.2.2.10
  1 10.0.12.2 1 msec 0 msec 1 msec
  2 10.0.23.3 1 msec 1 msec 0 msec
  3  *  *  *
  4  *  *  *
```

The last hop that answers is where to look: the path gets as far as 10.0.23.3 (R3), so R3 has no route onwards, or the next device drops the packets. `* * *` means no reply for that hop; `!H` means a router reported the host unreachable.

? [l83-trace] A traceroute shows replies from hops 1 and 2, then only * * *. Where is the fault most likely to be?
( ) On the source host
( ) Between the source and hop 1
(x) At or just after hop 2, the last router that replied
( ) On every router in the path

## Packet Captures

### When the counters aren't enough

Sometimes you need to see the actual packets: is the DHCP Offer leaving the server? Which TCP port is the application really using? A **packet capture** records frames for analysis in **Wireshark**.

- **On a PC**: run Wireshark on the host itself.
- **SPAN (port mirroring)**: the switch copies traffic from one port or VLAN to another port where a laptop runs Wireshark.

```cli
SW1(config)# monitor session 1 source interface gi0/1 both
SW1(config)# monitor session 1 destination interface gi0/24
SW1# show monitor session 1
```

- **Embedded Packet Capture**: IOS XE routers and switches can capture packets themselves and save them as a .pcap file: `monitor capture CAP interface g1 both`, `monitor capture CAP match any`, `monitor capture CAP start`.

? [l83-span] What does a SPAN session on a switch do?
( ) Blocks traffic on a port for inspection
(x) Copies the traffic of one port or VLAN to another port for analysis
( ) Encrypts traffic between two switches
( ) Forwards captured packets to a syslog server

## Three Faults on the Campus

### Investigate

In this lesson's lab, DSW1 routes for VLAN 10 and VLAN 20 over an LACP port channel to the access switch ASW1. After a weekend change, PC1 can't reach its gateway and PC2 can't leave its switch. Use the show commands to find all three faults before you change anything: the bundle, the trunk and the SVIs.

[task 1]

### Fix, one change at a time

The port channel never formed, and even when it does it must be a trunk.

[task 2]

Both VLANs must cross the trunk.

[task 3]

VLAN 20's SVI has an address from the wrong subnet, so PC2's gateway doesn't exist.

[task 4]

### Verify

Ping PC2 from PC1. The packets cross the bundle to DSW1, are routed between the SVIs, and come back.

[task 5]

## Lesson Summary

### What to remember

- **Method**: define the problem, gather, isolate, fix one thing at a time, verify, document.
- **Approaches**: bottom-up, top-down, **divide and conquer** (start with ping), follow the path.
- `show logging` reads the device's own account of what went wrong.
- Ping marks: `!` reply, `.` timeout, `U` unreachable. **Extended ping** with `source` tests the route **back**.
- **Traceroute** finds the last router that answers; `* * *` is where to look.
- **Captures**: Wireshark on a host, **SPAN** (`monitor session`) on a switch, **Embedded Packet Capture** on IOS XE.

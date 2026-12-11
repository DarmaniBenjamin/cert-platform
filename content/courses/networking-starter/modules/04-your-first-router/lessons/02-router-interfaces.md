---
key: 4.2
title: Router Interfaces
description: Interface names, giving an interface an address, bringing it up, and reading what show ip interface brief tells you.
objectives: 4.2
---

## Interface Names

### Type, slot and port

Every router interface has a name made of its **type** and its **position**:

- `GigabitEthernet0/0`: a 1 Gbps Ethernet port, slot 0, port 0.
- `GigabitEthernet0/1`: the next port along.
- `GigabitEthernet0/0/0`: on newer routers, a third number for the sub-slot.

You can shorten them like any command: `g0/0`, `gi0/0` and `int g0/1` all work. When you're not sure what a router has, `show ip interface brief` lists every interface.

? [s42-name] What does the 1 in GigabitEthernet0/1 identify?
( ) The interface's speed
(x) The port number
( ) The VLAN
( ) The router's number

## Configuring an Interface

### Three commands

A router interface needs an address and has to be turned on. Router interfaces start **shut down**, unlike switch ports:

```cli
R1(config)# interface GigabitEthernet0/0
R1(config-if)# description Front desk LAN
R1(config-if)# ip address 192.168.1.1 255.255.255.0
R1(config-if)# no shutdown
```

- `description` is a label for people. It changes nothing, but six months later you'll be glad it's there.
- `ip address` takes the address **and** the subnet mask.
- `no shutdown` turns the interface on. Forgetting it is the most common beginner mistake.

This address is usually the **default gateway** for every device on that network. The common convention is the first usable address, `.1`.

? [s42-noshut] Which command turns a router interface on? = no shutdown | no shut

? [s42-gateway] A router interface on the front desk network has the address 192.168.1.1. What should the front desk PCs use as their default gateway? = 192.168.1.1

## Is It Working?

### Status and protocol

`show ip interface brief` gives each interface two columns that tell you a lot:

```cli
R1# show ip interface brief
Interface              IP-Address      OK? Method Status                Protocol
GigabitEthernet0/0     192.168.1.1     YES manual up                    up
GigabitEthernet0/1     192.168.2.1     YES manual administratively down down
GigabitEthernet0/2     unassigned      YES unset  down                  down
```

- **up / up**: working.
- **administratively down / down**: someone (or the factory) shut it down. Fix: `no shutdown`.
- **down / down**: it's turned on, but nothing is working at the other end: no cable, a bad cable, or the other device is off.

? [s42-admin] An interface shows "administratively down". What is the most likely fix?
(x) Run no shutdown on it
( ) Replace the cable
( ) Restart the router
( ) Change its IP address

? [s42-cable] An interface has no shutdown configured but still shows down / down. What should you check first? = the cable | cable | the cable and the other device | the other device | the connection

## Lesson Summary

### What to remember

- Interface names are **type + slot/port**: `GigabitEthernet0/0`, shortened to `g0/0`.
- Configure with `interface`, `ip address <address> <mask>` and `no shutdown`; add a `description`.
- Router interfaces start **shut down**.
- The interface's address is the **default gateway** for its network.
- **up/up** works; **administratively down** needs `no shutdown`; **down/down** means check the cable and the device at the other end.

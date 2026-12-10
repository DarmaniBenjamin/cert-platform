---
key: 3.3
title: Check, Manage and Save
description: The show commands you'll use every day, giving a switch an address so you can manage it, and saving your work so it survives a restart.
objectives: 3.3
---

## Look Before and After You Change

### The show commands

Changes are only half the job; you always check them. These run in privileged mode (`#`):

- `show running-config`: the configuration the device is using right now.
- `show ip interface brief`: one line per interface with its address and whether it's up.
- `show version`: the IOS version, model, memory and how long it's been running.
- `show interfaces status` (switches): every port, its speed and whether something is plugged in.
- `show mac address-table` (switches): which MAC address was learned on which port.

? [s33-runcfg] Which command shows the configuration a device is using right now? = show running-config | show run | sh run | show running config | sh running-config

## Managing a Switch Remotely

### The management address

A switch forwards traffic without needing an IP address of its own. But to reach it over the network (to ping it, or log in with SSH), it needs one. On a basic switch that address goes on a virtual interface for **VLAN 1**, called an **SVI** (switched virtual interface):

```cli
FRONT-SW(config)# interface vlan 1
FRONT-SW(config-if)# ip address 192.168.1.2 255.255.255.0
FRONT-SW(config-if)# no shutdown
```

Like router interfaces, the SVI starts out **shut down**, so `no shutdown` matters. To be managed from other networks, the switch also needs a gateway:

```cli
FRONT-SW(config)# ip default-gateway 192.168.1.1
```

? [s33-svi] On which interface does a basic switch's management IP address go? = vlan 1 | interface vlan 1 | vlan1 | interface vlan1 | the vlan 1 interface | svi

? [s33-noshut] You configured an IP address on interface vlan 1 but can't ping it. Which command did you probably forget? = no shutdown | no shut

## Saving Your Work

### Running config vs startup config

A Cisco device keeps two configurations:

- The **running-config** is in RAM. Every command you type changes it immediately, and it is **lost** when the device restarts.
- The **startup-config** is saved in NVRAM. It is what the device loads when it boots.

So if you configure a switch and the power fails before you save, all your work is gone. Save with either command:

```cli
FRONT-SW# copy running-config startup-config
FRONT-SW# write memory
```

Both do the same thing (`wr` is the shortest form). Check with `show startup-config`.

? [s33-lost] A switch restarts. Which configuration does it load? = startup-config | startup config | the startup-config | startup | the startup config

? [s33-save] Which command saves the running configuration so it survives a restart?
( ) show running-config
(x) copy running-config startup-config
( ) reload
( ) erase startup-config

> Note: `reload` restarts the device, and `erase startup-config` wipes the saved configuration. Both are useful in a lab, and both are dangerous on a live network.

## Lesson Summary

### What to remember

- Always verify with `show running-config`, `show ip interface brief`, `show version`.
- A switch's management address goes on **interface vlan 1** (an SVI), which needs `no shutdown`; `ip default-gateway` lets other networks reach it.
- **running-config** (RAM) is live and lost at restart; **startup-config** (NVRAM) is loaded at boot.
- Save with `copy running-config startup-config` or `write memory`.

---
key: 3.4
title: Hands-On: Set Up Your First Switch
description: Take a Cisco switch straight out of the box and make it ready for work: named, secured, reachable and saved.
lab: starter-first-switch
labTasks: all
objectives: 3.4
labObjectives:
- Move between IOS command modes
- Configure a hostname and secure the switch
- Give the switch a management address and test it
- Save the configuration
---

## The Job

### A new switch for the front desk

The front desk is getting a new **Cisco Catalyst 2960** switch. Two PCs are already plugged in: PC-A (`192.168.1.10`) and PC-C (`192.168.1.11`). The switch still has its factory settings, so before it goes into service you'll set it up properly:

- Name: **FRONT-SW**
- Passwords on privileged mode and the console, with plain-text passwords scrambled
- Management address: **192.168.1.2/24**
- Configuration saved

Pick passwords you'll remember: once you set the console password, the lab may ask for it when you log back in.

## Step by Step

### Look around

Select the **Switch**. It starts with the setup dialog; answer `no` and press Enter. Then move to privileged mode and look at the factory configuration:

```cli
Would you like to enter the initial configuration dialog? [yes/no]: no
Switch> enable
Switch# show running-config
```

[task 1]

? [s34-before] Before you change anything, what is the switch called? = Switch

### Name it

```cli
Switch# configure terminal
Switch(config)# hostname FRONT-SW
```

[task 2]

### Lock it down

Set the enable secret, the console password with `login`, and scramble plain-text passwords. Use the commands from the last lesson, with passwords of your own:

[task 3]

? [s34-hash] After service password-encryption, which password still uses a stronger hash than the others?
(x) The enable secret
( ) The console password
( ) Both are the same
( ) Neither is stored

### Give it an address

Configure **interface vlan 1** with `192.168.1.2 255.255.255.0` and don't forget to bring it up:

[task 4]

Check it with `show ip interface brief`. **Vlan1** should be `up` with your address.

### Test and save

A setup isn't finished until it is tested and saved. Ping the switch from **PC-A**:

```cli
C:\> ping 192.168.1.2
```

Then back on the switch, save the configuration:

```cli
FRONT-SW# copy running-config startup-config
```

[task 5]

> Note: If you change anything after saving, this task loses its tick, because the saved copy no longer matches what's running. Save again and it's back. A real switch behaves the same way: unsaved changes are lost at the next restart.

## Where This Leads

### You configured a real Cisco switch

Naming, securing, addressing and saving is exactly the routine a network technician follows on every new device, and you just did it with real IOS commands.

In the next module you'll configure a **router** and connect two networks yourself. In the full **CCNA course**, the same switch gets VLANs to split the office into separate networks, SSH instead of the console for secure remote access, and port security to stop unknown devices plugging in.

## Lesson Summary

### What to remember

- New device routine: answer **no** to setup, then **name** it, **secure** it, give it a **management address**, **test**, and **save**.
- `hostname`, `enable secret`, `line console 0` + `password` + `login`, `service password-encryption`.
- `interface vlan 1`, `ip address`, `no shutdown` for the management address.
- Test with `ping`, check with `show ip interface brief`, save with `copy running-config startup-config`.

---
key: 2.6
title: Getting Started with the Cisco IOS CLI
description: Navigate the Cisco IOS command line, then configure a brand-new router and switch from scratch, with hostnames, addresses, switch management, passwords and a saved configuration.
lab: basic-lan
labTasks: all
objectives: 1.3
labObjectives:
- Name the router R1 and the switch S1
- Address and enable the router's LAN interface
- Give the switch a management address and default gateway
- Secure both devices with an enable secret, console password and password encryption
- Verify connectivity and save both configurations
---

## Meeting the Cisco IOS Command Line

### Getting connected

Cisco routers and switches run **IOS (Internetwork Operating System)**, managed through a text **command-line interface (CLI)**. A brand-new device has no IP address, so the first connection is always made through its **console port**, using a console cable (or USB) and a terminal program set to **9600 baud**. Once the device has an address, administrators normally connect remotely using **SSH**, which you will configure in Module 11.

The lab on the right contains a new **Cisco 2911 router** and a new **Catalyst 2960 switch**, both with no configuration at all, plus two PCs on `192.168.1.0/24`. By the end of this lesson you will have configured it all yourself.

### The setup dialog

When an unconfigured device boots, it offers to run the **initial configuration dialog**. Real engineers almost always decline it and configure the device by hand. Select **R1** in the lab and answer `no`:

```cli
Would you like to enter the initial configuration dialog? [yes/no]: no

Press RETURN to get started!

Router>
```

Do the same on the switch when you get to it.

? [l26-console-first] Why is the first connection to a new Cisco device made through the console port?
( ) The console port is faster than Ethernet
(x) The device has no IP address yet, so it can't be reached over the network
( ) SSH is not supported on new devices
( ) The console port is the only port that supports passwords

## Command Modes

### Moving between modes

IOS has a hierarchy of **modes**, and the prompt always shows where you are:

- **User EXEC** `Router>`: basic monitoring only.
- **Privileged EXEC** `Router#`: every show command, plus saving and rebooting. Enter it with `enable`.
- **Global configuration** `Router(config)#`: changes that affect the whole device. Enter it with `configure terminal`.
- **Interface configuration** `Router(config-if)#`: settings for one interface, entered with `interface <name>`.
- **Line configuration** `Router(config-line)#`: settings for the console or remote access lines, entered with `line console 0` or `line vty 0 4`.

![Cisco IOS command modes from user EXEC to interface configuration, with the commands that move between them](media/ccna-ios-modes.svg)

`exit` goes back one level, and `end` (or **Ctrl+Z**) jumps straight back to privileged EXEC.

```cli
Router> enable
Router# configure terminal
Enter configuration commands, one per line.  End with CNTL/Z.
Router(config)# interface gigabitethernet0/0
Router(config-if)# exit
Router(config)# end
Router#
```

**What each line does:**

- `enable`: move up from user mode to privileged mode. The prompt changes from `>` to `#`.
- `configure terminal`: start changing the device's settings ("configure from the terminal", the keyboard you are typing on). The prompt becomes `(config)#`.
- `interface gigabitethernet0/0`: pick one port to configure, here GigabitEthernet port 0/0. The prompt becomes `(config-if)#`, short for "configuring an interface".
- `exit`: go back one level, to `(config)#`.
- `end`: leave configuration completely and return to `#`.

? [l26-config-prompt] Which command moves you from privileged EXEC mode to global configuration mode? = configure terminal | conf t | config t

? [l26-end] Which command returns you directly to privileged EXEC mode from any configuration mode? = end | ctrl+z | ctrl-z

### Help, shortcuts and errors

IOS is built to help you as you type:

- **`?`** lists the commands available in the current mode. After a word, such as `show ?`, it lists what can come next.
- **Tab** completes a partly typed keyword.
- **Abbreviations** work as long as they're unambiguous: `conf t` = `configure terminal`, `sh ip int br` = `show ip interface brief`.
- The **up arrow** recalls previous commands.
- **`do`** runs an EXEC command from configuration mode: `do show ip interface brief`.

When you type something wrong, IOS points at the problem with a caret:

```cli
Router# show ip interfase brief
                ^
% Invalid input detected at '^' marker.
```

? [l26-do] From global configuration mode, how do you run show ip interface brief without leaving configuration mode? = do show ip interface brief | do sh ip int br | do show ip int brief

## Building the Network

### Naming the devices

Start with names. Hostnames make the prompt tell you which device you are on, which matters once you manage dozens of them. Configure **R1** first, then select the switch and name it **S1**:

```cli
Router> enable
Router# configure terminal
Router(config)# hostname R1
R1(config)# end
```

```cli
Switch> enable
Switch# configure terminal
Switch(config)# hostname S1
S1(config)# end
```

**What each line does:**

- `hostname R1`: give the device the name `R1`. The prompt changes straight away, so you always know which device you are typing on.
- `end`: finish configuring and go back to the `#` prompt.

[task 1]

### Addressing the router's LAN interface

A router interface needs an IP address and mask. Router interfaces are also **administratively down by default**, so they must be enabled with `no shutdown`. On **R1**:

```cli
R1# configure terminal
R1(config)# interface gigabitethernet0/0
R1(config-if)# ip address 192.168.1.1 255.255.255.0
R1(config-if)# no shutdown
R1(config-if)# end
R1# show ip interface brief
```

**What each line does:**

- `interface gigabitethernet0/0`: choose the router port that connects to the LAN switch.
- `ip address 192.168.1.1 255.255.255.0`: give that port the address `192.168.1.1`. The second number is the **subnet mask** (`/24`), which tells the router that `192.168.1.0` to `192.168.1.255` is on this port.
- `no shutdown`: turn the port on. Router ports start switched off; `shutdown` switches a port off, and putting `no` in front of a command cancels it.
- `end`: leave configuration mode.
- `show ip interface brief`: list every interface with its address and whether it is working. It's the command you will use most.

In the output, Gi0/0 should now show `192.168.1.1` with Status and Protocol both **up**. This address is the **default gateway** for the PCs on the LAN.

[task 2]

? [l26-no-shut] A router interface has an IP address but still shows "administratively down". Which interface command fixes this? = no shutdown | no shut

### Giving the switch a management address

A Layer 2 switch forwards frames without needing any IP address. To **manage** it remotely, though, it needs one. You put it on a virtual interface called an **SVI (switched virtual interface)**, here the interface for VLAN 1. Because the switch doesn't route, you also tell it where its **default gateway** is, so it can reply to administrators on other networks. On **S1**:

```cli
S1# configure terminal
S1(config)# interface vlan 1
S1(config-if)# ip address 192.168.1.2 255.255.255.0
S1(config-if)# no shutdown
S1(config-if)# exit
S1(config)# ip default-gateway 192.168.1.1
S1(config)# end
```

**What each line does:**

- `interface vlan 1`: open the switch's **virtual** interface for VLAN 1 (the SVI). It isn't a physical port; it's the switch's own "network card" for management.
- `ip address 192.168.1.2 255.255.255.0`: give the switch the address `192.168.1.2` so you can reach it over the network.
- `no shutdown`: turn the virtual interface on.
- `exit`: go back to global configuration.
- `ip default-gateway 192.168.1.1`: tell the switch to send traffic for other networks to the router at `192.168.1.1`, just like a PC's default gateway.

[task 3]

? [l26-svi] On a Layer 2 switch, where is the management IP address configured?
( ) On a physical FastEthernet port
(x) On a VLAN interface (SVI), such as interface vlan 1
( ) On the console line
( ) It can't be given an IP address

? [l26-switch-gateway] Which global command tells a Layer 2 switch where to send traffic for other networks? = ip default-gateway | ip default-gateway 192.168.1.1

## Securing Access

### Passwords on every way in

An unsecured device lets anyone with a cable take full control. At a minimum, secure privileged EXEC mode and the console:

- **`enable secret`** protects privileged EXEC mode. The password is stored as a **hash**, never as plain text. (An older command, `enable password`, stores it weakly and shouldn't be used.)
- On **`line console 0`**, `password` sets the console password and **`login`** makes the device ask for it. Without `login`, the password is never checked.
- **`service password-encryption`** scrambles the line passwords in the configuration, so they can't be read over someone's shoulder. It is weak (type 7) encryption, so it stops casual viewing, not a determined attacker.

The remote access lines (`line vty 0 4`) need the same protection. In Module 11 you will secure them with SSH, local usernames and AAA.

Configure both devices. On **R1**, then repeat the same commands on **S1**:

```cli
R1# configure terminal
R1(config)# enable secret class
R1(config)# line console 0
R1(config-line)# password cisco
R1(config-line)# login
R1(config-line)# exit
R1(config)# service password-encryption
R1(config)# end
```

**What each line does:**

- `enable secret class`: require the password `class` before anyone can use the `enable` command, and store it scrambled (hashed).
- `line console 0`: open the settings for the console port (there is only one, number 0).
- `password cisco`: set the console password to `cisco`.
- `login`: make the console actually ask for that password. Without this line the password is ignored.
- `exit`: go back to global configuration.
- `service password-encryption`: hide every plain-text password in the configuration, such as the console password, so nobody can read it over your shoulder.

[task 4]

> Note: `class` and `cisco` are traditional lab passwords. On real equipment always use long, unique passwords. Module 11 covers secure device access.

? [l26-login] A console password is configured, but the device never asks for it. Which line command is missing? = login

? [l26-enable-secret] Why should you use enable secret instead of enable password?
(x) enable secret stores the password as a hash
( ) enable secret also sets the console password
( ) enable password is not supported on switches
( ) enable secret makes the password shorter

## Verifying and Saving

### Running versus startup configuration

Every change you make goes into the **running configuration**, which lives in **RAM** and is lost when the device restarts. The **startup configuration** is stored in **NVRAM** and loaded at boot. Until you copy one to the other, a power cut will undo all your work.

- `show running-config` displays the current configuration.
- `show startup-config` displays the saved one.
- `copy running-config startup-config` saves your work (`write memory` is an older shortcut that does the same).

First prove the network works: from **PC1**, ping PC2 and the switch's management address. Then save **both** devices:

```cli
C:\> ping 192.168.1.11
C:\> ping 192.168.1.2
```

`ping` sends a few small test messages to an address and shows whether replies come back. Replies mean the two devices can reach each other.

```cli
R1# copy running-config startup-config
Destination filename [startup-config]?
Building configuration...
[OK]
```

`copy running-config startup-config` copies the settings you are using now (the **running** configuration) into the saved file the device loads when it starts up (the **startup** configuration). Press Enter at the `Destination filename` question to accept the name in brackets.

[task 5]

? [l26-ram-config] Where is the running configuration stored? = RAM

? [l26-save] Which command saves the running configuration so it survives a reload? = copy running-config startup-config | copy run start | write memory | wr

When every task is green, run `show running-config` on R1 and find each change you made: the hostname, the interface address, the encrypted console password and the hashed enable secret. Being able to read a configuration is just as important as typing one.

## Lesson Summary

### What to remember

- New devices are configured through the **console port**; decline the setup dialog with `no`.
- Modes: **user EXEC `>`**, **privileged EXEC `#`** (`enable`), **global config** (`configure terminal`), **interface** and **line** config. `exit` goes back a level; `end` returns to privileged EXEC.
- Use `?`, Tab and abbreviations; `do` runs EXEC commands from config mode.
- Router interfaces need an **IP address** and **`no shutdown`**.
- A Layer 2 switch is managed through an **SVI** (`interface vlan 1`) plus **`ip default-gateway`**.
- Secure with **`enable secret`**, a console **`password` plus `login`**, and **`service password-encryption`**.
- The **running-config** (RAM) is lost on reload unless saved to the **startup-config** (NVRAM) with `copy running-config startup-config`.

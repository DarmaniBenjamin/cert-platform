---
key: 6.4
title: Device Management Access and SSH
description: The ways administrators reach a network device, how to protect them with local passwords and accounts, why SSH replaces Telnet, and how to configure and use SSH version 2.
lab: ssh-access
labTasks: all
objectives: 2.8, 4.8, 5.3
labObjectives:
- Set a domain name and generate RSA keys
- Create a local user account and an enable secret
- Restrict the VTY lines to SSH with local login, and force SSH version 2
- Confirm Telnet is refused
- Log in over SSH from an admin PC and verify the session
---

## Ways to Manage a Device

### In-band and out-of-band

- **Console**: a cable plugged directly into the console port, at the device. Works even with no network configuration, so it's how every device is first set up and how you recover one that's unreachable. This is **out-of-band** management.
- **Telnet** (TCP 23): a remote command line over the network. Everything, **including passwords, is sent in clear text**. Avoid it.
- **SSH** (TCP 22): the same remote command line, but **encrypted**. The standard for remote CLI access.
- **HTTP** (TCP 80) and **HTTPS** (TCP 443): web-based management, used by WLCs and many small devices. Use only HTTPS.
- **SNMP**, **NETCONF** and **REST APIs**: management by software rather than people (Module 9 and beyond).

Remote methods are **in-band**: they use the same network the device is forwarding. If the network breaks, you may lose access, which is why larger networks keep a separate management network or console servers.

![Managing a router by console, by SSH over the production network, and over a separate management network](media/ccna-mgmt-access.svg)

### Central authentication: AAA

Instead of creating accounts on every device, large networks use **AAA** (authentication, authorization and accounting) with a central server:

- **TACACS+**: Cisco-designed, uses **TCP 49**, encrypts the **whole** packet, and separates authentication from authorization, so it can control **which commands** each admin may run. The usual choice for device administration.
- **RADIUS**: an open standard, uses **UDP 1812/1813**, encrypts **only the password**, and combines authentication and authorization. The usual choice for network access (802.1X, VPN users, Wi-Fi).

Devices keep a **local** account as a fallback in case the AAA server can't be reached.

? [l64-telnet-port] Which TCP port does Telnet use? = 23

? [l64-ssh-port] Which TCP port does SSH use? = 22

? [l64-tacacs] Which AAA protocol encrypts the entire packet and can authorize individual commands?
(x) TACACS+
( ) RADIUS
( ) SNMPv2c
( ) Telnet

## Local Passwords

### Protecting each way in

```cli
R1(config)# enable secret Class12345
R1(config)# line console 0
R1(config-line)# password ConPass1
R1(config-line)# login
R1(config-line)# exec-timeout 5 0
R1(config-line)# exit
R1(config)# service password-encryption
```

- **enable secret** protects privileged EXEC mode and is stored as a strong hash. Always use it rather than `enable password`, which is stored in plain text. If both are set, the secret wins.
- A **line password** with `login` asks for that password on the console or VTY lines.
- `exec-timeout 5 0` logs an idle session out after 5 minutes.
- **service password-encryption** scrambles the plain-text passwords in the configuration (type 7). It only stops someone reading them over your shoulder: type 7 is easily reversed.

### Local user accounts

Better than shared line passwords: each admin gets their own **username**, and the line uses `login local` to ask for a username and password:

```cli
R1(config)# username admin secret Cisco123!
R1(config)# line vty 0 4
R1(config-line)# login local
```

With personal accounts, logs show **who** did what, and you can remove one person's access without changing everyone's password.

? [l64-secret] Which command protects privileged EXEC mode with a hashed password? = enable secret

? [l64-type7] What does service password-encryption protect against?
( ) Brute-force attacks
(x) Casual viewing of passwords in the configuration
( ) Sniffing of Telnet sessions
( ) Unauthorized SSH logins

? [l64-login-local] Which line command makes a VTY line ask for a username and password from local accounts? = login local

### Privilege levels

Every login on a Cisco device has a **privilege level** from 0 to 15. The level decides which commands that person can run:

| Level | Prompt | What it allows |
|---|---|---|
| 0 | `R1>` | Almost nothing: `logout`, `enable`, `disable`, `help` and `exit`. Rarely used. |
| 1 | `R1>` | **User EXEC**, the default. Basic `show` commands, `ping` and `traceroute`, but no configuration. |
| 2 to 14 | | Custom levels. You build them yourself by moving chosen commands to a level with `privilege exec level`. |
| 15 | `R1#` | **Privileged EXEC**: every command, including `configure terminal`. This is where `enable` takes you. |

A local account gets level 1 unless you give it another. Adding `privilege 15` lets that admin land straight at `R1#` after logging in, with no `enable` step:

```cli
R1(config)# username kezia privilege 15 secret Str0ng-Passphrase
R1(config)# username helpdesk secret View-0nly-Pass
```

Here kezia logs in at `R1#`. helpdesk logs in at `R1>` and still needs the enable secret to go any further. To check which level you're at, use `show privilege`:

```cli
R1# show privilege
Current privilege level is 15
```

Give privilege 15 only to people who should be able to change the configuration. Staff who only need to look can stay at level 1.

? [l64-priv15] An account is created with username kezia privilege 15 secret Str0ng-Passphrase. Where does kezia land after logging in over SSH?
( ) User EXEC mode (R1>)
(x) Privileged EXEC mode (R1#)
( ) Global configuration mode (R1(config)#)
( ) Interface configuration mode

? [l64-priv-default] What privilege level does a local account get when no privilege is given? = 1 | level 1 | privilege 1

## Configuring SSH

### Prerequisites

SSH needs an encryption key pair, and the key's name is built from the hostname and domain name, so:

- a **hostname** other than the default;
- an **ip domain-name**;
- **RSA keys**, generated with `crypto key generate rsa`. Use at least **1024** bits; **2048** is recommended. SSH version 2 needs at least 768.

```cli
R1(config)# ip domain-name ccna.lab
R1(config)# crypto key generate rsa modulus 2048
The name for the keys will be: R1.ccna.lab
% The key modulus size is 2048 bits
% Generating 2048 bit RSA keys, keys will be non-exportable...[OK]
%SSH-5-ENABLED: SSH 1.99 has been enabled
```

"1.99" means the router accepts both SSH version 1 and 2. Version 1 has known weaknesses, so force version 2.

This lesson's lab is ready: R1 is at 192.168.1.1 and the admin PC at 192.168.1.10. Prepare R1 now.

[task 1]

[task 2]

### Locking down the VTY lines

The **VTY lines** (virtual terminal lines, usually `0 4` or `0 15`) are the remote sessions. Allow only SSH, with local accounts:

```cli
R1(config)# line vty 0 4
R1(config-line)# login local
R1(config-line)# transport input ssh
R1(config-line)# exit
R1(config)# ip ssh version 2
```

`transport input ssh` refuses Telnet completely. Other values are `telnet`, `all` and `none`.

[task 3]

? [l64-transport] Which line command allows SSH but refuses Telnet? = transport input ssh

? [l64-prereq] Which is NOT required before a router can accept SSH connections?
( ) A hostname other than Router
( ) A domain name
( ) RSA keys
(x) An SNMP community

### Test it from the admin PC

Try Telnet first. It must fail:

```cli
C:\> telnet 192.168.1.1
Connecting To 192.168.1.1...Could not open connection to the host, on port 23: Connect failed
```

[task 4]

Now connect with SSH, giving the username with `-l`:

```cli
C:\> ssh -l admin 192.168.1.1
admin@192.168.1.1's password:

R1>enable
Password:
R1#show users
    Line       User       Host(s)              Idle       Location
   0 con 0                idle                 00:00:00 
*  2 vty 0     admin      idle                 00:00:00 192.168.1.10
```

The asterisk marks your own session, on **vty 0**, from 192.168.1.10. Note that `enable` over a remote session needs an enable secret: without one, IOS replies `% No password set`. Check `show ip ssh` too, then type `exit` to close the connection.

[task 5]

? [l64-no-enable] Over SSH, enable replies "% No password set". What is missing?
( ) A local username
( ) RSA keys
(x) An enable secret
( ) The transport input command

## Lesson Summary

### What to remember

- **Console** = out-of-band; **Telnet (23)** is clear text; **SSH (22)** is encrypted; prefer **HTTPS** over HTTP.
- **TACACS+** (TCP 49, whole packet encrypted, command authorization) for admins; **RADIUS** (UDP 1812/1813) for network access.
- `enable secret`, line `password` + `login`, `exec-timeout`, `service password-encryption` (weak type 7).
- `username NAME secret PASSWORD` + `login local` gives personal accounts.
- Privilege levels run 0 to 15: **1** = user EXEC (`R1>`, the default), **15** = privileged EXEC (`R1#`). `username NAME privilege 15 ...` logs that admin straight in at `R1#`; check with `show privilege`.
- SSH: **hostname**, **ip domain-name**, **crypto key generate rsa** (≥1024 bits), `ip ssh version 2`, VTY `login local` + `transport input ssh`.
- Verify with `show ip ssh` and `show users`.

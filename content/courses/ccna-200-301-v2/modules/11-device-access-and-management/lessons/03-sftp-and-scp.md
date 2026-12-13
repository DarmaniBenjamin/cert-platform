---
key: 11.3
title: Managing Configurations and IOS Files with SFTP and SCP
description: Where a Cisco device keeps its configurations and IOS images, why TFTP and FTP aren't safe for moving them, and how to back up configurations and upgrade IOS securely with SCP and SFTP over SSH.
lab: none
labTasks: all
objectives: 4.2
---

## The Files on a Cisco Device

### Configurations and images

Every Cisco router and switch keeps a handful of files you'll need to copy on and off it:

- **running-config**: the configuration in use now, held in **RAM**. It's lost at a reload unless you save it.
- **startup-config**: the saved configuration in **NVRAM**, loaded at boot.
- The **IOS image**: the operating system, stored in **flash** (on IOS XE, `bootflash:`), such as `isr4300-universalk9.17.09.04a.SPA.bin`.

```cli
R1# dir flash:
Directory of flash:/
    1  -rw-   468488448  isr4300-universalk9.17.09.04a.SPA.bin
    2  -rw-        5627  backup-2026-12.cfg

R1# show version | include image
System image file is "bootflash:isr4300-universalk9.17.09.04a.SPA.bin"
```

Network teams copy configurations off devices for **backups** and change records, and copy new IOS images on for **upgrades**. The question is how to copy them safely.

? [l113-running] Where is a router's running configuration stored? = ram

### Why not TFTP or FTP?

**TFTP** (UDP 69) has no usernames or passwords at all, and **FTP** (TCP 20 and 21) sends its username, password and every byte of the file in **clear text**. A configuration contains password hashes, SNMP communities and VPN keys, so anyone capturing the traffic gets them. Both still turn up in labs and old networks, but a secure network uses protocols that run over **SSH**:

| Protocol | Runs over | Port | Authenticated | Encrypted |
|---|---|---|---|---|
| TFTP | UDP | 69 | No | No |
| FTP | TCP | 20, 21 | Yes, in clear text | No |
| **SCP** | SSH | TCP 22 | Yes | Yes |
| **SFTP** | SSH | TCP 22 | Yes | Yes |

![A router copying an IOS image to a server with TFTP or FTP](media/ccna-tftp-ftp.svg)

? [l113-port] Which port do SCP and SFTP use? = 22 | tcp 22 | tcp port 22

## Copying Files with SCP

### The router as an SCP client

The router can **push** a file to an SCP server, or **pull** one from it, with `copy`. The username and server go in the URL:

```cli
R1# copy running-config scp://netadmin@10.0.0.50/backups/R1.cfg
Address or name of remote host [10.0.0.50]?
Destination username [netadmin]?
Destination filename [backups/R1.cfg]?
Password:
!
5627 bytes copied in 1.204 secs
```

### The router as an SCP server

An administrator's laptop can also copy files straight to or from the router. Turn on the SCP server; it uses the router's existing SSH setup and its local or AAA users, and the user needs privilege level 15:

```cli
R1(config)# ip scp server enable
```

From the laptop:

```cli
$ scp isr4300-universalk9.17.12.04.SPA.bin netadmin@10.0.0.1:bootflash:
```

? [l113-scp-server] Which command lets an administrator copy files to and from a router with SCP? = ip scp server enable

## Copying Files with SFTP

### The router as an SFTP client

SFTP is a full file-transfer protocol running over SSH: it can list directories, resume and rename, where SCP only copies. On IOS the router is an SFTP **client**:

```cli
R1# copy running-config sftp://netadmin@10.0.0.50/backups/R1.cfg
R1# copy sftp://netadmin@10.0.0.50/images/isr4300-universalk9.17.12.04.SPA.bin bootflash:
```

You can store the username once so you don't type it each time:

```cli
R1(config)# ip sftp username netadmin
R1(config)# ip sftp password Str0ngPass!
```

Both SCP and SFTP need the router to have SSH working: a hostname, a domain name, an RSA key and a user, as you set up in Lesson 11.1.

? [l113-which] A security audit says configuration backups must never cross the network in clear text. Which protocols could you use?
( ) TFTP or FTP
(x) SCP or SFTP
( ) TFTP or SCP
( ) FTP or SFTP

## Upgrading IOS Safely

### The steps

1. **Check the space**: `dir bootflash:` and `show version`. Delete old images you no longer need.
2. **Copy the new image** with SCP or SFTP.
3. **Verify** it wasn't corrupted: compare its hash with the one Cisco publishes:

```cli
R1# verify /md5 bootflash:isr4300-universalk9.17.12.04.SPA.bin
```

4. **Point the boot** at the new image and save:

```cli
R1(config)# no boot system
R1(config)# boot system bootflash:isr4300-universalk9.17.12.04.SPA.bin
R1(config)# end
R1# copy running-config startup-config
```

5. **Reload** in a maintenance window, then confirm with `show version`.

? [l113-verify] Which command checks that a copied IOS image matches Cisco's published hash? = verify /md5 | verify | verify /sha512

## Lesson Summary

### What to remember

- **running-config** in RAM, **startup-config** in NVRAM, the **IOS image** in flash or bootflash.
- **TFTP** (UDP 69) has no authentication; **FTP** (TCP 20/21) sends everything in clear text.
- **SCP** and **SFTP** run over **SSH** (TCP 22): authenticated and encrypted.
- Router as client: `copy running-config scp://user@server/file` or `sftp://...`. Router as SCP server: `ip scp server enable`.
- Upgrade: check space, copy, `verify /md5`, `boot system`, save, reload, `show version`.

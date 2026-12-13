---
key: 9.6
title: TFTP, FTP and Managing IOS Files
description: How TFTP and FTP differ, the Cisco file systems, backing up configurations with copy, and upgrading the IOS image safely.
lab: none
labTasks: all
objectives: 4.9
---

## TFTP and FTP

### Two ways to move files

Network devices need to send and receive files: configuration backups, new IOS images, licence files. Two protocols do most of this work.

**TFTP (Trivial File Transfer Protocol)**

- Uses **UDP port 69**.
- No login: anyone who can reach the server can read or write files.
- No directory listing and very little error recovery; it acknowledges every block, so it's slow on long links.
- Simple and tiny, which is why devices use it for quick backups and booting.

**FTP (File Transfer Protocol)**

- Uses **TCP**: port **21** for the control connection and port **20** (active mode) or a negotiated port (passive mode) for data.
- Requires a **username and password**, which are sent in clear text.
- Supports listing, renaming and deleting files, and is reliable for large transfers.

For secure transfers use **SCP** or **SFTP**, which run over SSH.

![A router copying an IOS image to a server with TFTP or FTP](media/ccna-tftp-ftp.svg)

? [l96-tftp-port] Which port and transport does TFTP use? = udp 69 | 69

? [l96-ftp-ports] FTP uses two TCP connections. Which port carries the control connection? = 21

? [l96-auth] Which protocol requires a username and password before transferring files?
( ) TFTP
(x) FTP
( ) Both
( ) Neither

## Cisco File Systems

### Where things are stored

- **flash:** holds the **IOS image** (the operating system file, for example c2900-universalk9-mz.SPA.157-3.M8.bin). It keeps its contents through a reload.
- **nvram:** holds the **startup-config**.
- **RAM** holds the **running-config** and the running IOS.
- **ROM** holds the bootstrap and ROMMON, used when no valid IOS can be loaded.

`show flash:` lists the files in flash and the free space; `show version` shows which image was booted, the uptime and the configuration register; `show file systems` lists every file system.

? [l96-nvram] Where is the startup-config stored? = nvram

? [l96-image] Which command shows the IOS image file and free space in flash? = show flash | show flash:

## Copying Files

### copy SOURCE DESTINATION

The `copy` command always reads **from** the first argument **to** the second, and then prompts for the details:

```cli
R1# copy running-config startup-config
R1# copy running-config tftp:
Address or name of remote host []? 192.168.1.50
Destination filename [r1-confg]?
!!
1245 bytes copied in 0.208 secs
R1# copy tftp: running-config
```

Note: copying **into** the running-config **merges** the file with the current configuration; it doesn't replace it.

To use FTP, set the login details first, then use `ftp:` in place of `tftp:`:

```cli
R1(config)# ip ftp username backup
R1(config)# ip ftp password Backup-Pass-1
R1# copy running-config ftp:
```

? [l96-backup] Which command saves the running configuration to a TFTP server?
( ) copy tftp: running-config
(x) copy running-config tftp:
( ) copy startup-config flash:
( ) write tftp

? [l96-merge] What happens when a file is copied from TFTP into the running-config?
(x) It merges with the current configuration
( ) It replaces the whole configuration
( ) It is saved to NVRAM only
( ) The router reloads

## Upgrading IOS

### A safe sequence

- **Step 1**: Check that the router has enough **flash** and **RAM** for the new image (`show flash:`, `show version`).
- **Step 2**: **Back up** the current image and configuration to a server.
- **Step 3**: Copy the new image in: `copy tftp: flash:` (or `ftp:`). Check its integrity with `verify /md5 flash:FILENAME`.
- **Step 4**: Point the router at the new image: `boot system flash:NEW-IMAGE.bin`, then `copy running-config startup-config`.
- **Step 5**: `reload`, and confirm the new version with `show version`.

If no `boot system` command is set, the router boots the first valid image it finds in flash. If no valid image is found, it falls back to **ROMMON**, where an image can be loaded with `tftpdnld`.

? [l96-boot] Which global command tells a router which IOS image to load? = boot system | boot system flash

? [l96-order] What should you do before copying a new IOS image into flash?
( ) Erase the startup-config
(x) Check free space and back up the current image
( ) Run reload
( ) Disable all interfaces

## Lesson Summary

### What to remember

- **TFTP**: UDP 69, no authentication, simple. **FTP**: TCP 21 (control) and 20 (data), username and password in clear text. **SCP/SFTP** for secure transfers.
- IOS image in **flash:**, startup-config in **nvram:**, running-config in RAM.
- `copy SOURCE DESTINATION`; copying into running-config **merges**.
- Upgrade: check space, back up, copy, verify, `boot system`, save, reload, confirm.

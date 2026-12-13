---
key: 15.1
title: NTP, Syslog and SNMP
description: Keep every device on the same clock with NTP, send log messages to a syslog server at the right severity, and prepare devices for SNMP monitoring.
lab: ntp-syslog-snmp
labTasks: all
objectives: 5.4, 5.6
labObjectives:
- Configure a router as an NTP master
- Make routers and switches NTP clients and check their stratum
- Add timestamps to log messages and send them to a syslog server
- Filter syslog by severity level
- Create a read-only SNMP community and set the location
---

## NTP

### Why the clock matters

When something breaks at 02:14, you compare logs from several devices to find the cause. That only works if every device agrees on the time. Certificates, scheduled tasks and authentication also depend on a correct clock. **NTP (Network Time Protocol)**, on **UDP port 123**, keeps devices synchronized to within milliseconds.

### Stratum

NTP servers are arranged in levels called **strata**. An authoritative clock (an atomic clock or GPS receiver) is stratum 0; a server directly attached to it is stratum 1; a device that syncs from a stratum 1 server becomes stratum 2, and so on. **Lower is more trusted**, and 16 means unsynchronized. Each client is one stratum higher than the server it syncs from.

![NTP stratum levels from an atomic clock down to switches and routers](media/ccna-ntp-stratum.svg)

### Configuring NTP

A router with no external time source can act as the master for the network:

```cli
R1(config)# ntp master 3
```

Clients point at a server:

```cli
R2(config)# ntp server 10.0.12.1
R2# show ntp status
Clock is synchronized, stratum 4, reference is 10.0.12.1
```

A device that is a client can also serve time to others, so time flows down a chain: R1 (stratum 3) to R2 (stratum 4) to S1 (stratum 5). `show ntp associations` lists the servers a device is talking to; an asterisk marks the one it is synchronized to.

[task 1]

[task 2]

[task 3]

? [l151-port] Which UDP port does NTP use? = 123

? [l151-stratum] R2 synchronizes from a server at stratum 2. What stratum is R2? = 3 | stratum 3

? [l151-best] Which NTP source is the most trusted?
(x) Stratum 1
( ) Stratum 4
( ) Stratum 10
( ) Stratum 16

## Syslog

### Severity levels

Every IOS log message has a **severity** from 0 to 7. A message like `%LINK-3-UPDOWN` is severity 3. Memorise the list (one mnemonic: "Every Awesome Cisco Engineer Will Need Ice cream Daily"):

- **0 emergencies**: system unusable
- **1 alerts**: immediate action needed
- **2 critical**: critical condition
- **3 errors**: error condition
- **4 warnings**: warning condition
- **5 notifications**: normal but significant
- **6 informational**: informational message
- **7 debugging**: debug output

Setting a level sends that level **and everything more serious** (lower numbers). `logging trap warnings` sends levels 0 to 4.

![The eight syslog severity levels from 0 Emergency to 7 Debugging, with a memory aid](media/ccna-syslog-levels.svg)

### Where logs go

- **Console**: on by default, shown to whoever is on the console port.
- **Buffer**: kept in RAM; read with `show logging`.
- **Terminal lines**: VTY sessions see logs only after `terminal monitor`.
- **Syslog server**: sent over the network on **UDP 514**, where they are kept and searched.

```cli
R2(config)# service timestamps log datetime msec
R2(config)# logging host 192.168.2.50
R2(config)# logging trap warnings
```

Without `service timestamps`, messages carry only an uptime counter, which makes comparing devices hard.

[task 4]

? [l151-sev-info] What is the number of the informational severity level? = 6

? [l151-trap] After logging trap 3, which levels are sent to the syslog server?
( ) Only level 3
(x) Levels 0 to 3
( ) Levels 3 to 7
( ) All levels

? [l151-sev-name] What is the keyword for syslog severity 4? = warnings | warning

? [l151-vty] Which command makes log messages appear in an SSH session? = terminal monitor

## SNMP

### Managers and agents

**SNMP (Simple Network Management Protocol)** lets a monitoring server (the **manager**, or NMS) read and change data on devices (the **agents**). The data is organised in the **MIB (Management Information Base)**, where each value has an **OID** (object identifier).

- **Get**: the manager asks the agent for a value (polling, on **UDP 161**).
- **Set**: the manager changes a value.
- **Trap**: the agent sends an unrequested alert to the manager (on **UDP 162**). An **inform** is a trap that must be acknowledged.

![An SNMP manager polling agents with Get and Set and receiving traps](media/ccna-snmp.svg)

### Versions

- **SNMPv1 and v2c**: authenticate with a plain-text **community string**. v2c adds GetBulk and informs.
- **SNMPv3**: adds real usernames, **authentication** and **encryption**. Use it on production networks.

```cli
R2(config)# snmp-server community CCNA-RO ro
R2(config)# snmp-server location Branch-Rack-2
R2(config)# snmp-server contact noc@example.com
R2(config)# snmp-server host 192.168.2.50 version 2c CCNA-RO
```

A read-only (`ro`) community allows only gets; `rw` also allows sets and should be avoided or restricted with an access list.

[task 5]

? [l151-trap-port] On which UDP port does an SNMP manager receive traps? = 162

? [l151-v3] Which SNMP version adds authentication and encryption? = snmpv3 | v3 | 3

? [l151-trap-def] What is an SNMP trap?
( ) A manager request for one value
(x) An unrequested message from the agent to the manager
( ) A command that changes a value on the agent
( ) A list of OIDs

## Lesson Summary

### What to remember

- **NTP** (UDP 123): `ntp master N`, `ntp server IP`; lower stratum is better, each client is one higher than its server; verify with `show ntp status` and `show ntp associations`.
- **Syslog** (UDP 514): severities 0 emergencies to 7 debugging; `logging host`, `logging trap LEVEL` (that level and lower), `service timestamps log datetime msec`, `show logging`, `terminal monitor`.
- **SNMP**: manager polls agents (UDP 161), agents send traps (UDP 162), data lives in the MIB by OID; v2c uses community strings, v3 adds authentication and encryption.

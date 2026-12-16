---
key: 15.2
title: Interpreting Syslog Messages
description: Take a Cisco syslog message apart - timestamp, facility, severity and mnemonic - recognise the messages you'll meet most often, and use logging levels and SNMP to see problems before users report them.
lab: none
labTasks: all
objectives: 5.4, 5.6
---

## Anatomy of a Message

### Reading it left to right

Every Cisco log message has the same parts:

```cli
*Dec 12 14:02:37.118: %LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/1, changed state to down
```

| Part | Here | Meaning |
|---|---|---|
| Timestamp | `*Dec 12 14:02:37.118` | When it happened. A leading `*` means the clock isn't synchronised (no NTP) |
| Facility | `LINEPROTO` | The part of IOS that raised it: LINK, LINEPROTO, OSPF, SYS, SEC_LOGIN, PM, DUAL… |
| Severity | `5` | How serious it is, 0 (worst) to 7 |
| Mnemonic | `UPDOWN` | A short code for the event, unique within the facility |
| Description | `Line protocol on ... down` | The details in plain text |

Timestamps come from `service timestamps log datetime msec`; without it, messages show uptime instead (`00:41:12:`), which is useless for matching events across devices. With NTP, the `*` disappears and every device's timestamps line up.

? [l152-star] A log message starts with *Dec 12 14:02:37. What does the asterisk mean? = the clock is not synchronized | clock not synchronized | no ntp | not synchronised | the clock isn't synchronised

## Severity Levels

### 0 to 7

| Level | Keyword | Example |
|---|---|---|
| 0 | Emergencies | System unusable |
| 1 | Alerts | Immediate action needed, such as a temperature alarm |
| 2 | Critical | Critical conditions, such as a memory failure |
| 3 | Errors | `%LINK-3-UPDOWN` (interface down) |
| 4 | Warnings | `%CDP-4-NATIVE_VLAN_MISMATCH`, `%PM-4-ERR_DISABLE` |
| 5 | Notifications | `%LINEPROTO-5-UPDOWN`, `%OSPF-5-ADJCHG`, `%SYS-5-CONFIG_I` |
| 6 | Informational | `%SEC-6-IPACCESSLOGP` (ACL log entry) |
| 7 | Debugging | `debug` output |

A memory trick: "**E**very **A**wesome **C**isco **E**ngineer **W**ill **N**eed **I**ce-cream **D**aily". When you set a logging level, the device sends that level **and everything more severe** (lower numbers):

```cli
R1(config)# logging host 10.0.0.50
R1(config)# logging trap warnings
```

`logging trap warnings` (level 4) sends levels 0 to 4 to the syslog server; notifications such as `%OSPF-5-ADJCHG` don't go there. `logging console`, `logging monitor` (SSH sessions, after `terminal monitor`) and `logging buffered` set the level for each destination separately.

? [l152-level] logging trap 4 is configured. Is %OSPF-5-ADJCHG sent to the syslog server?
( ) Yes, every message is sent
(x) No, only levels 0 to 4 are sent
( ) Yes, because OSPF messages are always sent
( ) No, only level 4 exactly is sent

? [l152-config] What does the mnemonic CONFIG_I in %SYS-5-CONFIG_I report? = configuration changed | the configuration was changed | config changed | someone configured the device | configured from console

## Messages You'll Meet

### Recognise them on sight

```cli
%LINK-3-UPDOWN: Interface GigabitEthernet0/1, changed state to down
%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/1, changed state to down
%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/1 from FULL to DOWN, Neighbor Down: Dead timer expired
%PM-4-ERR_DISABLE: psecure-violation error detected on Fa0/5, putting Fa0/5 in err-disable state
%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address 0050.7966.6801 on port FastEthernet0/5.
%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet0/1 (99), with SW2 GigabitEthernet0/1 (1).
%SYS-5-CONFIG_I: Configured from console by netadmin on vty0 (10.0.0.25)
%SEC_LOGIN-4-LOGIN_FAILED: Login failed [user: admin] [Source: 198.51.100.7] [localport: 22] [Reason: Login Authentication Failed]
%IP-4-DUPADDR: Duplicate address 192.168.1.1 on GigabitEthernet0/0, sourced by 0050.7966.6810
```

Read them as a story. A **LINK** down followed by **LINEPROTO** down and an **OSPF** neighbour going from FULL to DOWN with "Dead timer expired" means the link to 2.2.2.2 failed, and OSPF noticed 40 seconds later. Many **SEC_LOGIN-4-LOGIN_FAILED** messages from one outside address are a password-guessing attack. **SYS-5-CONFIG_I** means someone **changed the configuration** (the message says who and from where: "Configured from console by netadmin on vty0"), which is the first thing to look for when something stopped working after a change.

? [l152-story] Which message tells you who changed a router's configuration, and from where?
( ) %LINEPROTO-5-UPDOWN
( ) %OSPF-5-ADJCHG
(x) %SYS-5-CONFIG_I
( ) %LINK-3-UPDOWN

## Syslog and SNMP Together

### Push and poll

Syslog is **event-driven**: the device sends a message when something happens. **SNMP** gives the monitoring system two more views:

- **Polling** (GET): the **SNMP manager** (the network monitoring system) asks each device's **agent** for values in its **MIB**, such as interface counters, CPU load and uptime, every few minutes, and graphs them. Rising errors or a CPU at 95% show up before users complain.
- **Traps and informs**: the agent **pushes** an alert to the manager when an event happens (an interface goes down, a threshold is crossed). **Informs** are acknowledged; traps aren't.
- **SET** lets a manager change a value; it's rarely allowed in practice.

**SNMPv3** adds authentication and encryption (`priv`); SNMPv1 and v2c use only a **community string** sent in clear text, so v2c communities should at least be **read-only** and limited with an ACL.

? [l152-snmp-push] Which SNMP message does an agent send on its own when an event happens? = trap | a trap | traps | inform | trap or inform

## Lesson Summary

### What to remember

- Format: **timestamp**, %**FACILITY**-**SEVERITY**-**MNEMONIC**: description. A leading `*` on the timestamp means no NTP sync.
- Severities **0 Emergencies** to **7 Debugging**; a logging level sends that level **and lower numbers**.
- `logging host`, `logging trap <level>`, `logging buffered`, `service timestamps log datetime msec`.
- Know LINK-3-UPDOWN, LINEPROTO-5-UPDOWN, OSPF-5-ADJCHG, PM-4-ERR_DISABLE, SYS-5-CONFIG_I, SEC_LOGIN-4-LOGIN_FAILED, CDP-4-NATIVE_VLAN_MISMATCH.
- **SNMP**: the manager **polls** agents' MIBs; agents send **traps/informs**; **SNMPv3** is authenticated and encrypted.

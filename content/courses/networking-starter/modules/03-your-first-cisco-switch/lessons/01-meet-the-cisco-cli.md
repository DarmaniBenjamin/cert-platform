---
key: 3.1
title: Meet the Cisco Command Line
description: How you connect to a Cisco switch or router, the command modes and their prompts, and the built-in help and shortcuts that make the CLI fast.
objectives: 3.1
---

## Talking to a Cisco Device

### The CLI

Cisco switches and routers run an operating system called **Cisco IOS**. You configure them by typing commands into the **CLI** (command-line interface). There's no mouse and no menus: it looks old-fashioned, but it is fast, exact and the same on almost every Cisco device in the world. It is also what the CCNA exam tests.

### Connecting

A brand-new device has no IP address, so the first time you connect with a **console cable** plugged into its **console port**, using a terminal program on your laptop. Once the device has an address and is secured, you manage it over the network with **SSH** instead.

In the labs, the terminal is already connected: just pick the device.

### The setup dialog

A switch fresh from the factory asks if you want a guided setup:

```cli
Would you like to enter the initial configuration dialog? [yes/no]:
```

Professionals answer **no** and configure the device themselves, which is what you'll do.

## The Command Modes

### Each prompt tells you where you are

IOS has modes, and each one allows different commands. The **prompt** always shows which mode you're in:

```cli
Switch>                      user EXEC mode: look, don't touch
Switch#                      privileged EXEC mode: every show command, saving, restarting
Switch(config)#              global configuration mode: changes for the whole device
Switch(config-if)#           interface configuration mode: changes for one port
Switch(config-line)#         line configuration mode: the console and remote logins
```

You move between them like this:

```cli
Switch> enable
Switch# configure terminal
Switch(config)# interface FastEthernet0/1
Switch(config-if)# exit
Switch(config)# end
Switch#
```

- `enable` goes up from user to privileged mode (`disable` goes back).
- `configure terminal` enters global configuration.
- `exit` goes back one level; `end` (or **Ctrl+Z**) jumps straight back to privileged mode.

? [s31-priv] Which prompt shows privileged EXEC mode? = Switch# | #

? [s31-conf] Which command moves from privileged EXEC mode into global configuration mode? = configure terminal | conf t | config t | configure t

? [s31-end] You are in interface configuration mode. Which command takes you straight back to privileged EXEC mode?
( ) exit
(x) end
( ) disable
( ) logout

## Help and Shortcuts

### The question mark

You never need to memorise every command. Type `?` to list what's possible at that point, or after a partial word to see what it could become:

```cli
Switch# show ?
Switch# sh?
```

### Abbreviations and Tab

IOS accepts any abbreviation that is unique: `conf t` for `configure terminal`, `sh ip int br` for `show ip interface brief`. Press **Tab** to have IOS finish a word for you, which is also a quick way to check you've typed it right.

### When IOS doesn't understand

```cli
Switch# hostnmae Front
           ^
% Invalid input detected at '^' marker.
```

The `^` points at the exact spot where IOS got confused. Other messages you'll see: `% Incomplete command.` (something is missing) and `% Ambiguous command:` (your abbreviation matches more than one command).

? [s31-help] Which key lists the commands available at the current point? = ? | question mark | the question mark

? [s31-short] Which shortened command is a valid way to type show ip interface brief? = sh ip int br | sh ip int brief | show ip int br | sh ip interface brief

## Lesson Summary

### What to remember

- Cisco devices run **IOS** and are configured from the **CLI**; the first connection uses the **console port**.
- Answer **no** to the initial setup dialog.
- Modes and prompts: user `>`, privileged `#`, global config `(config)#`, interface `(config-if)#`, line `(config-line)#`.
- `enable`, `configure terminal`, `exit`, `end` (Ctrl+Z) move between modes.
- `?` lists options, **Tab** completes, unique abbreviations work, and `^` marks where a command went wrong.

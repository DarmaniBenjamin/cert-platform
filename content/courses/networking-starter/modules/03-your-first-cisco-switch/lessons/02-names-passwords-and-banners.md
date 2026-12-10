---
key: 3.2
title: Names, Passwords and Banners
description: The first things every network engineer configures on a new device: a clear name, passwords that keep strangers out, and a warning banner.
objectives: 3.2
---

## Give It a Name

### hostname

Every device starts as `Switch` or `Router`. In a network of fifty devices, that's useless, so the first command is always a meaningful name. It changes the prompt immediately:

```cli
Switch(config)# hostname FRONT-SW
FRONT-SW(config)#
```

Most companies have a naming rule, such as site, role and number: `GND-ACC-SW01`.

? [s32-hostname] Which command sets a device's name to FRONT-SW? = hostname FRONT-SW | hostname front-sw

## Lock the Doors

### Privileged mode: enable secret

Anyone who reaches privileged mode can change or erase everything. Protect it with an **enable secret**:

```cli
FRONT-SW(config)# enable secret Class123
```

The secret is stored as a strong hash, so it can't be read back from the configuration. There is also an older `enable password` command; it is stored in plain text and you should avoid it. If both exist, the secret wins.

### The console: password and login

Anyone with a console cable can plug in. Set a password on the **console line** and turn on checking with `login`:

```cli
FRONT-SW(config)# line console 0
FRONT-SW(config-line)# password Cisco123
FRONT-SW(config-line)# login
FRONT-SW(config-line)# exit
```

Without `login`, the password is set but never asked for, a classic mistake.

### Hide the plain-text passwords

The console password is stored as plain text, so anyone who sees your configuration can read it. One command scrambles every plain-text password:

```cli
FRONT-SW(config)# service password-encryption
```

This is weak encryption (it only stops someone reading over your shoulder), which is exactly why the enable **secret** uses a proper hash instead.

> Note: The passwords here are examples for the lab. Real devices need long, unique passwords, and in a company you'd normally sign in with your own username, checked by a central server. You'll set that up in the CCNA course.

? [s32-secret] Which command protects privileged EXEC mode with a hashed password?
( ) enable password Class123
(x) enable secret Class123
( ) password Class123
( ) service password-encryption

? [s32-login] You set a console password but the switch never asks for it. Which command is missing? = login

? [s32-encrypt] What does service password-encryption do?
( ) Hashes the enable secret
(x) Scrambles the plain-text passwords in the configuration
( ) Turns on SSH
( ) Encrypts all traffic through the switch

## Warn Visitors

### banner motd

A **banner** is shown to everyone who connects, before they log in. Companies use it to warn that access is for authorised people only, which matters if someone ever has to be prosecuted for breaking in.

```cli
FRONT-SW(config)# banner motd #Authorized access only. Activity is monitored.#
```

The `#` marks the start and end of the message; you can use any character that doesn't appear in the text itself.

## Lesson Summary

### What to remember

- `hostname` gives the device a meaningful name and changes the prompt.
- `enable secret` protects privileged mode with a hash; avoid the plain-text `enable password`.
- On `line console 0`, set a `password` **and** `login`, or the password is never checked.
- `service password-encryption` scrambles plain-text passwords in the configuration.
- `banner motd` shows a warning to everyone who connects.

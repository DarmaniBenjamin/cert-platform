---
key: 10.2
title: Passwords, MFA and Device Access
description: What makes a password policy strong, the alternatives to passwords (MFA, certificates and biometrics), and how to lock down access to a Cisco device with local passwords and accounts.
lab: none
labTasks: all
objectives: 5.3, 5.4
---

## Password Policy

### What a good policy covers

Passwords are still the most common way to prove who you are, and the most common way in for attackers. A **password policy** sets the rules for everyone. The CCNA groups the rules into three areas:

- **Management**: how passwords are stored, changed and recovered. Don't share accounts, change default passwords before a device goes live, lock an account after several failed attempts, and never keep passwords in a plain text file.
- **Complexity**: length matters more than anything. A long **passphrase** ("pan-calypso-gouyave-sunrise") is far harder to guess than "P@ssw0rd!". Policies usually set a minimum length and ban common or previously leaked passwords.
- **Expiry and reuse**: how often passwords change and whether old ones can be used again. Current guidance is to change a password when there's a reason (a leak or a staff member leaving) rather than every few weeks, which only pushes people to write them down.

? [l102-length] Which makes a password harder to guess: more length or a single symbol swap?
( ) A single symbol swap
(x) More length
( ) They are exactly the same
( ) Neither changes anything

? [l102-default] When should a new switch's default password be changed?
( ) After it has been running for a week
(x) Before it goes into production
( ) Only if a user complains
( ) Never, defaults are random

## Alternatives to Passwords

### Multifactor authentication

**Multifactor authentication (MFA)** asks for two or more different **kinds** of proof:

- **Something you know**: a password or PIN.
- **Something you have**: a phone with an authenticator app, a hardware key, a smart card.
- **Something you are**: a fingerprint, face or other biometric.

Two passwords are still one factor. A password plus a code from your phone is two. Even if the password is phished, the attacker doesn't have the phone.

![The three authentication factors: something you know, have and are](media/ccna-mfa.svg)

? [l102-mfa] Which combination is true multifactor authentication?
( ) A password and a security question
( ) Two different passwords
(x) A password and a code from an authenticator app
( ) A username and a password

### Certificates and biometrics

- **Digital certificates** prove identity with a key pair. The certificate (signed by a trusted **certificate authority**) holds the public key; only the owner has the private key. Devices and users can sign in with a certificate instead of a password, which is common for VPNs and for 802.1X on Wi-Fi and wired ports.
- **Biometrics** use a body characteristic: fingerprint, face, iris, voice. They're convenient, but you can't change your fingerprint if it leaks, so biometrics are best used as one factor among several.

? [l102-cert] Who signs a digital certificate so that others will trust it? = certificate authority | a certificate authority | ca

## Securing Access to a Cisco Device

### The enable secret and line passwords

You met these commands earlier in the course. Here is the full set that protects a router or switch:

```cli
R1(config)# enable secret Gr3nada-Core-2026
R1(config)# line console 0
R1(config-line)# password C0nsole-Only
R1(config-line)# login
R1(config-line)# exec-timeout 5 0
R1(config-line)# exit
R1(config)# service password-encryption
R1(config)# banner motd #Authorised access only#
```

- `enable secret` protects privileged EXEC mode and is stored as a strong **hash**. Always use it instead of the old `enable password`.
- `password` and `login` on a line ask for a password when someone connects on that line.
- `exec-timeout 5 0` logs out an idle session after 5 minutes.
- `service password-encryption` hides the line passwords in the configuration with a weak type 7 encryption. It only stops someone reading over your shoulder; it is easy to reverse.

> Note: If both `enable password` and `enable secret` are set, the router uses the secret.

? [l102-secret] Which command sets a hashed password for privileged EXEC mode? = enable secret

? [l102-svcpw] What does service password-encryption protect against?
( ) Brute-force attacks over SSH
(x) Someone reading plain text passwords in the configuration
( ) Packets being captured on the network
( ) Changes to the enable secret

### Local user accounts

A shared line password doesn't say **who** logged in. Local usernames do, and they're required for SSH:

```cli
R1(config)# username kezia privilege 15 algorithm-type scrypt secret Str0ng-Passphrase
R1(config)# line vty 0 4
R1(config-line)# login local
R1(config-line)# transport input ssh
```

- `privilege 15` gives kezia full access: she logs in straight to privileged EXEC (`R1#`). Without it, a local account gets level 1 (`R1>`) and still has to use `enable`. Lesson 6.4 covers privilege levels.
- `login local` makes the line ask for a username and password from the local database.
- `algorithm-type scrypt` stores the password with the strongest hash IOS offers (type 9). `algorithm-type sha256` gives type 8, and a plain `secret` gives MD5 (type 5). `enable algorithm-type scrypt secret ...` does the same for the enable secret.
- `transport input ssh` refuses Telnet, which sends passwords in clear text.

To slow down password guessing, IOS can block logins after repeated failures:

```cli
R1(config)# login block-for 120 attempts 3 within 60
```

That blocks all logins for 120 seconds if there are 3 failures within 60 seconds.

? [l102-loginlocal] Which line command checks usernames and passwords against the router's own accounts? = login local

## Lesson Summary

### What to remember

- A password policy covers **management**, **complexity** (length first) and **expiry/reuse**.
- **MFA** = two or more different factors: know, have, are.
- **Certificates** (signed by a CA) and **biometrics** are password alternatives.
- On IOS: `enable secret`, line `password` + `login`, `exec-timeout`, `service password-encryption` (weak), `username … secret`, `login local`, `transport input ssh`, `login block-for`.

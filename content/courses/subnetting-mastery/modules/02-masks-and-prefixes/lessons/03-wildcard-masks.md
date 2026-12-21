---
key: 2.3
title: Wildcard Masks
description: The upside-down mask used by ACLs and OSPF, and the one-line trick to work it out.
objectives: 2.3
---

## The Mask Turned Inside Out

### Where you meet them

Access control lists and the OSPF `network` command don't use subnet masks. They use **wildcard masks**:

```cli
R1(config)# access-list 10 permit 192.168.10.64 0.0.0.63
R1(config-router)# network 10.1.0.0 0.0.255.255 area 0
```

A wildcard mask is the opposite of a subnet mask: a **0** means "this bit must match", and a **1** means "I don't care about this bit". For a whole subnet, that makes the wildcard the subnet mask with every bit flipped.

## The Shortcut

### Subtract from 255

You never need binary for this. Take each octet of the subnet mask away from 255:

```cli
  255.255.255.255
− 255.255.255.192   (/26)
= 0  .0  .0  .63    ← wildcard
```

More examples:

- /24 = 255.255.255.0 → wildcard **0.0.0.255**
- /20 = 255.255.240.0 → wildcard **0.0.15.255**
- /30 = 255.255.255.252 → wildcard **0.0.0.3**

> Note: The wildcard's interesting octet is always the **block size minus one** (63 for a /26, 15 for a /20). You will learn about block sizes in the next module, and this is a quick way to check yourself.

? [sm23-w26] What is the wildcard mask for /26? = 0.0.0.63

? [sm23-w20] What is the wildcard mask for 255.255.240.0? = 0.0.15.255

? [sm23-w30] What wildcard mask matches exactly one /30 subnet? = 0.0.0.3

? [sm23-bit] In a wildcard mask, what does a 0 bit mean?
(x) The bit must match
( ) The bit is ignored
( ) The bit is a host bit
( ) The bit is always 1

? [sm23-host] Which wildcard mask matches one single host address? = 0.0.0.0

[drill mask 5]

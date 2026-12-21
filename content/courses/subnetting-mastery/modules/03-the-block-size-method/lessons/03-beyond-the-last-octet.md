---
key: 3.3
title: Subnetting in the Second and Third Octets
description: The same method when the interesting octet is the third or second, and the one extra rule about the octets to its right.
objectives: 3.3
---

## Same Method, Different Octet

### When the mask stops earlier

Prefixes from /17 to /24 make the **third** octet the interesting one, and /9 to /16 make it the **second**. The method doesn't change, with one extra rule:

- Octets **after** the interesting octet are **0** in the network address and **255** in the broadcast address.

### Worked example: 172.16.45.10/20

```cli
1. /20 = 255.255.240.0
2. Interesting octet: the 3rd (240)
3. Block size: 256 − 240 = 16
4. Multiples of 16 in the 3rd octet: 0, 16, 32, 48 …
   45 sits between 32 and 48 → network is 172.16.32.0
Broadcast: next network is 172.16.48.0, minus one → 172.16.47.255
First host: 172.16.32.1     Last host: 172.16.47.254
Usable hosts: 32 − 20 = 12 host bits → 2^12 − 2 = 4094
```

Notice the "− 1" for the broadcast takes 48.0 back to **47.255**, not 48.254 or 47.0. Think of it like an odometer rolling back.

? [sm33-net] What is the network address of 172.16.45.10/20? = 172.16.32.0

? [sm33-bc] What is the broadcast address of 10.10.100.5/22? = 10.10.103.255

? [sm33-first] What is the first usable host of 10.10.100.5/22? = 10.10.100.1

? [sm33-hosts] How many usable hosts does a /20 have? = 4094 | 4,094

### Worked example: 10.77.3.9/12

```cli
1. /12 = 255.240.0.0
2. Interesting octet: the 2nd (240)
3. Block size: 16
4. 77 sits between 64 and 80 → network is 10.64.0.0
Broadcast: 10.80.0.0 − 1 = 10.79.255.255
```

? [sm33-net12] What is the network address of 10.77.3.9/12? = 10.64.0.0

? [sm33-trap] Which of these is a valid host address in 172.16.32.0/20?
( ) 172.16.32.0
(x) 172.16.40.0
( ) 172.16.47.255
( ) 172.16.48.1

> Note: In a subnet bigger than a /24, an address ending in .0 or .255 can be a perfectly normal host. 172.16.40.0/20 is in the middle of the range 172.16.32.0 to 172.16.47.255. This is one of the exam's favourite traps.

## Practise Every Octet

### Mix it up

Go back to the guided tool and choose **Octet 3** and then **Any octet**, then try the drill below.

[interactive guided]

[drill subnet-facts 6]

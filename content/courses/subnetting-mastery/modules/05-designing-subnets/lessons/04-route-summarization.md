---
key: 5.4
title: Route Summarization
description: Covering several consecutive networks with one shorter prefix, so routers need fewer routes.
objectives: 5.4
---

## One Route for Many Networks

### The reverse of subnetting

Subnetting splits one network into many. **Summarization** (also called aggregation or supernetting) does the opposite: it combines several consecutive networks into one route with a **shorter** prefix. A router at headquarters doesn't need four routes for a branch's four /24s if one route covers all of them.

```cli
10.1.4.0/24
10.1.5.0/24     →   summary 10.1.4.0/22
10.1.6.0/24
10.1.7.0/24
```

## The Method

### Count, shorten, check

1. **Count** the networks. It must be a power of 2 (2, 4, 8 …) for an exact summary.
2. **Shorten** the prefix by that power: 2 networks = 1 bit, 4 = 2 bits, 8 = 3 bits. Four /24s → /22.
3. **Check** the first network is a multiple of the new block size. For a /22 the block is 4 in the third octet, and 4 is a multiple of 4, so 10.1.4.0/22 is valid and runs exactly to 10.1.7.255.

If the first network is **not** a multiple of the new block size, the networks can't be summarized exactly into one route. For example, 10.1.5.0 to 10.1.8.0 crosses a /22 boundary.

? [sm54-four] What summary route covers 172.16.8.0/24, 172.16.9.0/24, 172.16.10.0/24 and 172.16.11.0/24? = 172.16.8.0/22

? [sm54-two] What summary covers 192.168.10.0/24 and 192.168.11.0/24? = 192.168.10.0/23

? [sm54-eight] Eight consecutive /24s are summarized. What is the summary's prefix length? = /21 | 21

? [sm54-bad] Can 10.1.5.0/24, 10.1.6.0/24, 10.1.7.0/24 and 10.1.8.0/24 be summarized exactly into one /22?
( ) Yes, as 10.1.5.0/22
(x) No, 5 isn't a multiple of 4, so they cross a /22 boundary
( ) Yes, as 10.1.4.0/22
( ) No, summaries can only cover two networks

## Practise

[drill summary 5]

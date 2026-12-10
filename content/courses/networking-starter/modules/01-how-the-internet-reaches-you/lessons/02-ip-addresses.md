---
key: 1.2
title: IP Addresses: Every Device Needs One
description: What an IPv4 address is, how to read one, and the difference between the network part and the host part.
objectives: 1.2
---

## An Address for Every Device

### Why addresses?

To deliver a letter, the post office needs an address. Networks work the same way: every device that sends or receives data needs an **IP address** so other devices know where to send things.

The most common kind is an **IPv4 address**. It looks like this:

```cli
192.168.1.10
```

It is four numbers separated by dots. Each number can be anything from **0 to 255**, because each one is stored in 8 bits (one byte). Four of them make 32 bits in total.

? [s12-range] What is the highest number allowed in one part of an IPv4 address? = 255

? [s12-valid] Which of these is a valid IPv4 address?
( ) 192.168.1
(x) 10.0.0.25
( ) 172.16.300.4
( ) 192.168.1.10.5

> Note: There is also a newer, much longer kind of address called **IPv6** (for example `2001:db8::1`). It exists because the world ran out of IPv4 addresses. You will meet it in the CCNA course. Here we stick with IPv4, which every network still uses.

## Network Part and Host Part

### Like a street and a house number

An IP address has two parts:

- The **network part** says which network the device is on, like a street name.
- The **host part** says which device it is on that network, like a house number.

Devices on the same network share the same network part. In this course's office, every front-desk PC starts with `192.168.1`, and the last number picks out the device:

- `192.168.1.10` is PC-A
- `192.168.1.11` is PC-C
- `192.168.1.1` is the router

### The subnet mask

How does a device know where the network part ends? That is the job of the **subnet mask**. The most common one is:

```cli
255.255.255.0
```

Each `255` marks a number that belongs to the network part, and the `0` marks the host part. So with this mask, `192.168.1` is the network and the last number is the host. You will often see this written in short form as **/24**, meaning the first 24 bits are the network part.

? [s12-same-net] With the mask 255.255.255.0, are 192.168.1.10 and 192.168.1.200 on the same network? = yes | y

? [s12-diff-net] With the mask 255.255.255.0, are 192.168.1.10 and 192.168.2.10 on the same network? = no | n

> Note: Masks can be other values too, which lets you size networks to fit. Working those out, called **subnetting**, is one of the most important CCNA skills, and the full course drills it step by step.

## Private and Public Addresses

### Why your home address starts with 192.168

Some address ranges are **private**: anyone may use them inside their own network, and they are never used on the internet itself. The common private ranges start with:

- `10.`
- `172.16.` to `172.31.`
- `192.168.`

That is why almost every home and office uses addresses like `192.168.1.x` inside. To reach the internet, the router swaps these private addresses for a **public** address from the internet provider. That trick is called **NAT**, and you will configure it in the CCNA course.

? [s12-private] Which of these is a private address?
( ) 8.8.8.8
(x) 192.168.5.20
( ) 142.250.80.46
( ) 1.1.1.1

## Lesson Summary

### What to remember

- Every device on a network needs an **IP address**. IPv4 addresses are four numbers from 0 to 255, separated by dots.
- An address has a **network part** (which network) and a **host part** (which device).
- The **subnet mask** shows where the network part ends; `255.255.255.0` (/24) means the first three numbers are the network.
- Devices on the same network share the same network part.
- **Private** ranges (`10.`, `172.16`–`172.31`, `192.168.`) are used inside networks; the router uses **NAT** to reach the internet.

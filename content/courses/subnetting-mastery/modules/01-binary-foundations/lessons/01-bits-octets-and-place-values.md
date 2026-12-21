---
key: 1.1
title: Bits, Octets and Place Values
description: Why subnetting is easy once you can see the bits, and how the eight bits of an octet add up to a number.
objectives: 1.1
---

## Why Binary?

### The secret of subnetting

Most people find subnetting hard because they try to memorise rules without seeing what is underneath. Underneath, it is simple: an IPv4 address is just **32 ones and zeros**, and a subnet mask draws a line through them. Everything you will learn in this course comes from that one idea.

So we start with the ones and zeros. By the end of this module you will read an octet as easily as a price tag.

### An address is 32 bits

An IPv4 address such as `192.168.10.77` is written as four numbers separated by dots. Each number is one **octet**: 8 bits, or one byte. Four octets make **32 bits**.

```cli
192      .168      .10       .77
11000000 .10101000 .00001010 .01001101
```

A **bit** can only be 0 or 1. Eight bits can make 256 different patterns, from `00000000` (0) to `11111111` (255). That is why every octet is between **0 and 255**, and why `192.168.300.1` is not a real address.

? [sm11-bits] How many bits are in an IPv4 address? = 32 | 32 bits

? [sm11-octet] How many bits are in one octet? = 8 | 8 bits | eight

## Place Values

### Each bit has a value

Each of the eight bits in an octet has a **place value**. From left to right they are:

```cli
128   64   32   16    8    4    2    1
```

Each value is double the one to its right. To read an octet, **add up the place values where the bit is 1**. For example, `11000000` has the 128 and 64 bits on, so it is 128 + 64 = **192**. And `01001101` is 64 + 8 + 4 + 1 = **77**.

All eight bits on is 128 + 64 + 32 + 16 + 8 + 4 + 2 + 1 = **255**, the largest value an octet can hold.

[interactive binary]

> Note: Learn the row 128 64 32 16 8 4 2 1 until you can write it without thinking. You will use it in every single subnetting question, and on the exam you can write it on the whiteboard before you start.

? [sm11-value] What decimal number is the binary octet 11100000? = 224

? [sm11-low] What is the place value of the rightmost bit in an octet? = 1 | one

? [sm11-max] What is the largest number one octet can hold?
( ) 128
( ) 256
(x) 255
( ) 999

## Try It Yourself

### Build some numbers

Use the switches above in **Hit the target** mode and make five numbers. Notice two things while you do it:

- Any number of 128 or more must have the **128 bit on**. Any number below 128 must have it off.
- Odd numbers always have the **1 bit on**, even numbers always have it off.

Those two facts let you check your answer in a second.

? [sm11-odd] Is the rightmost bit of 77 a 1 or a 0? = 1 | one

? [sm11-binary] Which binary octet equals 10?
( ) 00000101
(x) 00001010
( ) 00010100
( ) 10100000

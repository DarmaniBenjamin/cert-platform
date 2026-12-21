---
key: 4.1
title: The Table You Write From Memory
description: One small table holds every mask value, block size and prefix. Learn to write it in under a minute.
objectives: 4.1
---

## One Table, Every Answer

### Why a table?

On the exam (and in interviews) you don't have a calculator. What you do have is a whiteboard or scratch sheet. Strong candidates spend the first minute writing one small table, and then never think about binary again.

Every row of the table is one number of bits switched on in the interesting octet:

[interactive cheat-sheet]

### How to build it in under a minute

You only need to remember the row **128 64 32 16 8 4 2 1**. Everything else is built from it:

- **Block size** column: that same row, 128 down to 1.
- **Mask octet** column: the running totals: 128, 192, 224, 240, 248, 252, 254, 255.
- **Prefix** columns: count up by one: /25 to /32 for the fourth octet, /17 to /24 for the third, /9 to /16 for the second.
- **Hosts** in the fourth octet: block size − 2.

So a /27 sits on row 3: mask 224, block 32, 30 hosts. A /19 sits on the same row in the third octet: mask 255.255.224.0, block 32 in the third octet.

? [sm41-row] /27 and /19 share a row. What block size do they both have? = 32

? [sm41-21] What is the block size of a /21 (in the third octet)? = 8

? [sm41-mask] What mask octet goes with a block size of 16? = 240

> Note: Try the **Write it from memory** mode above until you score 48/48. Then write it on paper once a day for a week. It sticks for good.

## Reading the Table Backwards

### From hosts to prefix

The table also answers "how big?" questions. If a LAN needs **20 hosts**, look down the hosts column for the first value of at least 20: 30, on the /27 row. If it needs **200 hosts**, nothing in the fourth octet is big enough (126 is the largest below /24), so you need 254 hosts: a /24.

? [sm41-hosts20] Which prefix is the smallest subnet for 20 hosts? = /27 | 27

? [sm41-hosts6] Which prefix is the smallest subnet for 6 hosts? = /29 | 29

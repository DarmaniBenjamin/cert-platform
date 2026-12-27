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

## Exam Day: Build It on the Whiteboard

### When and where

Online (OnVUE) you get a digital whiteboard inside the exam; at a test centre you get an erasable note board and marker. Either way, write the table **as soon as the first question appears**, before you read it. It costs about a minute and pays for itself on the first subnetting question.

Written across the board in rows, it looks like this. Every column is one row of the table above, turned on its side:

```text
Block size   128   64   32   16    8    4    2    1
Mask octet   128  192  224  240  248  252  254  255
Octet 4      /25  /26  /27  /28  /29  /30  /31  /32
Octet 3      /17  /18  /19  /20  /21  /22  /23  /24
Octet 2      /9   /10  /11  /12  /13  /14  /15  /16
Octet 1      /1   /2   /3   /4   /5   /6   /7   /8
```

### The routine, in order

1. **Block sizes, right to left.** Write **1** at the far right and keep doubling as you move left: 1, 2, 4, 8, 16, 32, 64, 128.
2. **Mask octets.** Under each block size write **256 minus it**: 256 − 128 = 128, 256 − 64 = 192 … 256 − 1 = 255.
3. **Fourth-octet prefixes, right to left.** Start at **/32** under the 1 and count down: /31, /30 … /25.
4. **One row per octet.** Under that, the same pattern eight lower: /24 to /17 (third octet), /16 to /9 (second), /8 to /1 (first).

Practise until the whole thing takes under a minute: use **Write it from memory** in the table above with the timer on.

### Using it on any question

1. **Find the prefix** in the table. Its column gives the **mask value** and the **block size**; its row tells you **which octet** that block size counts in. (A dotted mask works the same way: find the octet that isn't 255 or 0.)
2. **Count in that octet**: start at 0 and go up by the block size until you pass the address's value in that octet.
3. **Read the answers off the two numbers either side of it.** The one at or below is the **network**, the one above is the **next network**. The address before the next network is the **broadcast**; network + 1 is the **first host** and broadcast − 1 the **last host**. Block size = **total addresses** (subtract 2 for usable hosts, except /31 and /32).

**Worked example: 172.16.41.9/21.** /21 is in the octet-3 row, column block size 8, mask 248, so the mask is 255.255.248.0. Count in the third octet: 0, 8 … 32, **40**, 48. 41 falls between 40 and 48. Network **172.16.40.0**, next network 172.16.48.0, broadcast **172.16.47.255**, hosts **172.16.40.1** to **172.16.47.254**.

? [sm41-board-mask] On the whiteboard table, which mask octet sits under block size 8? = 248

? [sm41-board-row] Which octet does a /13 count its block size in?
( ) The first octet
(x) The second octet
( ) The third octet
( ) The fourth octet

? [sm41-board-net] What is the network address of 172.16.41.9/21? = 172.16.40.0


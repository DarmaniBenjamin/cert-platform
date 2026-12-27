---
key: 4.1
title: The Table You Write From Memory
description: One small table holds every mask value, block size and prefix. Learn to build it from a blank page in 30 seconds.
objectives: 4.1
---

## One Table, Every Answer

### Why a table?

On the exam (and in interviews) you don't have a calculator. What you do have is a whiteboard or scratch sheet. Strong candidates spend the first minute writing one small table, and then never think about binary again.

It's laid out exactly the way you'll write it on the exam. Read it **down a column**: each column is one prefix size in every octet, with its group size and subnet mask value above it.

[interactive cheat-sheet]

### How it's built

You only need to remember **128 64 32 16 8 4 2 1**. Everything else comes from it:

- **Group size** row: 128 on the left, halving to 1. (Group size is the same as block size: how far each subnet jumps.)
- **CIDR** rows: under 128 write /25 and count up to /32 (octet 4). Each row below is minus 8: /17 to /24 (octet 3), /9 to /16 (octet 2), /1 to /8 (octet 1).
- **Subnet mask** row: the group sizes added up as you go: 128, 192, 224, 240, 248, 252, 254, 255.
- **Hosts** (not on the exam board): group size − 2.

So a /27 sits in the third column: group size 32, mask 224, 30 hosts. A /19 is in the same column one row down (octet 3): mask 255.255.224.0, group size 32 in the third octet.

? [sm41-row] /27 and /19 share a column. What group size do they both have? = 32

? [sm41-21] What is the group size of a /21 (in the third octet)? = 8

? [sm41-mask] What subnet mask value goes with a group size of 16? = 240

> Note: Try the **Write it from memory** mode above until you score 48/48. Then write it on paper once a day for a week. It sticks for good.

## Reading the Table Backwards

### From hosts to prefix

The table also answers "how big?" questions. If a LAN needs **20 hosts**, look along the hosts row for the first value of at least 20, coming from the right: 30, in the /27 column. If it needs **200 hosts**, nothing in the fourth octet is big enough (126 is the largest below /24), so you need 254 hosts: a /24.

? [sm41-hosts20] Which prefix is the smallest subnet for 20 hosts? = /27 | 27

? [sm41-hosts6] Which prefix is the smallest subnet for 6 hosts? = /29 | 29

## Exam Day: Build It on the Whiteboard

### When and where

Online (OnVUE) you get a digital whiteboard inside the exam; at a test centre you get an erasable note board and marker. Either way, write the table **as soon as the first question appears**, before you read it. Once you've practised, it takes about 30 seconds and pays for itself on the first subnetting question.

Written across the board in rows, it looks like this. Group size is the same thing as block size: how far each subnet jumps.

```text
Group size    128   64   32   16    8    4    2    1
Subnet mask   128  192  224  240  248  252  254  255
CIDR          /25  /26  /27  /28  /29  /30  /31  /32    (octet 4)
              /17  /18  /19  /20  /21  /22  /23  /24    (octet 3)
               /9  /10  /11  /12  /13  /14  /15  /16    (octet 2)
               /1   /2   /3   /4   /5   /6   /7   /8    (octet 1)
```

### The routine, in order

You build it left to right, top row first, and leave the subnet mask row for last.

1. **Group sizes.** Start at **128** and halve as you go right: 128, 64, 32, 16, 8, 4, 2, 1.

![Step 1: start at 128 and halve each time](media/sm-board-step1.svg)

2. **CIDR row.** Leave one line empty under the group sizes. On the line under that, write **/25** under the 128 and count up one per column to **/32**.

![Step 2: /25 under 128, then count up to /32, leaving the mask row empty](media/sm-board-step2.svg)

3. **Three more CIDR rows.** Each row is the row above **minus 8**: /17 to /24 (octet 3), /9 to /16 (octet 2), /1 to /8 (octet 1).

![Step 3: each CIDR row is the row above minus 8](media/sm-board-step3.svg)

4. **Subnet mask, last.** Fill the empty line with a running total of the group sizes: 128, then +64 = 192, +32 = 224 … all the way to 255.

![Step 4: the subnet mask row is a running total of the group sizes](media/sm-board-step4.svg)

The next section turns these four steps into a drill: learn each row, build the board from blank, then race a 30-second clock.

### Practise it in a text file

Typing the board into a text file is a quick way to drill it, and it forces you to keep the columns straight. Three rules get the spacing right every time:

1. **Use a monospace font.** In Notepad: **Format → Font → Consolas**. In a monospace font every character is the same width, so spaces line things up exactly. (Most code editors already use one.)
2. **Spaces, never Tab.** A Tab jumps a different distance depending on where you are, so columns drift. Press the space bar.
3. **Every box is 5 characters wide, number on the right.** Count the spaces before each number:
   - 3 characters (128, 255, /25): **2 spaces** first
   - 2 characters (64, /9): **3 spaces** first
   - 1 character (8, 4, 2, 1): **4 spaces** first

The labels on the left take 12 characters (the word, then spaces up to 12). For the CIDR rows under the first one, just type 12 spaces. Here are the first three lines with every space shown as a dot:

```text
Group·size····128···64···32···16····8····4····2····1
Subnet·mask···128··192··224··240··248··252··254··255
CIDR··········/25··/26··/27··/28··/29··/30··/31··/32
```

And the whole board, ready to compare against yours:

```text
Group size    128   64   32   16    8    4    2    1
Subnet mask   128  192  224  240  248  252  254  255
CIDR          /25  /26  /27  /28  /29  /30  /31  /32
              /17  /18  /19  /20  /21  /22  /23  /24
               /9  /10  /11  /12  /13  /14  /15  /16
               /1   /2   /3   /4   /5   /6   /7   /8
```

### On OnVUE

The OnVUE whiteboard has two parts: a **text area** you type into, and a **drawing area** you can only use with the mouse or trackpad. Typing is much faster than drawing numbers with a mouse, so use the text area.

Two things to know:

- **The font may not be monospace.** Pearson doesn't say what font the text area uses. If it's a normal font, digits and spaces aren't all the same width, so rows that are perfectly spaced can still look crooked.
- **If your connection drops, the whiteboard is wiped.** It takes 30 seconds to write again, so just write it again.

So have a layout that works in any font: **one line per column**. Each line is one column of the board, written left to right: group size, subnet mask, then the four CIDR values. Nothing has to line up, because each line holds everything for that column.

```text
128  128  /25  /17  /9  /1
64  192  /26  /18  /10  /2
32  224  /27  /19  /11  /3
16  240  /28  /20  /12  /4
8  248  /29  /21  /13  /5
4  252  /30  /22  /14  /6
2  254  /31  /23  /15  /7
1  255  /32  /24  /16  /8
```

You build it the same way: start at 128 and halve going down, add the group sizes up for the mask, and count the CIDR values up by one on every line (/25, /17, /9, /1 on the first line).

**Before exam day,** open Pearson's practice whiteboard (on their "Using the whiteboard during your OnVUE exam" page) and type the rows version into its text area. If the columns stay straight, use rows. If they drift, use one line per column. The practice box below has both layouts and a switch to type in a normal font, so you can practise either way.

Now type it yourself. In rows, if a column won't line up, the checker tells you which one, and **Show spaces as dots** lets you count the spaces.

[interactive board-text]

### Using it on any question

1. **Find the prefix** in the table. Its column gives the **subnet mask value** and the **group size**; its row tells you **which octet** that group size counts in. (A dotted mask works the same way: find the octet that isn't 255 or 0.)
2. **Count in that octet**: start at 0 and go up by the block size until you pass the address's value in that octet.
3. **Read the answers off the two numbers either side of it.** The one at or below is the **network**, the one above is the **next network**. The address before the next network is the **broadcast**; network + 1 is the **first host** and broadcast − 1 the **last host**. Block size = **total addresses** (subtract 2 for usable hosts, except /31 and /32).

![Using the board for 172.16.41.9/21: the /21 column gives block 8 and mask 248, counted in octet 3](media/sm-board-use.svg)

**Worked example: 172.16.41.9/21.** /21 is in the octet-3 row, in the group size 8 column, mask 248, so the mask is 255.255.248.0. Count in the third octet: 0, 8 … 32, **40**, 48. 41 falls between 40 and 48. Network **172.16.40.0**, next network 172.16.48.0, broadcast **172.16.47.255**, hosts **172.16.40.1** to **172.16.47.254**.

? [sm41-board-mask] On the whiteboard table, which subnet mask value sits under group size 8? = 248

? [sm41-board-row] Which octet does a /13 count its block size in?
( ) The first octet
(x) The second octet
( ) The third octet
( ) The fourth octet

? [sm41-board-net] What is the network address of 172.16.41.9/21? = 172.16.40.0

## Build It in 30 Seconds

### From a blank page to the whole board

Reading the board isn't the same as writing it under pressure. This drill takes you there in three stages:

1. **Learn**: build one row at a time with the rule in front of you, left to right, in the same order you'll write it on exam day.
2. **Build**: the whole board from blank, no clock, until you get all 48 boxes without a hint.
3. **Beat 30s**: race the clock. **Type it** for speed, or **On paper** with a real sheet or whiteboard, which is closest to exam day.

[interactive board-builder]

### Making it stick

- Do one **On paper** run every day until your exam. The habit is what makes it automatic when you're nervous.
- If one row keeps slowing you down, it's always the same fix: say the rule out loud. "Halve from 128." "/25 under 128." "Minus 8." "Add them up."
- On exam day, check the last three masks (252, 254, 255) before you start reading. If they're right, the board is right.

? [sm41-race-first] On the whiteboard, which row do you write first, because every other row is built from it?
( ) The mask octets
(x) The group sizes: 128 on the left, halving to the right
( ) The /25 to /32 prefixes
( ) The octet 1 prefixes

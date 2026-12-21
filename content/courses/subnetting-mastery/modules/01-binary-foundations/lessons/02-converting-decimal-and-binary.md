---
key: 1.2
title: Converting Between Decimal and Binary
description: The subtraction method for decimal to binary, adding place values for binary to decimal, and the eight values every subnetter knows by heart.
objectives: 1.2
---

## Binary to Decimal

### Add the place values

You already know this one: write the place values over the bits and add the ones that are on.

```cli
128  64  32  16   8   4   2   1
  1   0   1   0   1   1   0   0     = 128 + 32 + 8 + 4 = 172
```

Work left to right and keep a running total in your head. With practice you will stop writing the place values at all.

? [sm12-b2d] What decimal number is 10101100? = 172

## Decimal to Binary

### The subtraction method

To turn a number into binary, go through the place values **from left to right**. At each one ask: **is what I have left at least this big?**

- If yes, write **1** and subtract the place value.
- If no, write **0** and move on.

Here is 200:

```cli
200 ≥ 128? yes → 1, 200 − 128 = 72
 72 ≥  64? yes → 1,  72 −  64 =  8
  8 ≥  32? no  → 0
  8 ≥  16? no  → 0
  8 ≥   8? yes → 1,   8 −   8 =  0
  0 → the rest are 0
200 = 11001000
```

Once the remainder reaches 0, every bit after it is 0.

? [sm12-d2b] What is 200 in binary? = 11001000

? [sm12-d2b-2] What is 100 in binary? = 01100100 | 1100100

## The Eight Values to Know by Heart

### Mask values

In subnet masks, the ones always come first and the zeros after them. So a mask octet can only take **nine** values: 0 or one of these eight, made by switching on bits from the left:

```cli
10000000 = 128
11000000 = 192
11100000 = 224
11110000 = 240
11111000 = 248
11111100 = 252
11111110 = 254
11111111 = 255
```

Each one is the **running total** of 128, 64, 32, 16, 8, 4, 2, 1: 128, then 128 + 64 = 192, then 192 + 32 = 224, and so on. If you know these eight numbers, you never need to convert a mask to binary again.

> Note: A value such as 200 or 100 can appear in an address, but never in a subnet mask. If you see a mask like 255.255.255.200, it is a mistake (or a trick question).

? [sm12-224] How many bits are on in a mask octet of 224? = 3 | three

? [sm12-252] Which mask octet has six bits on? = 252

? [sm12-badmask] Which of these could NOT be an octet of a subnet mask?
( ) 248
( ) 0
(x) 200
( ) 254

## Practise

### Until it's automatic

Convert these until you can do them without the switches. Every question is new.

[drill binary 8]

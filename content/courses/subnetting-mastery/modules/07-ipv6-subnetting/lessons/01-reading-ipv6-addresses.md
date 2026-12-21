---
key: 7.1
title: Reading, Compressing and Expanding IPv6 Addresses
description: Hex groups, the two compression rules and how to write an address back out in full.
objectives: 7.1
---

## 128 Bits in Hex

### Bigger, but simpler

An IPv6 address is **128 bits**, written as **8 groups** of 4 **hexadecimal** digits separated by colons. Each group is 16 bits. Hex digits run 0–9 then a–f (a = 10 … f = 15), and each hex digit is exactly 4 bits.

```cli
2001:0db8:0000:0000:0a00:0000:0000:0001
```

The good news: IPv6 subnetting is much easier than IPv4. The boundaries almost always fall on whole groups, so you rarely need binary at all.

? [sm71-bits] How many bits are in an IPv6 address? = 128 | 128 bits

? [sm71-group] How many bits are in one IPv6 group (hextet)? = 16 | 16 bits

## Shortening an Address

### Two rules

1. **Drop leading zeros** in any group: `0db8` → `db8`, `0a00` → `a00`, `0000` → `0`. Trailing zeros stay (`a00` keeps its zeros).
2. Replace **one** run of consecutive all-zero groups with `::`. Use it on the **longest** run; if two runs are the same length, use the first. You may only use `::` **once**, or nobody could tell how many zeros each one stands for.

```cli
2001:0db8:0000:0000:0a00:0000:0000:0001
2001:db8:0:0:a00:0:0:1        (rule 1)
2001:db8::a00:0:0:1           (rule 2: first of two equal runs)
```

? [sm71-compress] Shorten 2001:0db8:0000:0000:0000:0000:0000:0001 as far as possible. = 2001:db8::1

? [sm71-twice] Why is 2001::a00::1 not a valid address?
( ) a00 must be written as a
(x) :: can only be used once
( ) An address can't start with 2001
( ) It has too many groups

## Expanding an Address

### Count the groups

To write an address in full: count the groups you can see, and `::` stands for however many `0000` groups bring the total to 8. Then pad every group back to 4 digits.

```cli
fe80::1:2a  → 3 groups shown → :: = 5 groups of zeros
fe80:0000:0000:0000:0000:0000:0001:002a
```

? [sm71-expand] Write 2001:db8::5:0:1 in full. = 2001:0db8:0000:0000:0000:0005:0000:0001

[drill compress, expand 5]

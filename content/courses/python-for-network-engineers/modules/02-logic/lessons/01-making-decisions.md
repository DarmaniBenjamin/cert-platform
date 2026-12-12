---
key: 2.1
title: Making Decisions with if
description: Compare values, combine conditions with and, or and not, and make a script take different actions with if, elif and else - such as flagging interfaces that are down.
objectives: 2.1
---

## Comparisons

### True or False

A **comparison** asks a question whose answer is `True` or `False`, a type called **bool**:

```python Comparisons
status = "down"
vlan = 20
print(status == "up")       # equal to
print(status != "up")       # not equal to
print(vlan > 10, vlan <= 20)
print("Gi" in "Gi0/1")      # is one string inside another?
print(vlan in [10, 20, 30]) # is the value in the list?
```

`==` **compares**; `=` **assigns**. Mixing them up is the most common beginner bug: `if status = "up":` is a SyntaxError.

? [p21-equals] Which operator checks whether two values are equal?
( ) =
(x) ==
( ) !=
( ) :=

## if, elif, else

### Choosing what to do

An `if` statement runs its indented block only when the condition is `True`. `elif` (else if) checks another condition, and `else` catches everything left:

```python Classify an interface
#! expect: needs attention
status = "administratively down"
protocol = "down"

if status == "up" and protocol == "up":
    print("Gi0/1 is working")
elif status == "administratively down":
    print("Gi0/1 is shut down on purpose")
else:
    print("Gi0/1 needs attention")
```

Python checks the conditions **top to bottom** and runs only the **first** block that matches. Change `status` to `"up"` and `protocol` to `"down"`, then run it: that's the classic "line up, protocol down" problem, and it lands in `else`.

Notice the colon `:` at the end of each `if`, `elif` and `else` line, and the four-space indentation of the blocks. Both are required.

? [p21-first] An if/elif/else has two conditions that are both True. Which blocks run?
(x) Only the first one that's True
( ) Both of them
( ) The last one
( ) Neither, and Python raises an error

### Combining conditions

- `and`: both must be True.
- `or`: at least one must be True.
- `not`: flips True and False.

```python Combining conditions
vlan = 1
mode = "access"
if mode == "access" and vlan == 1:
    print("Warning: access port left in VLAN 1")
if not vlan in [10, 20]:
    print("VLAN isn't one of the user VLANs")
```

`not vlan in [10, 20]` reads better as `vlan not in [10, 20]`, which Python also accepts.

## Your Turn

### Check the CPU

Complete the script so it prints `CRITICAL` when the CPU is 90 or more, `WARNING` when it's 70 or more, and `OK` otherwise. Test it with `cpu = 93`.

```python CPU alarm levels
#! expect: CRITICAL
cpu = 93

# Your if / elif / else here

```

## Lesson Summary

### What to remember

- Comparisons `==`, `!=`, `>`, `<`, `>=`, `<=` and `in` give **True** or **False**.
- `if`, `elif`, `else` need a **colon** and an **indented** block; only the **first** True branch runs.
- Combine with `and`, `or`, `not`; `x not in list` reads naturally.
- `=` assigns, `==` compares.

---
key: 1.1
title: Why Python, and Your First Script
description: Why network engineers learn Python, how a script runs from top to bottom, and how to read its output and its error messages - then run your first lines right here in the lesson.
objectives: 1.1
---

## Why Network Engineers Learn Python

### The job has changed

A network of 10 switches can be looked after by hand. A network of 400 can't, at least not well. Checking every switch for a VLAN, backing up every configuration before a change window, finding every port that's down: done by hand, each is hours of copying and pasting, and one slip leaves a device different from the rest.

**Python** is the language network teams use to make computers do that repetitive work. It's popular for three reasons:

- **It reads almost like English.** `for switch in switches:` means what it says.
- **The network tools are written for it.** Netmiko (SSH to devices), the `requests` library (REST APIs), NAPALM, Nornir and Ansible itself are all Python.
- **It's everywhere.** It's installed on most Linux servers and Macs, and the same skills work for cloud, security and data tasks too.

You don't need to become a software developer. You need to be able to read a short script, change it, and write your own small ones. That's what this course teaches, using simulated Cisco routers and switches so you can try everything safely.

? [p11-why] Which of these is the main reason network teams use Python?
( ) It's the only language Cisco devices understand
(x) It automates repetitive work across many devices, and the network tools are written for it
( ) It replaces the need to understand networking
( ) It makes devices forward packets faster

## Your First Script

### Run it

A Python **script** is a text file of instructions that runs **from top to bottom**, one line after another. The simplest instruction is `print()`, which shows text on the screen. Press **Run**:

```python Your first lines of Python
#! expect: Hello, network
print("Hello, network")
print("PassPath is checking the routers...")
print(4 * 24)
```

The first time you press Run, the page downloads Python (about 10 MB), so it takes a few seconds. After that it's instant.

Three things to notice:

- Text goes inside **quotes**: `"Hello, network"`. Python calls text a **string**.
- Numbers don't: `4 * 24` is worked out, and `96` is printed.
- Each `print` starts a new line.

Change the text inside the first `print`, then run it again. You can always press **Reset** to get the original code back.

? [p11-quotes] What does print("4 * 24") show?
( ) 96
(x) 4 * 24
( ) An error
( ) Nothing

### Comments

A line starting with `#` is a **comment**. Python ignores it; it's a note for people reading the script.

```python Comments are for people
# Check the uplinks before the change window
print("Checking uplinks")  # a comment can also go at the end of a line
```

## When It Goes Wrong

### Reading an error

Every programmer sees errors all day. The trick is to read them, not fear them. Run this broken script:

```python A script with a mistake
print("Starting")
print("Checking R1)
print("Done")
```

Python stops and prints a **traceback**. Read it **from the bottom up**:

- The **last line** names the problem: `SyntaxError: unterminated string literal`. The string has an opening quote but no closing one.
- The lines above show **where**: `File "script.py", line 2`, with a `^` under the spot.

Fix it by adding the closing quote after `R1`, and run it again. Notice that when there's a syntax error, not even line 1 runs: Python reads the whole script before running any of it.

Other errors only appear when Python reaches the line. A `NameError` means you used a name Python doesn't know, usually a typo:

```python An error that happens while running
print("Starting")
pritn("Checking R1")
print("Done")
```

Here `Starting` is printed first, then Python stops at line 2 with `NameError: name 'pritn' is not defined`. Fix the typo and run it again.

? [p11-traceback] Where in a traceback do you find the type of error, such as SyntaxError or NameError? = last line | the last line | bottom | at the bottom | the bottom line

? [p11-order] A script has three print lines, and the second has a NameError. What appears when you run it?
(x) The first line's output, then the error
( ) Nothing at all, then the error
( ) All three outputs and a warning
( ) Only the error from line 2, then the third line's output

## Lesson Summary

### What to remember

- Python automates repetitive network work, reads like English, and is the language of the network tools (Netmiko, requests, Ansible).
- A script runs **top to bottom**; `print()` shows a value; text goes in **quotes**.
- `#` starts a **comment**, ignored by Python.
- Read a traceback **from the bottom**: the last line is the error type and message, the lines above say where.
- A **SyntaxError** stops the whole script before anything runs; other errors stop it at the line where they happen.

---
key: 2.3
title: Writing Functions
description: Package a job into a function with parameters and a return value, give parameters defaults, and build small, reusable helpers such as a subnet calculator and a configuration generator.
objectives: 2.3
---

## Why Functions

### Write it once, use it everywhere

You've already used functions: `print()`, `len()`, `int()`. A **function** is a named block of code you can run whenever you need it, with different inputs each time. Writing your own keeps scripts short, and fixing a bug in one function fixes it everywhere it's used.

```python Define, then call
def greet(device):
    print(f"Connecting to {device}...")

greet("R1")
greet("SW2")
```

- `def` starts the definition, followed by the name, the **parameters** in brackets and a colon.
- The indented block is the function's body. It doesn't run until the function is **called**.
- `greet("R1")` calls it, with `"R1"` as the **argument** for the `device` parameter.

## Return Values

### Giving an answer back

`print()` only shows something. To hand a result back to the code that called the function, use `return`:

```python A usable-host calculator
#! expect: 62
def usable_hosts(prefix):
    host_bits = 32 - prefix
    return 2 ** host_bits - 2

print(usable_hosts(24))
print(usable_hosts(26))
total = usable_hosts(30) * 10
print(total, "usable addresses across ten /30 links")
```

`return` ends the function immediately and gives the value back, so it can be stored, printed or used in more maths. A function with no `return` gives back `None`.

? [p23-return] What does a function return if it has no return statement? = none

### Default values

A parameter can have a **default**, used when the caller leaves it out:

```python Defaults and named arguments
def access_port(interface, vlan, portfast=True, description=""):
    lines = [f"interface {interface}", " switchport mode access", f" switchport access vlan {vlan}"]
    if description:
        lines.append(f" description {description}")
    if portfast:
        lines.append(" spanning-tree portfast")
    return lines

for line in access_port("Fa0/5", 10, description="PRINTER-2F"):
    print(line)
print("---")
for line in access_port("Gi0/1", 20, portfast=False):
    print(line)
```

Arguments can be given **by name** (`description="PRINTER-2F"`), which makes calls easier to read and lets you skip the ones that have defaults.

? [p23-default] In access_port("Fa0/5", 10), what is the value of portfast? = true

## Your Turn

### A function that checks an interface

Write `is_healthy(status, protocol)` so it returns `True` only when both are `"up"`, then run the tests below. All three lines must print as shown in the comments.

```python Write is_healthy
#! expect: True False False
def is_healthy(status, protocol):
    # return True only when both are "up"
    pass

print(is_healthy("up", "up"), is_healthy("up", "down"), is_healthy("administratively down", "down"))
# should print: True False False
```

`pass` does nothing: it's a placeholder for code you haven't written yet. Replace it.

## Lesson Summary

### What to remember

- `def name(parameters):` defines a function; the body runs only when it's **called**.
- `return value` hands a result back and ends the function; no `return` means `None`.
- Parameters can have **defaults** (`portfast=True`); arguments can be passed **by name**.
- Functions keep scripts short and fixes in one place.

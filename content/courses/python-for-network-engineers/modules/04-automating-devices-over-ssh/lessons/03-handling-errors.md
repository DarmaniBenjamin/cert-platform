---
key: 4.3
title: Handling Errors
description: Catch connection and login failures with try and except so one unreachable device doesn't stop a script that's working through fifty, and report what failed at the end.
objectives: 4.3
---

## When a Device Doesn't Answer

### One failure stops everything

Real networks always have a device that's down, renamed or using a different password. Without error handling, the first failure stops the whole script:

```python One bad device stops the loop
#! lab: auto-branch
from netmiko import ConnectHandler

hosts = ["10.0.0.1", "10.0.0.99", "10.0.0.2"]
for host in hosts:
    device = {"device_type": "cisco_ios", "host": host, "username": "netadmin", "password": "Passpath123!"}
    with ConnectHandler(**device) as conn:
        print(conn.find_prompt())
```

R1 is reached, then 10.0.0.99 (which doesn't exist) raises `NetmikoTimeoutException`, and R2 is never checked.

## try and except

### Catch, report, carry on

Put the risky code in a `try` block. If an exception happens, Python jumps to the matching `except` block instead of stopping:

```python Keep going after a failure
#! lab: auto-branch
#! expect: 2 reached, 1 failed
from netmiko import ConnectHandler
from netmiko import NetmikoTimeoutException, NetmikoAuthenticationException

hosts = ["10.0.0.1", "10.0.0.99", "10.0.0.2"]
reached, failed = [], []

for host in hosts:
    device = {"device_type": "cisco_ios", "host": host, "username": "netadmin", "password": "Passpath123!"}
    try:
        with ConnectHandler(**device) as conn:
            reached.append(conn.find_prompt().rstrip("#"))
    except NetmikoTimeoutException:
        failed.append(f"{host}: no answer")
    except NetmikoAuthenticationException:
        failed.append(f"{host}: login rejected")

print(f"{len(reached)} reached, {len(failed)} failed")
print("Reached:", reached)
for problem in failed:
    print("Failed:", problem)
```

- Each `except` names the **kind** of error it handles. Catch the specific exceptions you expect, so real bugs (a typo in your code) still show up.
- Collect failures and **report them at the end**: the engineer running the script needs to know which devices weren't touched.

? [p43-timeout] Which Netmiko exception means the device didn't answer at all? = netmikotimeoutexception

? [p43-why-specific] Why catch NetmikoAuthenticationException rather than every possible error with a bare except?
( ) A bare except is a syntax error in Python
(x) So mistakes in your own code still stop the script and get noticed
( ) Netmiko only raises authentication errors
( ) It makes the script run faster

### else and finally

`try` can also have `else` (runs only when nothing failed) and `finally` (always runs):

```python else and finally
#! lab: auto-branch
from netmiko import ConnectHandler, NetmikoAuthenticationException

device = {"device_type": "cisco_ios", "host": "10.0.0.11", "username": "netadmin", "password": "wrong-password"}
try:
    conn = ConnectHandler(**device)
except NetmikoAuthenticationException as error:
    print("Login failed:", error)
else:
    print(conn.send_command("show clock"))
    conn.disconnect()
finally:
    print("Finished with SW1")
```

`as error` gives you the exception itself, whose message says what went wrong. Fix the password and run it again to see the `else` branch.

## Your Turn

### A safe version check

Make this script handle the bad address and the bad password without stopping, and print `3 checked, 2 failed` at the end.

```python Handle the failures
#! lab: auto-branch
#! expect: 3 checked, 2 failed
from netmiko import ConnectHandler, NetmikoTimeoutException, NetmikoAuthenticationException

devices = [
    {"device_type": "cisco_ios", "host": "10.0.0.1", "username": "netadmin", "password": "Passpath123!"},
    {"device_type": "cisco_ios", "host": "10.0.0.50", "username": "netadmin", "password": "Passpath123!"},
    {"device_type": "cisco_ios", "host": "10.0.0.2", "username": "netadmin", "password": "letmein"},
]
failed = 0

for device in devices:
    with ConnectHandler(**device) as conn:
        print(conn.send_command("show version").splitlines()[0])

print(f"{len(devices)} checked, {failed} failed")
```

## Lesson Summary

### What to remember

- Without error handling, the first unreachable device stops the script.
- `try:` / `except SomeError:` catches an exception and carries on; catch **specific** exceptions.
- Netmiko raises **NetmikoTimeoutException** (no answer) and **NetmikoAuthenticationException** (login rejected).
- Collect failures and **report them at the end**; `else` runs when nothing failed, `finally` always runs.

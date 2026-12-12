---
key: 6.1
title: Project: Back Up Every Device
description: Build a complete backup script step by step - an inventory, a function per job, error handling, a dated file per device and a summary - the kind of script teams run every night.
objectives: 6.1
---

## The Job

### What the script must do

Before any change window, and ideally every night, a network team wants a copy of every device's configuration. The script needs to:

1. Work through an **inventory** of devices.
2. Connect to each one, run `show running-config`, and save it to a file named after the device and the date.
3. **Keep going** if one device fails, and report it at the end.
4. Print a short **summary**.

Everything in it comes from earlier lessons. Build it in steps.

## Step by Step

### The full script

Read it top to bottom before you run it: each function does one job, and the main loop at the bottom ties them together.

```python Nightly configuration backup
#! lab: auto-branch
#! expect: 4 backed up, 1 failed
from datetime import date
from netmiko import ConnectHandler, NetmikoTimeoutException, NetmikoAuthenticationException

USERNAME = "netadmin"
PASSWORD = "Passpath123!"

inventory = [
    {"name": "R1", "host": "10.0.0.1"},
    {"name": "R2", "host": "10.0.0.2"},
    {"name": "SW1", "host": "10.0.0.11"},
    {"name": "SW2", "host": "10.0.0.12"},
    {"name": "SW3", "host": "10.0.0.13"},   # not built yet: this one will fail
]


def get_config(host):
    """Connect to one device and return its running configuration."""
    device = {"device_type": "cisco_ios", "host": host, "username": USERNAME, "password": PASSWORD}
    with ConnectHandler(**device) as conn:
        return conn.send_command("show running-config")


def save_backup(name, config):
    """Write the configuration to NAME_YYYY-MM-DD.cfg and return the filename."""
    filename = f"{name}_{date.today().isoformat()}.cfg"
    with open(filename, "w") as f:
        f.write(config)
    return filename


saved, failed = [], []
for device in inventory:
    try:
        config = get_config(device["host"])
    except (NetmikoTimeoutException, NetmikoAuthenticationException) as error:
        failed.append(f"{device['name']}: {type(error).__name__}")
        continue
    filename = save_backup(device["name"], config)
    saved.append(f"{filename} ({len(config.splitlines())} lines)")

print(f"{len(saved)} backed up, {len(failed)} failed")
for item in saved:
    print("  saved ", item)
for item in failed:
    print("  FAILED", item)
```

Things worth copying into your own scripts:

- **Constants** in CAPITALS at the top (`USERNAME`): settings you might change live in one place. In production, read the password from an environment variable or a vault, never write it in the script.
- **Docstrings** (the `"""..."""` first line of a function) say what it does.
- `except (A, B) as error` catches either exception; `type(error).__name__` gives its name for the report.
- `continue` skips saving when the connection failed.

? [p61-continue] In the backup loop, why is continue used in the except block?
( ) To retry the failed device
(x) To skip saving a backup for the device that failed and move to the next one
( ) To stop the script
( ) To save an empty file

### Check the files

Add these lines at the end of the script above (or run them in a new block after it, on the same page, since the files stay until you leave) to prove the backups contain what you expect:

```python Read a backup back
#! lab: auto-branch
import glob

for filename in sorted(glob.glob("*.cfg")):
    with open(filename) as f:
        first = [line for line in f.read().splitlines() if line.startswith("hostname")]
    print(filename, "->", first[0] if first else "no hostname line")
```

`glob.glob("*.cfg")` lists the files whose names end in `.cfg`.

## Make It Yours

### Improvements to try

Change the script above to:

- Remove SW3 from the inventory and check the summary says `4 backed up, 0 failed`.
- Also save `show version` into each file, under a comment line.
- Skip devices whose name starts with `SW` when a variable `ROUTERS_ONLY = True`.

? [p61-secret] Where should the password come from in a production backup script?
( ) Typed into the script as a constant
(x) An environment variable or a secrets vault
( ) The first line of the inventory file
( ) The device's banner

## Lesson Summary

### What to remember

- Structure: settings at the top, one **function per job**, a main loop that calls them.
- Handle each device's failure with `try`/`except`, `continue` past it, and **report failures at the end**.
- Name files with the device and **date** so backups don't overwrite each other.
- Never keep real passwords in the script: use environment variables or a vault.

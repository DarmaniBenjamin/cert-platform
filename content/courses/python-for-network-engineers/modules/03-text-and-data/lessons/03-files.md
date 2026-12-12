---
key: 3.3
title: Reading and Writing Files
description: Save output and configurations to files, read them back, append to logs, and handle files safely with with blocks - the basis of configuration backups and reports.
objectives: 3.3
---

## Writing a File

### open, write, close

Scripts save their results to files: configuration backups, reports, logs. `open()` takes a filename and a **mode**:

- `"w"`: **write**, creating the file or **replacing** what's in it.
- `"a"`: **append** to the end.
- `"r"`: **read** (the default).

Always open files in a `with` block, so they're closed even if something goes wrong:

```python Write and read a file
#! expect: interface Loopback0
config = """hostname R1
interface Loopback0
 ip address 1.1.1.1 255.255.255.255"""

with open("R1-backup.txt", "w") as f:
    f.write(config + "\n")

with open("R1-backup.txt") as f:
    saved = f.read()

print(saved)
print(len(saved.splitlines()), "lines saved")
```

Files in these lessons live in a temporary space inside your browser and disappear when you leave the page; on your own computer they'd be saved to disk next to the script.

? [p33-w] What happens to an existing file opened with mode "w"?
( ) The new text is added to the end
(x) Its old contents are replaced
( ) An error is raised
( ) It's opened read-only

## Reading Line by Line

### Looping over a file

A file can be looped over like a list of lines. Each line ends with `"\n"`, so `strip()` it:

```python Read an inventory file
with open("hosts.txt", "w") as f:
    f.write("10.0.0.1\n10.0.0.2\n\n10.0.0.11\n# 10.0.0.12 is being replaced\n")

hosts = []
with open("hosts.txt") as f:
    for line in f:
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        hosts.append(line)

print(hosts)
```

Skipping blank lines and comments makes a plain text file a handy inventory that colleagues can edit without touching the script.

## Appending to a Log

### Keep a record of every run

```python A simple change log
from datetime import datetime

def log(message):
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with open("changes.log", "a") as f:
        f.write(f"{stamp} {message}\n")

log("Added VLAN 30 to SW1")
log("Added VLAN 30 to SW2")

with open("changes.log") as f:
    print(f.read())
```

`datetime.now()` gives the current time; `strftime()` formats it. Each call to `log()` adds a line instead of replacing the file.

### JSON files

To save structured data, write it as JSON with `json.dump()` and read it back with `json.load()`:

```python Save and reload structured data
import json

inventory = [{"name": "R1", "host": "10.0.0.1"}, {"name": "SW1", "host": "10.0.0.11"}]
with open("inventory.json", "w") as f:
    json.dump(inventory, f, indent=2)

with open("inventory.json") as f:
    loaded = json.load(f)
print(loaded[1]["host"])
```

? [p33-append] Which open() mode adds to the end of a file instead of replacing it? = a | "a" | append

## Lesson Summary

### What to remember

- `open(name, mode)` with `"w"` (replace), `"a"` (append) or `"r"` (read); use it in a `with` block.
- `f.write(text)` writes; `f.read()` reads everything; `for line in f:` reads line by line (remember `strip()`).
- `json.dump(obj, f)` and `json.load(f)` save and load structured data.
- `datetime.now().strftime(...)` timestamps log lines.

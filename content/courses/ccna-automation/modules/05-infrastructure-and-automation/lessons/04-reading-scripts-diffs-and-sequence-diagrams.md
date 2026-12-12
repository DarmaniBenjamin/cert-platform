---
key: 5.4
title: Reading Scripts, Diffs and Sequence Diagrams
description: Identify the workflow a Python script automates from its API calls, interpret a unified diff, describe what makes code review valuable, and read a sequence diagram of API calls.
objectives: 5.7, 5.12, 5.13, 5.14
---

## What Does This Script Do?

### Read the calls

The exam gives you a script and asks what it automates. Look at the **URLs**, the **methods** and what's done with the results:

```python Identify the workflow
#! lab: auto-branch
#! expect: R2 GigabitEthernet0/0/0
import requests

AUTH = ("netadmin", "Passpath123!")
H = {"Accept": "application/yang-data+json", "Content-Type": "application/yang-data+json"}
routers = {"R1": "10.0.0.1", "R2": "10.0.0.2"}

for name, ip in routers.items():
    url = f"https://{ip}/restconf/data/ietf-interfaces:interfaces"
    for intf in requests.get(url, auth=AUTH, headers=H, verify=False).json()["ietf-interfaces:interfaces"]["interface"]:
        if intf["enabled"] and not intf["description"] and not intf["name"].startswith("Loopback"):
            print("Fixing", name, intf["name"])
            body = {"ietf-interfaces:interface": {"name": intf["name"], "description": "TO-BE-DOCUMENTED"}}
            requests.patch(f"{url}/interface={intf['name'].replace('/', '%2F')}", json=body, auth=AUTH, headers=H, verify=False)
```

Workflow: **for each router, read the interfaces over RESTCONF, find enabled interfaces with no description, and PATCH a placeholder description onto them**: an interface documentation compliance fix.

? [a54-workflow] A script GETs /restconf/data/ietf-interfaces:interfaces and PATCHes descriptions onto interfaces that have none. What workflow is it?
(x) Enforcing an interface description standard
( ) Backing up the running configuration
( ) Upgrading IOS
( ) Creating VLANs

## Unified Diffs

### Reading the changes

A **unified diff** shows what changed between two versions of a file: the format of `git diff` and of code review tools.

```python Generate and read a unified diff
#! expect: +ip route 0.0.0.0 0.0.0.0 203.0.113.1
import difflib

before = """hostname R1
interface GigabitEthernet1
 description WAN
 ip address 203.0.113.2 255.255.255.252
ip route 0.0.0.0 0.0.0.0 198.51.100.1""".splitlines()

after = """hostname R1
interface GigabitEthernet1
 description WAN-ISP-B
 ip address 203.0.113.2 255.255.255.252
ip route 0.0.0.0 0.0.0.0 203.0.113.1""".splitlines()

for line in difflib.unified_diff(before, after, "R1-before.cfg", "R1-after.cfg", lineterm=""):
    print(line)
```

- `---` and `+++`: the old and new file names.
- `@@ -1,5 +1,5 @@`: a **hunk** header: starting at line 1, 5 lines in the old file; starting at line 1, 5 lines in the new.
- Lines starting with **`-`** were **removed**, **`+`** were **added**, a **space** means unchanged context. A changed line shows as a `-` line followed by a `+` line.

? [a54-plus] In a unified diff, what does a line starting with + mean? = added | the line was added | it was added | an added line

? [a54-hunk] What does @@ -12,6 +12,8 @@ tell you?
( ) Lines 12 to 18 were deleted
(x) A hunk starting at line 12 covers 6 lines of the old file and 8 lines of the new file
( ) The file has 12 changes
( ) The commit number is 12

## Code Review

### Why teams review every change

Before a change is merged, another engineer reviews it, usually as a **pull request** (merge request) showing the diff. Benefits:

- **Finds bugs** and risky changes early, when they're cheap to fix.
- **Shares knowledge**: more than one person understands each part.
- **Consistency**: style, naming and standards are kept.
- **Security**: secrets, injection risks and over-broad permissions get caught.
- **Accountability**: an approved, recorded decision for every change.

Good reviews are small, timely, specific and constructive, and automated checks (tests, linting) run first so people focus on logic and design.

## Sequence Diagrams

### API calls over time

A **sequence diagram** shows participants as columns and messages as arrows in time order, top to bottom:

```text
 Script                    Catalyst Center                Network devices
   |  POST /auth/token (basic auth)  |                            |
   |-------------------------------->|                            |
   |  200 {"Token": "eyJ..."}        |                            |
   |<--------------------------------|                            |
   |  POST /template-deploy (X-Auth-Token)                        |
   |-------------------------------->|                            |
   |  202 {"taskId": "abc"}          |   push configuration       |
   |<--------------------------------|--------------------------->|
   |  GET /task/abc                  |                            |
   |-------------------------------->|                            |
   |  200 {"isError": false, "progress": "done"}                  |
   |<--------------------------------|                            |
```

Read it as a story: the script **authenticates** and gets a token, asks Catalyst Center to **deploy a template**, gets **202** with a task ID because the work is **asynchronous**, the controller pushes configuration **southbound** to the devices, and the script **polls** the task until it reports success.

? [a54-seq] In the diagram, why does the script send GET /task/abc?
(x) The deployment runs asynchronously, so it polls the task for the result
( ) To get a new authentication token
( ) To download the template
( ) Because the first request failed

## Lesson Summary

### What to remember

- Identify a script's workflow from its **URLs, methods and conditions**.
- Unified diff: `---`/`+++` files, `@@ -start,count +start,count @@` hunks, `-` removed, `+` added, space unchanged.
- **Code review**: catches bugs and security issues, spreads knowledge, keeps standards, records approval.
- **Sequence diagrams**: participants across, messages down in time order; spot auth, async 202 + polling, southbound pushes.

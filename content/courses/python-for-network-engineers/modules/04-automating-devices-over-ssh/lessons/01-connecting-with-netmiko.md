---
key: 4.1
title: Connecting to Devices with Netmiko
description: What Netmiko does, how to describe a device to it, how to open an SSH session and run show commands, and how to run the same command on every device in an inventory.
objectives: 4.1
---

## What Netmiko Does

### SSH, made scriptable

When you SSH to a router, you type a command, wait for the prompt, and read the output. A script has to do the same: open the session, log in, send the command, wait until the device has finished printing, and hand back the text. **Netmiko**, a Python library by Kirk Byers, does all of that for hundreds of device types, so your script only says *what* to run.

On your own computer you install it with `pip install netmiko`. In these lessons it's already available, and it connects to a simulated branch network. Every example's header shows the devices and the login.

| Device | Address | Role |
|---|---|---|
| R1 | 10.0.0.1 | Branch router, runs OSPF |
| R2 | 10.0.0.2 | Second router, runs OSPF |
| SW1 | 10.0.0.11 | Access switch |
| SW2 | 10.0.0.12 | Access switch |

All four accept the username `netadmin` and the password `Passpath123!`.

## Your First Connection

### Describe the device, connect, send

Netmiko needs to know **what kind** of device it's talking to (`device_type`), **where** it is (`host`), and **how to log in**. You give it a dictionary, then call `ConnectHandler` with `**device`, which unpacks the dictionary into named arguments:

```python Run a show command on R1
#! lab: auto-branch
#! expect: GigabitEthernet0/0/0
from netmiko import ConnectHandler

r1 = {
    "device_type": "cisco_ios",
    "host": "10.0.0.1",
    "username": "netadmin",
    "password": "Passpath123!",
}

connection = ConnectHandler(**r1)
print(connection.find_prompt())
output = connection.send_command("show ip interface brief")
print(output)
connection.disconnect()
```

- `ConnectHandler(**r1)` opens the SSH session and logs in.
- `find_prompt()` returns the device's prompt, `R1#`: a quick check that you're on the right device.
- `send_command()` runs one command and returns everything it printed, as **one string**.
- `disconnect()` closes the session. Always close what you open.

Change the command to `show version` or `show ip route` and run it again. Then change `host` to `10.0.0.11` and run `show vlan brief` on SW1.

? [p41-type] Which dictionary key tells Netmiko what kind of device it's connecting to? = device_type

? [p41-returns] What does send_command() return?
( ) A list of lines
(x) One string containing everything the command printed
( ) True if the command worked
( ) A dictionary of parsed fields

### Closing automatically

Forgetting `disconnect()` leaves sessions open on the device. A `with` block closes the connection for you when the block ends, even if something goes wrong inside it:

```python The with block closes the session
#! lab: auto-branch
from netmiko import ConnectHandler

r2 = {"device_type": "cisco_ios", "host": "10.0.0.2", "username": "netadmin", "password": "Passpath123!"}

with ConnectHandler(**r2) as connection:
    print(connection.send_command("show interfaces description"))
# the session is closed here
```

The indented lines belong to the `with` block. Python uses **indentation** (four spaces) to group lines; you'll see it again with loops.

## Every Device at Once

### Loop over the inventory

The point of automation is doing the same thing everywhere. Put the devices in a list, then **loop** over it with `for`: the indented lines run once for each device:

```python The same command on every device
#! lab: auto-branch
#! expect: SW2
from netmiko import ConnectHandler

hosts = ["10.0.0.1", "10.0.0.2", "10.0.0.11", "10.0.0.12"]

for host in hosts:
    device = {"device_type": "cisco_ios", "host": host, "username": "netadmin", "password": "Passpath123!"}
    with ConnectHandler(**device) as connection:
        prompt = connection.find_prompt()
        version = connection.send_command("show version")
        first_line = version.splitlines()[0]
        print(f"{prompt:<6} {host:<11} {first_line}")
```

Four devices, one short script. Swap the command for `show clock` or `show running-config | include hostname`, and you've got a report for the whole network. In Module 2 you'll learn loops in depth; here, just notice how little changes between one device and many.

? [p41-loop] In the loop above, how many times does the indented block run? = 4 | four | 4 times

## Your Turn

### Who's my neighbour?

Write a script that connects to R1 and prints the output of `show ip ospf neighbor`. The output should show R2's router ID, 2.2.2.2.

```python Show R1's OSPF neighbours
#! lab: auto-branch
#! expect: 2.2.2.2
from netmiko import ConnectHandler

# Describe R1, connect, and print show ip ospf neighbor

```

## Lesson Summary

### What to remember

- **Netmiko** handles SSH sessions to network devices so scripts just send commands.
- Describe a device with a dictionary: `device_type`, `host`, `username`, `password`; connect with `ConnectHandler(**device)`.
- `send_command()` returns the output as **one string**; `find_prompt()` returns the prompt; `disconnect()` closes the session, or use a `with` block.
- A `for` loop over a list of hosts runs the same commands on every device.

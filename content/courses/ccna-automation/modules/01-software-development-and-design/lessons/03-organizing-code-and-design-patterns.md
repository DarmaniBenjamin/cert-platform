---
key: 1.3
title: Organizing Code and Design Patterns
description: Why code is split into functions, classes and modules, how a class bundles data with behaviour, and the MVC and Observer design patterns.
objectives: 1.5, 1.6
---

## Functions, Classes and Modules

### Three levels of organization

- **Functions** (methods, when they belong to a class) package one task: reusable, testable, easier to read.
- **Classes** bundle **data** (attributes) with the **behaviour** that uses it (methods). Each **object** (instance) has its own data.
- **Modules** are files of related functions and classes, used with `import`; a folder of modules is a **package**.

Benefits the exam looks for: **reuse** (write once), **readability**, **testability**, **maintainability** (fix in one place), and **namespaces** that keep names from clashing.

```python A class for a device
#! expect: R1 has 2 interfaces down
class Device:
    def __init__(self, hostname, platform):
        self.hostname = hostname          # attributes: each object's own data
        self.platform = platform
        self.interfaces = {}

    def add_interface(self, name, up):
        self.interfaces[name] = up

    def down_interfaces(self):            # a method: behaviour using the data
        return [name for name, up in self.interfaces.items() if not up]

r1 = Device("R1", "IOS XE")
r1.add_interface("Gi1", True)
r1.add_interface("Gi2", False)
r1.add_interface("Gi3", False)
print(f"{r1.hostname} has {len(r1.down_interfaces())} interfaces down")
```

- `class Device:` defines the class; `Device("R1", "IOS XE")` creates an **object**.
- `__init__` is the **constructor**, run when an object is created.
- `self` is the object itself; `self.hostname` is that object's attribute.

? [a13-init] Which method runs automatically when a new object is created from a Python class? = __init__ | init | the constructor | constructor

## Design Patterns

### MVC

**Model-View-Controller** splits an application into three parts so each can change without breaking the others:

- **Model**: the data and the rules for it (devices, their state, a database).
- **View**: what the user sees (a web page, a dashboard, CLI output).
- **Controller**: takes user input, updates the model, picks the view.

A web dashboard showing interface status: the **model** holds devices and interfaces; the **view** draws the table; the **controller** handles "refresh" clicks by asking the model for fresh data and sending it to the view.

### Observer

In the **Observer** pattern, a **subject** keeps a list of **observers** and notifies all of them when its state changes; observers don't poll. It's how event-driven systems work, including webhooks and streaming telemetry.

```python Observer: notify everyone who subscribed
class Interface:
    def __init__(self, name):
        self.name = name
        self.observers = []

    def subscribe(self, callback):
        self.observers.append(callback)

    def set_state(self, state):
        for notify in self.observers:
            notify(self.name, state)

gi1 = Interface("GigabitEthernet1")
gi1.subscribe(lambda name, state: print(f"[ticket] {name} is {state}"))
gi1.subscribe(lambda name, state: print(f"[chat]   {name} went {state}"))
gi1.set_state("down")
```

? [a13-mvc-view] In MVC, which part displays information to the user? = view | the view

? [a13-observer] A monitoring system registers with a device and is told whenever an interface changes state, without polling. Which pattern is this?
( ) MVC
(x) Observer
( ) Singleton
( ) Waterfall

## Lesson Summary

### What to remember

- **Functions**, **classes** (data + behaviour, `__init__`, `self`) and **modules/packages** give reuse, readability, testability and namespaces.
- **MVC**: model (data), view (display), controller (input and logic between them).
- **Observer**: a subject notifies its subscribed observers of changes: the idea behind events and webhooks.

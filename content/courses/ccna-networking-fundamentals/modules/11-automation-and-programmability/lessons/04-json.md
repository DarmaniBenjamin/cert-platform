---
key: 11.4
title: Reading JSON
description: The JSON data format that APIs use: objects, arrays, key-value pairs and value types, with practice reading real device data.
lab: none
labTasks: all
objectives: 6.7
---

## Why JSON?

### Data that people and programs can both read

When a REST API returns data, it needs a format both sides understand. The most common is **JSON (JavaScript Object Notation)**. It's plain text, easy for people to read, and every programming language can turn it into its own data structures. You'll also meet **XML** (used by NETCONF) and **YAML** (used by Ansible), but the CCNA asks you to recognise the parts of JSON.

## The Building Blocks

### Key-value pairs

The basic unit is a **key-value pair**: a key in **double quotes**, a colon, then a value:

```cli
"hostname": "R1"
```

### Value types

A value can be one of six types:

- **String**: text in double quotes, `"GigabitEthernet0/1"`.
- **Number**: no quotes, `1500` or `3.5`.
- **Boolean**: `true` or `false`, lowercase, no quotes.
- **Null**: `null`, meaning no value.
- **Object**: a set of key-value pairs in **curly braces** `{ }`.
- **Array**: an ordered list of values in **square brackets** `[ ]`.

? [l114-brackets] Which brackets surround a JSON array? = square brackets | square | []

? [l114-object] Which brackets surround a JSON object?
(x) Curly braces { }
( ) Square brackets [ ]
( ) Parentheses ( )
( ) Angle brackets < >

### Objects and arrays

An **object** groups related key-value pairs, separated by **commas**. Keys inside one object should be unique:

```cli
{
  "name": "GigabitEthernet0/1",
  "enabled": true,
  "mtu": 1500,
  "description": null
}
```

An **array** is a list. The items are separated by commas and keep their order:

```cli
["10.0.0.1", "10.0.0.2", "10.0.0.3"]
```

Objects and arrays can be **nested** inside each other as deep as needed. That's how JSON describes real devices.

![A JSON document with keys, strings, numbers, booleans, an array and objects labelled](media/ccna-json.svg)

? [l114-bool] Which of these is a valid JSON boolean value?
( ) "true"
(x) true
( ) True
( ) yes

## Reading Real Data

### A device's interfaces

Here's what an API might return for a router:

```cli
{
  "hostname": "R1",
  "model": "ISR4331",
  "uptime_days": 42,
  "interfaces": [
    {
      "name": "GigabitEthernet0/0",
      "ipv4": "192.168.10.1",
      "enabled": true
    },
    {
      "name": "GigabitEthernet0/1",
      "ipv4": null,
      "enabled": false
    }
  ]
}
```

How to read it:

- The whole thing is **one object** (it starts with `{`).
- It has **four keys**: `hostname`, `model`, `uptime_days` and `interfaces`.
- `uptime_days` is a **number**; `hostname` and `model` are **strings**.
- `interfaces` is an **array** containing **two objects**, one per interface.
- The second interface has no address (`null`) and is shut down (`false`).

? [l114-count] In the example, how many objects are inside the interfaces array? = 2 | two

? [l114-type] In the example, what JSON type is the value of "uptime_days"?
( ) String
(x) Number
( ) Boolean
( ) Array

? [l114-null] What value shows that GigabitEthernet0/1 has no IPv4 address? = null

### Spotting broken JSON

A program will refuse JSON with a single mistake in it. The usual errors:

- Keys or strings in **single** quotes (`'R1'`): JSON only allows double quotes.
- A **missing comma** between two pairs, or an **extra comma** after the last one.
- Brackets that don't match: an object opened with `{` must close with `}`.
- `True` or `NULL` with capitals.

Find the mistakes:

```cli
{
  "hostname": 'SW1',
  "vlans": [10, 20, 30,],
  "stp_enabled": True
}
```

```correction Show the answer
"hostname": 'SW1'      single quotes: must be "SW1"
[10, 20, 30,]          extra comma after the last item
"stp_enabled": True    booleans are lowercase: true
```

## JSON, XML and YAML

### Quick comparison

- **JSON**: braces and brackets, double quotes. Used by most REST APIs.
- **XML**: opening and closing tags (`<hostname>R1</hostname>`), like HTML. Used by NETCONF and older APIs.
- **YAML**: uses **indentation** and dashes instead of brackets; very readable. Used for Ansible playbooks.

? [l114-yaml] Which data format uses indentation instead of brackets and is used by Ansible? = yaml

## Lesson Summary

### What to remember

- JSON is built from **key-value pairs**; keys are always in **double quotes**.
- Value types: string, number, boolean (`true`/`false`), `null`, **object** `{ }`, **array** `[ ]`.
- Pairs and array items are separated by commas; no trailing comma.
- Objects and arrays nest to describe real devices; read from the outside in.
- XML uses tags (NETCONF); YAML uses indentation (Ansible).

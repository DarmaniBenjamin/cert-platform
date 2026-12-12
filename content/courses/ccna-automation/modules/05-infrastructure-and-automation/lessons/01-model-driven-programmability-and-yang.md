---
key: 5.1
title: Model-Driven Programmability and YANG
description: Why data models beat screen-scraping, controller-level versus device-level management, and how to read a YANG model - containers, lists, leaves, types and keys - and map it to the JSON or XML an API returns.
objectives: 5.1, 5.2, 5.11, 3.8
---

## Why Models

### Screen-scraping versus structured data

Parsing `show` output works until the output format changes between releases, a column moves, or a value contains a space. **Model-driven programmability** replaces that with a **data model** that defines exactly what data exists, its types and its structure. Devices expose the model through **NETCONF**, **RESTCONF** or **gNMI**, and every tool speaks the same structure.

The value for infrastructure automation:

- **Structured, typed data**: no parsing; the device validates values against the model.
- **Vendor-neutral** standard models (IETF, OpenConfig) alongside **native** models (Cisco-IOS-XE-native).
- **Transactions**: NETCONF can apply a whole change or none of it, and validate before committing.
- **Telemetry**: the same models drive streaming telemetry.

## Controller-Level and Device-Level Management

### Two places to automate

| | Device-level | Controller-level |
|---|---|---|
| You talk to | Each device's own API (NETCONF, RESTCONF, NX-API) | One controller (Catalyst Center, APIC, vManage, Meraki) |
| Scale | Script loops over every device | One API call can configure hundreds of devices |
| View | One device at a time | Whole network, topology, assurance |
| Abstraction | Low: you configure exact features | High: you express **intent** (policy), the controller works out device config |
| Dependency | None beyond the device | The controller must be available and supported |

? [a51-controller] An engineer wants one API call to apply a policy across 300 campus switches and see network-wide health. Device-level or controller-level? = controller-level | controller level | controller

## Reading YANG

### Containers, lists and leaves

**YANG** is the language data models are written in. The structure maps directly onto JSON and XML:

```text
module ietf-interfaces {
  container interfaces {                  // a group: becomes a JSON object
    list interface {                      // many entries: becomes a JSON array
      key "name";                         // what identifies each entry
      leaf name        { type string; }   // a single value
      leaf description { type string; }
      leaf enabled     { type boolean; default "true"; }
      leaf type        { type identityref { base interface-type; } mandatory true; }
    }
  }
}
```

| YANG | Meaning | JSON | XML |
|---|---|---|---|
| `container` | A group of nodes, appears once | `{ }` | `<interfaces>...</interfaces>` |
| `list` + `key` | Repeating entries identified by a key | `[ { }, { } ]` | repeated `<interface>` elements |
| `leaf` | One value with a type | `"name": "Gi1"` | `<name>Gi1</name>` |
| `leaf-list` | A list of single values | `[10, 20]` | repeated elements |
| `config false` | Operational (read-only) state | | |

`pyang -f tree` prints a model as a tree, the quickest way to read one:

```text
module: ietf-interfaces
  +--rw interfaces
     +--rw interface* [name]
        +--rw name           string
        +--rw description?   string
        +--rw enabled?       boolean
        +--rw type           identityref
```

`rw` is configuration, `ro` is read-only state, `*` marks a list (with its key in brackets), and `?` an optional leaf.

? [a51-list] In a YANG tree, what does the * after interface* mean? = list | it is a list | a list

? [a51-key] In the ietf-interfaces model, which leaf is the list key that identifies each interface? = name

? [a51-ro] In pyang tree output, what does ro mean?
( ) Required option
(x) Read-only operational state
( ) A routing object
( ) Removed in this version

## Lesson Summary

### What to remember

- **Model-driven**: typed, structured data defined by a model, validated by the device, vendor-neutral standards plus native models, transactions, telemetry.
- **Device-level** (each device's API) vs **controller-level** (one API, network-wide intent, needs the controller).
- **YANG**: `container` (object), `list` with `key` (array), `leaf` (value), `leaf-list`; `config false` = state. Tree view: `rw`/`ro`, `*` list, `?` optional.

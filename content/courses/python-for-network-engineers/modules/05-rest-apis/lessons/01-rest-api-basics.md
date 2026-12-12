---
key: 5.1
title: How REST APIs Work
description: What an API is, the parts of an HTTP request - URL, method, headers and body - the methods that map to read, create, change and delete, the status codes that tell you what happened, and where RESTCONF fits.
objectives: 5.1
---

## Talking to Software Instead of a Screen

### Why APIs

SSH and show commands were built for people. A script that reads them has to parse columns and hope the format never changes. An **API** (application programming interface) is built for programs: you ask for data and get it back as structured JSON, with every value named.

Most network APIs are **REST APIs**, which use **HTTP**, the same protocol as web pages, usually over **HTTPS**. Controllers (Catalyst Center, Meraki), firewalls, cloud platforms and modern IOS XE devices all offer one. On IOS XE, the REST API for device configuration is **RESTCONF**, which uses standard **YANG** data models, such as `ietf-interfaces` for interfaces.

## Anatomy of a Request

### Four parts

Every request has:

- A **URL**: where to send it. `https://10.0.0.2/restconf/data/ietf-interfaces:interfaces`
- A **method**: what to do.
- **Headers**: extra information, such as the data format (`Accept: application/yang-data+json`) and credentials (`Authorization`).
- A **body** (for some methods): the data you're sending, usually JSON.

| Method | Action | CRUD |
|---|---|---|
| GET | Read data | Read |
| POST | Create something new | Create |
| PUT | Replace a resource completely | Update |
| PATCH | Change part of a resource | Update |
| DELETE | Remove it | Delete |

**CRUD** (create, read, update, delete) is the shorthand for the four things you can do to data.

? [p51-get] Which HTTP method reads data without changing anything? = get

? [p51-patch] You want to change only an interface's description and leave everything else as it is. Which method fits best?
( ) GET
( ) DELETE
(x) PATCH
( ) POST

## Status Codes

### What happened

Every response starts with a three-digit **status code**:

| Code | Meaning | Typical cause |
|---|---|---|
| 200 OK | Success, with data in the body | A GET that worked |
| 201 Created | Something new was created | A POST that worked |
| 204 No Content | Success, nothing to return | A PATCH, PUT or DELETE that worked |
| 400 Bad Request | The request was malformed | Wrong JSON, wrong value |
| 401 Unauthorized | No credentials, or wrong ones | Bad username or password |
| 403 Forbidden | Logged in, but not allowed | Not enough privilege |
| 404 Not Found | Nothing at that URL | A typo in the path or interface name |
| 500 Internal Server Error | The server failed | A problem on the device |

The first digit is the quick read: **2xx** success, **4xx** your mistake, **5xx** the server's.

? [p51-401] An API returns 401. What's the most likely problem? = authentication | credentials | wrong password | bad credentials | wrong username or password

? [p51-204] A PATCH returns 204 No Content. Did it work?
(x) Yes: 2xx means success, and there's simply nothing to send back
( ) No: there was no content to change
( ) Only partly
( ) No: 204 means the server timed out

## Lesson Summary

### What to remember

- A **REST API** lets programs read and change data over **HTTP(S)** using JSON; **RESTCONF** is the REST API for IOS XE configuration, built on **YANG** models.
- A request has a **URL**, a **method**, **headers** and sometimes a **body**.
- **GET** read, **POST** create, **PUT** replace, **PATCH** change part, **DELETE** remove (CRUD).
- Status codes: **2xx** success (200, 201, 204), **4xx** client error (400, 401, 403, 404), **5xx** server error.

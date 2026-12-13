---
key: 11.3
title: REST APIs
description: What makes an API RESTful, how CRUD maps to HTTP verbs, reading status codes, and the ways an API checks who you are.
lab: none
labTasks: all
objectives: 6.5
---

## What Is an API?

### A front door for programs

An **API (application programming interface)** is a way for one program to ask another for data or to do something. The CLI is designed for people: output is formatted to be read by eyes, and a script that "scrapes" it breaks as soon as the format changes. An API is designed for programs: you send a structured request and get structured data back.

Controllers such as Catalyst Center, cloud dashboards such as Meraki, and modern IOS XE devices (with RESTCONF) all offer **REST APIs**.

? [l113-why] Why are APIs better than screen-scraping CLI output for automation?
( ) They are faster to type by hand
(x) They return structured data that programs can read reliably
( ) They don't need a network connection
( ) They only work on Cisco devices

## What Makes an API RESTful

### The characteristics the exam asks about

**REST (Representational State Transfer)** is a style of API that runs over **HTTP/HTTPS**. Its main characteristics:

- **Client-server**: the client (your script) and the server (the controller) are separate and only talk through the API.
- **Stateless**: every request contains everything the server needs (including authentication). The server doesn't remember previous requests.
- **Cacheable**: responses say whether they can be cached, which reduces load.
- **Uniform interface with resources**: everything is a **resource** identified by a **URI**, such as `https://dnac.example.com/dna/intent/api/v1/network-device`.

? [l113-stateless] What does "stateless" mean for a REST API?
(x) Each request carries everything needed; the server keeps no session memory
( ) The API never changes the state of a device
( ) The API only works on devices with no state, such as hubs
( ) The client must remember every response

### The anatomy of a request

- **URI**: which resource, for example `/api/v1/network-device/42`.
- **HTTP method (verb)**: what to do with it.
- **Headers**: extra information, such as `Content-Type: application/json`, `Accept: application/json` and authentication.
- **Body (payload)**: the data you send when creating or changing something, usually **JSON**.

![A REST request and response, CRUD mapped to HTTP verbs, and response code classes](media/ccna-rest-api.svg)

## CRUD and HTTP Verbs

### Four things you can do to data

Nearly everything an API does is one of four actions, known as **CRUD**, and each maps to an HTTP verb:

- **Create** → **POST** (create a new resource, such as a new VLAN).
- **Read** → **GET** (retrieve data, such as the list of devices).
- **Update** → **PUT** (replace the whole resource) or **PATCH** (change part of it).
- **Delete** → **DELETE**.

```cli
GET    /api/v1/network-device         list all devices
GET    /api/v1/network-device/42      one device
POST   /api/v1/vlans                  create a VLAN (JSON body)
PATCH  /api/v1/vlans/30               rename VLAN 30
DELETE /api/v1/vlans/30               remove VLAN 30
```

? [l113-get] Which HTTP verb reads data from a REST API? = get

? [l113-create] Which HTTP verb normally creates a new resource?
( ) GET
(x) POST
( ) DELETE
( ) HEAD

? [l113-crud] What does the U in CRUD stand for? = update

## Response Codes

### Reading the answer

Every response has a **status code**. The first digit tells you the class:

- **2xx success**: **200 OK** (request worked), **201 Created** (new resource made), **204 No Content** (worked, nothing to return).
- **3xx redirection**: the resource is somewhere else.
- **4xx client error**, your request was wrong: **400 Bad Request** (malformed), **401 Unauthorized** (not authenticated), **403 Forbidden** (authenticated but not allowed), **404 Not Found**.
- **5xx server error**: the server failed, for example **500 Internal Server Error** or **503 Service Unavailable**.

? [l113-401] A script forgot to send its token and got an error. Which code is most likely? = 401

? [l113-4xx] What does a 4xx status code mean?
( ) The request worked
(x) The client's request had a problem
( ) The server crashed
( ) The resource moved

## Authentication

### Proving who you are to an API

Because REST is stateless, every request must prove who it is. Common methods:

- **Basic authentication**: username and password, Base64-encoded in the `Authorization` header. Only safe over HTTPS, because Base64 isn't encryption.
- **Bearer token**: you sign in once (often with basic auth) and get a **token**, then send `Authorization: Bearer <token>` (or a custom header, such as Catalyst Center's `X-Auth-Token`) with each request. Tokens expire.
- **API key**: a long secret string issued for an application, sent in a header. Meraki uses this.
- **OAuth**: lets a user grant an application limited access without giving it their password; the app receives a token.

> Note: Always use HTTPS for API calls. Basic auth and tokens sent over plain HTTP can be read by anyone on the path.

? [l113-basic] Why must basic authentication only be used over HTTPS?
( ) Basic authentication needs port 443
(x) Base64 is encoding, not encryption, so the password could be read
( ) HTTP doesn't support headers
( ) Basic authentication is a type of OAuth

## Lesson Summary

### What to remember

- REST APIs run over HTTP(S): client-server, **stateless**, cacheable, resources named by **URIs**.
- A request has a URI, a verb, headers and an optional JSON body.
- **CRUD**: Create = POST, Read = GET, Update = PUT/PATCH, Delete = DELETE.
- Status codes: **2xx** success (200, 201, 204), **4xx** client error (400, 401, 403, 404), **5xx** server error.
- Authentication: basic (HTTPS only), bearer tokens, API keys, OAuth.

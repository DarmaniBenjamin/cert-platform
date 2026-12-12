---
key: 2.2
title: API Authentication, Styles and Constraints
description: Basic authentication, API keys and custom tokens; REST versus RPC and synchronous versus asynchronous APIs; and the constraints that shape how you consume an API - rate limits, pagination and payload limits.
objectives: 2.3, 2.7, 2.8
---

## Authentication

### Three mechanisms

- **Basic authentication**: username and password, Base64-encoded in the `Authorization: Basic <base64>` header on **every** request. Base64 is encoding, not encryption, so it must only be used over **HTTPS**.
- **API key**: a long secret string issued by the service, sent in a header (`X-API-Key: ...`, Meraki's `X-Cisco-Meraki-API-Key` or `Authorization: Bearer ...`) or sometimes a query parameter. It identifies the application or user; keys can be revoked.
- **Custom token** (bearer token): you authenticate once, usually with basic auth, and get a **token** that you send on later requests until it expires. Catalyst Center works this way: `POST /dna/system/api/v1/auth/token` with basic auth returns a token used in the `X-Auth-Token` header. **OAuth 2.0** is the standard framework for issuing access tokens, often on a user's behalf.

```python What basic auth really sends
#! expect: bmV0YWRtaW46UGFzc3BhdGgxMjMh
import base64

credentials = "netadmin:Passpath123!"
encoded = base64.b64encode(credentials.encode()).decode()
print("Authorization: Basic " + encoded)
print("Decodes back to:", base64.b64decode(encoded).decode())
```

Anyone who captures that header has the password, which is why basic auth needs HTTPS.

? [a22-base64] Is Base64 in basic authentication a form of encryption? = no

? [a22-token] Catalyst Center returns a token after a POST to its auth endpoint. In which header do later requests send it? = x-auth-token

## API Styles

### REST and RPC

- **REST** (Representational State Transfer): resources identified by URLs, acted on with HTTP methods (GET a device, PATCH an interface). **Stateless**: every request carries everything needed, including authentication. Responses can be cached. Uniform interface.
- **RPC** (Remote Procedure Call): you call a named **procedure** with parameters, as if it were a local function. **NETCONF**, XML-RPC, JSON-RPC and gRPC are RPC-style; NX-API also offers JSON-RPC.

### Synchronous and asynchronous

- **Synchronous**: the client waits for the result in the same response (most GETs).
- **Asynchronous**: the server accepts the request (**202 Accepted**) and does the work later; the client **polls** a task URL or receives a **callback**/webhook when done. Long jobs, such as deploying configuration to 200 devices, are asynchronous.

? [a22-stateless] What does it mean that REST is stateless?
(x) Each request contains everything the server needs; the server keeps no session between requests
( ) The server never stores any data
( ) Responses can't be cached
( ) Only GET requests are allowed

## Constraints

### What the API allows

- **Rate limiting**: a maximum number of requests per period (Meraki: about 10 per second per organization). Exceeding it returns **429**; respect `Retry-After` and back off.
- **Pagination**: large results come in **pages** (`offset`/`limit`, a `page` token, or a `Link: <...>; rel=next` header). Loop until there are no more pages.
- **Payload limits**: maximum request or response sizes, maximum items per request.
- **Timeouts** and **API versioning**: old versions get deprecated; pin the version in the path (`/api/v1/`).

```python Paging through results
pages = {1: ["R1", "R2"], 2: ["SW1", "SW2"], 3: ["SW3"]}   # a pretend API, two items per page

def get_page(n):
    return {"items": pages.get(n, []), "next": n + 1 if n + 1 in pages else None}

devices, page = [], 1
while page:
    result = get_page(page)
    devices += result["items"]
    page = result["next"]
print(len(devices), "devices:", devices)
```

? [a22-paginate] An API returns 100 devices per request and the organization has 340. How many requests does a script need to get them all? = 4 | four

## Lesson Summary

### What to remember

- **Basic auth**: Base64 user:password, HTTPS only. **API key**: a revocable secret in a header. **Token**: authenticate once, send the token (Catalyst Center `X-Auth-Token`); OAuth 2.0 issues tokens.
- **REST**: resources + HTTP methods, stateless, cacheable. **RPC**: call named procedures (NETCONF, gRPC, JSON-RPC).
- **Synchronous** waits for the result; **asynchronous** returns 202 and you poll or get a callback.
- Constraints: **rate limits** (429, back off), **pagination**, payload limits, versions.

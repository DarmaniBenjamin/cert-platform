---
key: 2.1
title: REST Requests and Responses
description: Build a REST request from API documentation - method, URL with path and query parameters, headers and body - and read every part of the response, including the status codes the exam expects you to know.
objectives: 2.1, 2.4, 2.6
---

## Building a Request

### From the documentation

API documentation tells you, for each operation, the **method**, the **path**, the **parameters**, the **headers** and the **body**. A typical entry:

```text
GET /api/v1/network-device
  Query parameters:  family (string), offset (int), limit (int, max 500)
  Headers:           X-Auth-Token: <token>   Accept: application/json
  Response 200:      { "response": [ { "hostname": ..., "managementIpAddress": ... } ], "version": "1.0" }
```

Put it together into a full URL:

```text
https://sandboxdnac.cisco.com/api/v1/network-device?family=Switches%20and%20Hubs&limit=10
\___/   \__________________/ \____________________/ \______________________________________/
scheme          host                  path                        query string
```

- **Path parameters** are part of the path: `/network-device/{id}`.
- **Query parameters** follow `?`, joined with `&`, URL-encoded (a space becomes `%20`).
- **Headers** carry metadata: `Content-Type` (format of the body you send), `Accept` (format you want back), and authentication.
- The **body** carries data for POST, PUT and PATCH.

| Method | Purpose | Body? | Safe / idempotent |
|---|---|---|---|
| GET | Read | No | Safe, idempotent |
| POST | Create | Yes | Neither |
| PUT | Replace | Yes | Idempotent |
| PATCH | Partial update | Yes | Not necessarily |
| DELETE | Remove | Usually no | Idempotent |

? [a21-query] In https://api.example.com/devices?limit=10, what is limit=10? = query parameter | a query parameter | query string | a query string parameter

## Reading a Response

### Status, headers, body

Every response has three parts: the **status line** (code and reason), **headers** (such as `Content-Type`, `Content-Length`, `Location` for a newly created resource, rate-limit headers) and the **body**.

```python The three parts of a response
#! lab: auto-branch
#! expect: application/yang-data+json
import requests

r = requests.get("https://10.0.0.1/restconf/data/Cisco-IOS-XE-native:native/hostname",
                 auth=("netadmin", "Passpath123!"), headers={"Accept": "application/yang-data+json"}, verify=False)
print("Status: ", r.status_code, r.reason)
print("Headers:", r.headers)
print("Body:   ", r.json())
```

### The status codes to know

| Code | Meaning |
|---|---|
| **200** OK | Success, body has the result |
| **201** Created | A POST created a resource (often with a `Location` header) |
| **202** Accepted | Request accepted, processing continues **asynchronously** |
| **204** No Content | Success, no body |
| **301 / 302** | Moved: follow the `Location` header |
| **400** Bad Request | Malformed request or invalid data |
| **401** Unauthorized | Missing or invalid **authentication** |
| **403** Forbidden | Authenticated but **not allowed** |
| **404** Not Found | Wrong path or resource doesn't exist |
| **405** Method Not Allowed | That method isn't supported on this path |
| **409** Conflict | Clashes with the current state, e.g. creating something that exists |
| **415** Unsupported Media Type | Wrong `Content-Type` for the body |
| **429** Too Many Requests | **Rate limit** hit: slow down, check `Retry-After` |
| **500 / 502 / 503 / 504** | Server-side errors: internal error, bad gateway, unavailable, gateway timeout |

? [a21-202] A Catalyst Center API returns 202 with a task ID. What does that mean?
( ) The request failed and should be retried
(x) The request was accepted and will be processed asynchronously
( ) The resource was deleted
( ) Authentication is required

? [a21-429] Which status code means you've hit the API's rate limit? = 429

? [a21-415] A POST with a JSON body returns 415 Unsupported Media Type. What is the most likely fix?
( ) Use a different password
(x) Set the Content-Type header to the format the API expects, such as application/json
( ) Retry after the Retry-After time
( ) Change the URL's API version

## Lesson Summary

### What to remember

- A request: **method**, **URL** (scheme, host, path, path parameters, query string), **headers** (`Content-Type`, `Accept`, auth), **body**.
- A response: **status code**, **headers**, **body**.
- Know 200, 201, 202, 204, 400, 401, 403, 404, 405, 409, 415, 429 and 5xx.

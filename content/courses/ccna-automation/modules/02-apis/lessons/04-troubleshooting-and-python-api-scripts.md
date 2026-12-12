---
key: 2.4
title: Troubleshooting API Calls and Writing requests Scripts
description: Diagnose failed API calls from the status code, the request and the documentation, then write complete Python requests scripts that authenticate, check responses and handle errors.
objectives: 2.5, 2.9
---

## A Method for Failed Calls

### Let the status code point the way

| Code | Check |
|---|---|
| 400 | The body: valid JSON? Required fields? Correct types and values? Compare with the documented schema |
| 401 | Credentials or token: missing, mistyped, expired? Right header name (`X-Auth-Token` vs `Authorization`)? |
| 403 | The account's **role** or permissions; the API may need to be enabled for that organization |
| 404 | The path: typo, wrong API version, wrong ID, unencoded `/` in a name |
| 405 | The method: POST where the docs say PUT? |
| 415 | `Content-Type` header missing or wrong |
| 429 | Too many requests: wait for `Retry-After`, add back-off |
| 5xx | The server: retry later; check the platform's status page |

No status code at all (a connection error or timeout) means the request never got an HTTP answer: check DNS, routing, firewalls, proxies, the port, and certificates (an SSL error with self-signed certificates).

```python Diagnose three failing calls
#! lab: auto-branch
#! expect: 404
#! expect: 401
import requests

base = "https://10.0.0.1/restconf/data"
good = ("netadmin", "Passpath123!")
h = {"Accept": "application/yang-data+json"}

tests = {
    "typo in path": (f"{base}/ietf-interface:interfaces", good),
    "wrong password": (f"{base}/ietf-interfaces:interfaces", ("netadmin", "password")),
    "correct": (f"{base}/ietf-interfaces:interfaces", good),
}
for label, (url, auth) in tests.items():
    r = requests.get(url, auth=auth, headers=h, verify=False)
    detail = "" if r.ok else r.json()["errors"]["error"][0]["error-message"]
    print(f"{label:<15} {r.status_code} {r.reason:<13} {detail}")
```

? [a24-404] A GET to /api/v1/network-devices returns 404, but the documentation lists /api/v1/network-device. What is the fix?
(x) Correct the path to match the documentation
( ) Get a new token
( ) Change the method to POST
( ) Add a Content-Type header

## A Complete Script

### Authenticate, call, check, handle

A production-quality API script:

- Keeps the base URL and credentials in variables (credentials from the **environment** in real use).
- Uses a `requests.Session()` or shared headers so authentication is set once.
- Sets a **timeout** on every call.
- Checks the status with `raise_for_status()` and catches `requests.exceptions.RequestException`.

```python A reusable API helper
#! lab: auto-branch
#! expect: 4 interfaces, 3 enabled
import requests

BASE = "https://10.0.0.2/restconf/data"
AUTH = ("netadmin", "Passpath123!")
HEADERS = {"Accept": "application/yang-data+json", "Content-Type": "application/yang-data+json"}


def api(method, path, body=None):
    response = requests.request(method, f"{BASE}/{path}", json=body, auth=AUTH, headers=HEADERS, verify=False, timeout=10)
    response.raise_for_status()
    return response.json() if response.text else None


try:
    interfaces = api("GET", "ietf-interfaces:interfaces")["ietf-interfaces:interfaces"]["interface"]
    enabled = [i for i in interfaces if i["enabled"]]
    print(f"{len(interfaces)} interfaces, {len(enabled)} enabled")
    api("PATCH", "ietf-interfaces:interfaces/interface=Loopback0", {"ietf-interfaces:interface": {"name": "Loopback0", "description": "ROUTER-ID"}})
    print("Loopback0:", api("GET", "ietf-interfaces:interfaces/interface=Loopback0")["ietf-interfaces:interface"]["description"])
except requests.exceptions.HTTPError as error:
    print("API error:", error)
except requests.exceptions.RequestException as error:
    print("Couldn't reach the API:", error)
```

? [a24-raise] Which requests method raises an exception when the status code is 4xx or 5xx? = raise_for_status | raise_for_status() | response.raise_for_status()

## Lesson Summary

### What to remember

- Read the **status code**, then compare the **request** with the **documentation**: path, method, headers, body, credentials.
- No HTTP response at all: DNS, routing, firewall, proxy, port or certificate problem.
- Good scripts: variables for base URL and credentials, timeouts, `raise_for_status()`, and `try`/`except` for `requests.exceptions`.

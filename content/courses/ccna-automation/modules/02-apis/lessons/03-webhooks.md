---
key: 2.3
title: Webhooks
description: How webhooks reverse the direction of an API call so a platform tells you when something happens, how to register and secure one, and the usage patterns the exam describes.
objectives: 2.2
---

## Polling or Being Told

### The problem with polling

To notice an alert with an ordinary API, a script **polls**: it asks every minute "anything new?". Most answers are "no", each one costs a request against the rate limit, and an event can wait up to a minute to be noticed.

A **webhook** turns that around. You register a **URL** of your own with the platform; when the event happens, the **platform sends an HTTP POST** to your URL with the details in a JSON body. It's sometimes called a **reverse API** or HTTP callback, and it's the Observer pattern over HTTP.

```walkthrough A Meraki alert delivered by webhook
devices: AP | MERAKI | RECEIVER | CHAT
---
at: AP > MERAKI
title: An access point goes offline
Event: AP Q2XX-1234 stopped checking in
text: The Meraki cloud notices the device is unreachable and matches an alert you configured.
---
at: MERAKI > RECEIVER
title: Meraki POSTs to your registered URL
HTTP: POST https://hooks.example.com/meraki
Body: {"alertType": "APs went down", "deviceName": "AP-LOBBY", "sharedSecret": "..."}
text: Your receiver (a small web app, a serverless function, or an automation platform) must be reachable from the internet over HTTPS.
---
at: RECEIVER
title: The receiver checks and acknowledges
Check: shared secret / signature matches
HTTP: 200 OK
text: It verifies the request really came from Meraki, replies quickly with 2xx, and does the slow work afterwards.
---
at: RECEIVER > CHAT
title: It acts on the event
Action: post a message to the NOC Webex space and open a ticket
text: No polling, no delay: the alert arrives seconds after the event.
```

? [a23-who] With a webhook, who sends the HTTP request when an event happens?
( ) Your script, by polling the platform
(x) The platform, by POSTing to the URL you registered
( ) The network device, by SNMP trap
( ) The user's browser

## Using Webhooks

### Register, receive, secure

1. **Register** the webhook: in the platform's dashboard or through its API (for example `POST /webhooks` in Webex with your `targetUrl`, the `resource` and `event` you care about).
2. **Run a receiver**: any HTTPS endpoint that accepts POSTs: a Flask app, a cloud function, a ChatOps bot, an automation tool.
3. **Secure it**: verify a **shared secret** or an **HMAC signature** header on every request, use HTTPS, and reject anything that doesn't match.
4. **Respond fast** with 2xx; platforms retry deliveries that fail or time out.

Typical uses: chat notifications (Webex bots), opening tickets from alerts, triggering a CI/CD pipeline when code is pushed to Git, and kicking off automation when a device joins the network.

```python The receiver's job, without the web server
#! expect: Posted to NOC
import json, hmac, hashlib

SECRET = b"shared-webhook-secret"
body = json.dumps({"alertType": "APs went down", "deviceName": "AP-LOBBY"}).encode()
signature = hmac.new(SECRET, body, hashlib.sha256).hexdigest()       # what the platform would send

def handle(request_body, request_signature):
    expected = hmac.new(SECRET, request_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, request_signature):
        return 401, "bad signature"
    event = json.loads(request_body)
    print(f"Posted to NOC: {event['deviceName']} - {event['alertType']}")
    return 200, "ok"

print(handle(body, signature))
print(handle(body, "forged"))
```

? [a23-secure] What should a webhook receiver check before trusting a request? = the shared secret | shared secret | signature | the signature | hmac signature

? [a23-reachable] Why does a webhook receiver need a reachable public URL?
(x) The platform initiates the connection to it when an event occurs
( ) It polls the platform every minute
( ) Webhooks only work over SSH
( ) The receiver must host the platform's API

## Lesson Summary

### What to remember

- A **webhook** is an HTTP **POST from the platform to your URL** when an event occurs: no polling, near-real-time, fewer API calls.
- Register it (dashboard or API), run an HTTPS **receiver**, verify a **shared secret/HMAC**, answer **2xx** quickly.
- Uses: chat alerts, tickets, CI/CD triggers, event-driven automation.

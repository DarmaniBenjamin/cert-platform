---
key: 9.5
title: Quality of Service
description: Why voice and video need QoS, and the tools that provide it: classification and marking, queuing, policing and shaping, and congestion avoidance.
lab: none
labTasks: all
objectives: 4.7
---

## Why QoS?

### When links get busy

A link can only send one frame at a time. When more traffic arrives than an interface can send, packets wait in a **queue**, and if the queue fills, they are **dropped**. A file download doesn't care: TCP resends the lost data. A phone call does care. Four things affect quality:

- **Bandwidth**: how much data the link can carry.
- **Delay (latency)**: how long a packet takes end to end. Voice should be under about 150 ms one way.
- **Jitter**: variation in delay. Voice should stay under about 30 ms.
- **Loss**: packets dropped. Voice should lose under about 1%.

**QoS (Quality of Service)** decides which traffic goes first when there isn't room for everything. It doesn't create bandwidth; it shares the congestion fairly according to business priorities.

? [l95-jitter] What is the variation in delay between packets called? = jitter

? [l95-what] What does QoS do on a congested link?
( ) Adds bandwidth to the link
(x) Gives priority to chosen traffic types
( ) Encrypts voice traffic
( ) Stops TCP from retransmitting

## Classification and Marking

### Deciding what traffic is

**Classification** identifies traffic, for example by ACL, by port number, or by deep inspection with **NBAR** (Network-Based Application Recognition), the Cisco tool that recognises applications by looking inside the packets. **Marking** writes the result into the packet so that every later device can trust it without classifying again. Mark as close to the source as possible.

The point where the network starts trusting the marks is called the **trust boundary**. It is usually the IP phone or the access switch port: marks arriving from beyond it (for example from a user's PC) are not trusted and are re-marked.

Two fields carry marks:

- **CoS (Class of Service)**: 3 bits in the **802.1Q** tag of an Ethernet frame (values 0 to 7). It exists only on trunk links and is lost when a router removes the tag.
- **DSCP (Differentiated Services Code Point)**: 6 bits in the **IPv4 ToS / IPv6 Traffic Class** byte (values 0 to 63). It stays with the packet end to end.

Common DSCP values:

- **EF (Expedited Forwarding)** (DSCP 46): voice
- **AF41** (DSCP 34): interactive video
- **AF31** (DSCP 26): call signalling, important data
- **CS0 / Default** (DSCP 0): best effort

**AF** (Assured Forwarding) classes are written AFxy: x is the class (1 to 4, higher is better) and y is the drop probability (1 to 3, higher is dropped first).

![QoS marking at the trust boundary and queuing by marking, with a priority queue for voice](media/ccna-qos.svg)

? [l95-ef] Which DSCP value is used for voice traffic? = 46 | ef

? [l95-dscp] Where is the DSCP marking carried?
( ) In the 802.1Q tag
(x) In the IP header
( ) In the TCP header
( ) In the Ethernet trailer

? [l95-boundary] What is the point where a network starts trusting QoS markings called? = trust boundary | the trust boundary | trust-boundary | qos trust boundary | a trust boundary

? [l95-nbar] Which Cisco tool classifies traffic by inspecting applications? = nbar | network-based application recognition | network based application recognition

## Queuing

### Who goes next

When an interface is congested, packets are sorted into queues by their marks, and a **scheduler** decides which queue to send from next.

- **FIFO**: one queue, first in first out; no priority at all.
- **CBWFQ (Class-Based Weighted Fair Queuing)**: each class gets a guaranteed share of the bandwidth, served round-robin.
- **LLQ (Low Latency Queuing)**: CBWFQ plus one **strict priority queue** that is always served first. Voice and video go here. The priority queue is **policed** to a limit so it can't starve everything else.

? [l95-llq] Which queuing method adds a strict priority queue for voice? = llq | low latency queuing

## Policing, Shaping and Congestion Avoidance

### Enforcing a rate

Both tools limit traffic to a configured rate, but handle the excess differently:

- **Policing**: drops (or re-marks) traffic above the rate. No added delay, but causes TCP retransmissions. Used by service providers on the way **in** to their network.
- **Shaping**: **buffers** excess traffic and sends it later, smoothing the rate. Adds delay, so it isn't good for voice. Used by customers on the way **out** so they don't exceed what the provider allows.

![Policing dropping traffic above the rate compared with shaping buffering it](media/ccna-police-shape.svg)

? [l95-shape] Which tool delays excess traffic in a buffer instead of dropping it?
( ) Policing
(x) Shaping
( ) Marking
( ) Classification

### Avoiding tail drop

When a queue is full, every new packet is dropped (**tail drop**). Many TCP sessions then slow down at the same moment and speed up together, wasting the link (**TCP global synchronization**). **WRED (Weighted Random Early Detection)** drops a few packets **before** the queue is full, choosing lower-priority marks first, so TCP senders slow down gradually.

? [l95-wred] Which tool randomly drops low-priority packets before a queue fills? = wred

## Lesson Summary

### What to remember

- Congestion causes delay, jitter and loss. Voice targets: under 150 ms delay, 30 ms jitter, 1% loss.
- **Classify and mark** near the source; trust starts at the **trust boundary**. CoS (802.1Q, 0–7) vs **DSCP** (IP header, 0–63). Voice = **EF 46**.
- **LLQ** = CBWFQ plus a policed strict priority queue for voice.
- **Policing** drops excess; **shaping** buffers it.
- **WRED** drops early and selectively to avoid tail drop and TCP global synchronization.

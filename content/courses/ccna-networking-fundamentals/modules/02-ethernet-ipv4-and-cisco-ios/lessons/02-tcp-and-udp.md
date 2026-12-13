---
key: 2.2
title: TCP and UDP
description: How the transport layer uses port numbers to reach the right application, and how reliable, connection-oriented TCP compares with fast, connectionless UDP.
lab: none
objectives: 1.5
---

## The Transport Layer

### Getting data to the right application

IP addresses get a packet to the right **host**. But one host runs many applications at once: a browser, an email client, a video call. The **transport layer** (Layer 4) delivers data to the right **application**, and it does that with **port numbers**.

Every TCP segment and UDP datagram carries two port numbers:

- The **destination port** identifies the service being contacted. Web servers listen on port **443** for HTTPS, for example.
- The **source port** is chosen by the client, usually a temporary high-numbered port, so replies come back to the right program.

An IP address combined with a port number, such as `192.168.1.10:51234`, is called a **socket**. A conversation is identified by the pair of sockets at each end.

Port numbers are 16 bits long, so they range from 0 to 65535:

- **0–1023**: well-known ports, used by common services.
- **1024–49151**: registered ports, used by specific applications.
- **49152–65535**: dynamic or ephemeral ports, which clients pick as source ports.

? [l22-port-purpose] What does the transport layer use to deliver data to the correct application on a host? = port numbers | ports | port number | port

? [l22-socket] What is the combination of an IP address and a port number called?
( ) A segment
(x) A socket
( ) A frame
( ) A session

## TCP: Reliable and Connection-Oriented

### The three-way handshake

**TCP (Transmission Control Protocol)** guarantees that data arrives complete and in order. Before any data is sent, the two hosts set up a connection with a **three-way handshake**:

- The client sends a segment with the **SYN** flag set: "I'd like to connect."
- The server replies with **SYN-ACK**: "Agreed, and I'd like to connect back."
- The client answers with **ACK**: "Confirmed."

The connection is now open. When the conversation ends, each side closes its direction with a **FIN** and an **ACK**, which takes four segments in total.

![TCP three-way handshake and acknowledged data compared with UDP datagrams sent without a handshake](media/ccna-tcp-udp.svg)

### How TCP makes delivery reliable

- **Sequence numbers** label every byte sent, so the receiver can put segments back in the correct order.
- **Acknowledgments** tell the sender what has arrived. Data that isn't acknowledged in time is **retransmitted**.
- **Windowing** (flow control) lets the receiver say how much data it can accept before the sender must wait for an acknowledgment, so a fast sender doesn't overwhelm a slow receiver.
- **Error detection** with a checksum lets the receiver discard corrupted segments, which are then resent.

All of this costs something: the TCP header is at least **20 bytes**, and the handshake and acknowledgments add delay and extra traffic.

? [l22-handshake-order] What is the correct order of the TCP three-way handshake?
( ) ACK, SYN, SYN-ACK
(x) SYN, SYN-ACK, ACK
( ) SYN, ACK, FIN
( ) SYN-ACK, SYN, ACK

? [l22-windowing] Which TCP feature stops a fast sender from overwhelming a slow receiver?
( ) Sequence numbers
( ) The three-way handshake
(x) Windowing
( ) The checksum

## UDP: Fast and Connectionless

### No handshake, no guarantees

**UDP (User Datagram Protocol)** simply sends each datagram and moves on. There is no handshake, no acknowledgment, no retransmission and no reordering. Its header is only **8 bytes**: source port, destination port, length and checksum.

That sounds worse, but it is exactly what some applications need:

- **Real-time voice and video**: a lost packet is better skipped than resent late. A retransmitted word arriving half a second later would only make a call worse.
- **Short request/response exchanges** such as **DNS** queries, where the application can simply ask again if no answer arrives.
- **Network services** such as **DHCP**, **TFTP**, **SNMP**, **NTP** and **syslog**, which keep their own simple rules or tolerate the occasional loss.

If an application needs reliability on top of UDP, the application itself must provide it.

? [l22-udp-header] How many bytes long is the UDP header? = 8 | 8 bytes | eight

? [l22-voice] Why does voice over IP normally use UDP rather than TCP?
( ) UDP encrypts the audio
(x) Retransmitting late audio is worse than skipping a lost packet
( ) TCP cannot carry audio
( ) UDP guarantees delivery

## Comparing TCP and UDP

### Side by side

- **Connection**: TCP is connection-oriented (handshake first); UDP is connectionless.
- **Reliability**: TCP acknowledges and retransmits; UDP does neither.
- **Ordering**: TCP reassembles data in order; UDP delivers datagrams as they arrive.
- **Flow control**: TCP uses windowing; UDP has none.
- **Overhead**: TCP header at least 20 bytes; UDP header 8 bytes.
- **Typical uses**: TCP for web, email, file transfer and remote management; UDP for voice, video, DNS queries and simple network services.

### Port numbers to know for the exam

- **20/21** TCP: FTP (data/control)
- **22** TCP: SSH
- **23** TCP: Telnet
- **25** TCP: SMTP (sending email)
- **53** UDP and TCP: DNS (queries normally UDP; large responses and zone transfers use TCP)
- **67/68** UDP: DHCP (server/client)
- **69** UDP: TFTP
- **80** TCP: HTTP
- **110** TCP: POP3
- **123** UDP: NTP
- **161/162** UDP: SNMP (queries/traps)
- **443** TCP: HTTPS
- **514** UDP: syslog

> Note: Learn these as pairs of service, port and protocol. Exam questions often describe an application and ask which port or transport protocol it uses.

? [l22-ssh-port] Which TCP port does SSH use? = 22

? [l22-dhcp-transport] Which transport protocol does DHCP use?
( ) TCP
(x) UDP
( ) Both, depending on the message
( ) Neither; it runs directly over Ethernet

```correction Check your answers: which protocol, and why?
HTTPS (port 443)   TCP  - web pages must arrive complete and in order
VoIP call audio    UDP  - late retransmissions are useless in real time
DNS query (53)     UDP  - short request; the client simply asks again
SSH (port 22)      TCP  - every keystroke and output byte must arrive
TFTP (port 69)     UDP  - simple file transfer with its own acknowledgments
```

## Lesson Summary

### What to remember

- The transport layer delivers data to the right **application** using **port numbers**; an IP address plus a port is a **socket**.
- **TCP** is connection-oriented and reliable: **three-way handshake (SYN, SYN-ACK, ACK)**, sequence numbers, acknowledgments, retransmission and **windowing**. Header: 20+ bytes.
- **UDP** is connectionless with no delivery guarantees, and is ideal for real-time traffic and simple queries. Header: 8 bytes.
- Know the common ports: **22 SSH, 23 Telnet, 53 DNS, 67/68 DHCP, 69 TFTP, 80 HTTP, 123 NTP, 161 SNMP, 443 HTTPS, 514 syslog**.

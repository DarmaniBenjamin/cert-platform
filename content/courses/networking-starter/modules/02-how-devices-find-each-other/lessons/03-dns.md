---
key: 2.3
title: DNS: Names Into Addresses
description: How typing a name like passpath.org turns into an IP address your computer can actually connect to.
objectives: 2.3
---

## The Internet's Phone Book

### Names for people, numbers for computers

People remember names like `passpath.org`; computers need IP addresses. **DNS** (Domain Name System) translates one into the other.

When you type a web address, your device first asks its **DNS server**: "What is the IP address of passpath.org?" The DNS server answers with the address, and only then does your browser connect to it. This lookup happens before almost everything you do online, which is why a DNS problem can make it look like "the internet is down" even when the network is fine.

DNS lookups normally use **UDP port 53**.

? [s23-what] What does DNS do?
( ) Gives a PC its IP address
(x) Translates names like passpath.org into IP addresses
( ) Finds the MAC address for an IP address
( ) Encrypts web traffic

? [s23-port] Which port number does DNS use? = 53 | port 53 | udp 53

### Where the DNS server comes from

A PC learns its DNS server's address the same way it learns its other settings: usually from **DHCP**, or typed in by hand. You can see it in `ipconfig /all` under **DNS Servers**. Many offices run their own DNS server; home routers usually pass questions on to the internet provider's, or to public ones such as `8.8.8.8` (Google) or `1.1.1.1` (Cloudflare).

### Checking a name yourself

On a real Windows PC, `nslookup` asks the DNS server directly:

```cli
C:\> nslookup passpath.org
Server:  dns.google
Address:  8.8.8.8

Non-authoritative answer:
Name:    passpath.org
Address:  203.0.113.25
```

(The address shown here is an example.) If `ping 8.8.8.8` works but `ping google.com` fails, the network is fine and **DNS** is the problem.

? [s23-diagnose] A PC can ping 8.8.8.8 but can't open any website by name. Which service is most likely failing?
( ) DHCP
( ) ARP
(x) DNS
( ) The switch

## How a Name Is Found

### From the top down

DNS is a hierarchy, read from right to left. For `www.passpath.org`:

- The **root** servers know where to find every top-level domain such as `.org`, `.com` or `.gd`.
- The `.org` servers know which servers are in charge of `passpath.org`.
- The `passpath.org` servers know the address of `www.passpath.org`.

Your DNS server does this legwork for you and remembers (**caches**) the answers for a while, so the next lookup is instant.

### Record types you'll meet

- An **A** record maps a name to an IPv4 address.
- An **AAAA** record maps a name to an IPv6 address.
- An **MX** record says which server receives email for a domain.
- A **CNAME** record makes one name an alias of another.

? [s23-a-record] Which DNS record type maps a name to an IPv4 address? = A | an A record | a record | A record

## Lesson Summary

### What to remember

- **DNS** turns names into IP addresses, normally over **UDP port 53**.
- A PC gets its DNS server from **DHCP** or by hand; `ipconfig /all` shows it.
- `nslookup` asks the DNS server directly. Ping by address works but by name fails? Suspect **DNS**.
- Names are looked up from the **root**, to the top-level domain, to the domain's own servers, and the answers are cached.
- **A** = IPv4 address, **AAAA** = IPv6 address, **MX** = mail server, **CNAME** = alias.

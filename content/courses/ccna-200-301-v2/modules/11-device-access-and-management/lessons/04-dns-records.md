---
key: 11.4
title: Diagnosing DNS Record Problems
description: How DNS resolves names, the record types that matter - A, AAAA, CNAME, MX, NS and PTR - and how to diagnose the record problems that break access to hosts, websites and email with nslookup.
lab: none
labTasks: all
objectives: 4.4
---

## How a Name Becomes an Address

### Resolution in four steps

Users type names; packets need addresses. When a PC opens `portal.example.com`:

1. It checks its own **cache** (and the hosts file).
2. It asks its configured **DNS server** (from DHCP or set by hand), usually over **UDP port 53**.
3. If that server doesn't know the answer, it asks the DNS hierarchy: a **root** server, then the **.com** servers, then the **authoritative** server for example.com, the one that holds the zone's records.
4. The answer is cached for its **TTL** and returned to the PC, which then connects to the address.

On a Cisco router, `ip domain-lookup` (on by default) makes it try to resolve any mistyped command as a hostname, which is why typos pause for a while. `ip name-server 8.8.8.8` sets the server it asks.

? [l114-port] Which transport and port do DNS queries normally use? = udp 53 | udp port 53 | 53

## The Records

### What each one does

| Record | Maps | Example |
|---|---|---|
| **A** | Name to IPv4 address | `portal.example.com. A 203.0.113.10` |
| **AAAA** | Name to IPv6 address | `portal.example.com. AAAA 2001:db8:10::10` |
| **CNAME** | Alias to another name | `www.example.com. CNAME portal.example.com.` |
| **MX** | Domain to its mail server, with a preference | `example.com. MX 10 mail.example.com.` |
| **NS** | Zone to its authoritative name servers | `example.com. NS ns1.example.com.` |
| **PTR** | IP address back to a name (reverse lookup) | `10.113.0.203.in-addr.arpa. PTR portal.example.com.` |

A few rules the exam likes: a **CNAME** points to a **name**, never directly to an address, and the name it points to needs its own A or AAAA record. An **MX** record also points to a name, and the **lowest** preference number is tried first. **PTR** records live in a special reverse zone and are used by tools like traceroute, logging systems and mail servers checking who's connecting.

? [l114-mx] Which record tells other mail servers where to deliver email for a domain? = mx | mx record

? [l114-ptr] Which record type is used for a reverse lookup, from an IP address to a name? = ptr | ptr record

## Diagnosing DNS Problems

### Name or network?

The first question is always: is it DNS, or is it the network? Ping the server by **address**. If that works but the **name** fails, the problem is DNS.

```cli
C:\> ping 203.0.113.10
Reply from 203.0.113.10: bytes=32 time=18ms TTL=56
C:\> ping portal.example.com
Ping request could not find host portal.example.com. Please check the name and try again.
```

Then ask DNS directly with **nslookup** (or `dig` on macOS and Linux), which shows which server answered and what it said:

```cli
C:\> nslookup portal.example.com
Server:  dns1.example.com
Address:  192.168.1.53

*** dns1.example.com can't find portal.example.com: Non-existent domain
```

### Common record problems

| Symptom | Likely record problem |
|---|---|
| Name doesn't resolve at all | No A/AAAA record, a typo in the name, or the client points at the wrong DNS server |
| Name resolves to the **old** server's address | Stale A record, or the old answer is still cached until its TTL expires (`ipconfig /flushdns`) |
| Works over IPv4 but fails for some clients | A wrong or unreachable **AAAA** record: dual-stack clients try IPv6 first |
| www works but the bare domain doesn't (or the reverse) | Missing A record or CNAME for one of the names |
| CNAME points at a name that doesn't exist | Broken alias: the target has no A/AAAA record |
| Email to the domain bounces or never arrives | Missing or wrong **MX** record, or the MX's target name has no A record |
| Mail servers reject your mail; logs show only IPs | Missing **PTR** record for the sending server |
| Some users resolve it and others don't | The zone's **NS** records point at a server that isn't answering, or servers disagree |

To check a specific record type:

```cli
C:\> nslookup -type=mx example.com
example.com     MX preference = 10, mail exchanger = mail.example.com
C:\> nslookup -type=aaaa portal.example.com
```

? [l114-stale] A web server moved to a new IP address and its A record was updated an hour ago, but some PCs still reach the old address. What's the most likely reason?
( ) The CNAME record is missing
(x) The old answer is still cached on those PCs or their DNS server until its TTL expires
( ) The MX record points at the wrong server
( ) The PTR record wasn't updated

? [l114-aaaa] Dual-stack users can't open a website, but users with IPv4 only can. Which record should you check first?
( ) A
(x) AAAA
( ) MX
( ) PTR

? [l114-nslookup] Which Windows command queries DNS directly and shows which server answered? = nslookup

## Lesson Summary

### What to remember

- DNS uses **UDP 53** (TCP 53 for large answers and zone transfers). Clients ask their configured server, which walks the hierarchy to the **authoritative** server and caches the answer for its **TTL**.
- **A** (IPv4), **AAAA** (IPv6), **CNAME** (alias to a name), **MX** (mail server, lowest preference first), **NS** (authoritative servers), **PTR** (reverse lookup).
- Ping by **address** first: if the address works and the name doesn't, it's DNS.
- `nslookup` (or `dig`) shows the answer and the server; `-type=mx`, `-type=aaaa` check specific records. `ipconfig /flushdns` clears a stale cache.

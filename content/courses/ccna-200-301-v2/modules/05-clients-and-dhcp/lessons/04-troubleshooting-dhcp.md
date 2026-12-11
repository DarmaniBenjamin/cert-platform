---
key: 5.4
title: Troubleshooting DHCP
description: Follow a DHCP request from the client to the server and back, and fix the faults that leave clients with 169.254 addresses or the wrong settings: missing relays, exhausted pools, bad exclusions, wrong options and conflicts.
lab: ts-dhcp
labTasks: all
objectives: 1.7
labObjectives:
- Read the DHCP pool, exclusions and relay configuration
- Relay DHCP requests from the branch LAN to the server with ip helper-address
- Fix excluded addresses that leave no free addresses in the pool
- Fix the default router option handed to clients
- Verify the branch PCs lease addresses and reach the server
---

## Read the Symptom

### What the client tells you

A DHCP problem shows up on the client in one of three ways, and each points to a different part of the path:

- **169.254.x.x (APIPA)**: the client sent Discovers and **no server answered**. The request didn't reach a server, the server had nothing to offer, or the reply didn't get back.
- **An address from the wrong subnet**: a server answered, but the **wrong** one, or from the wrong pool. Think wrong VLAN, a rogue DHCP server, or a relay pointing at the wrong place.
- **The right address, but it can't go anywhere**: the lease worked, but an **option** is wrong: the default router or DNS server handed out in the pool.

On the client, `ipconfig /all` shows which server gave the lease and when it expires. `ipconfig /release` then `ipconfig /renew` asks again from scratch (on macOS, **Renew DHCP Lease** in the network settings; on Linux, `sudo dhclient -r` then `sudo dhclient`, or `nmcli connection up`).

In this lesson's lab, branch PCs behind R2 get 169.254 addresses from a DHCP server on R1. Start by reading R1's pool and exclusions and R2's LAN interface.

[task 1]

? [l54-apipa] What does a 169.254.x.x address on a DHCP client tell you?
(x) No DHCP server answered its requests
( ) The DHCP server handed out the wrong gateway
( ) The client has a static address
( ) Two clients have the same address

## The Path to the Server

### Broadcasts stop at the router

A Discover is a broadcast, and routers don't forward broadcasts. If the server is on another subnet, the router on the client's LAN needs a **relay**:

```cli
R2(config)# interface gigabitethernet0/0
R2(config-if)# ip helper-address 10.0.12.1
```

- `interface gigabitethernet0/0`: choose R2's port facing the branch PCs.
- `ip helper-address 10.0.12.1`: forward DHCP requests from those PCs to the server at `10.0.12.1` (R1).

Check three things on the relay path:

- `ip helper-address` is on the interface **facing the clients**, and points at the **right server address**.
- The server has a **route back** to the client subnet (the relay sends replies from the client-side interface address, the **giaddr**).
- No ACL on the way blocks **UDP 67 and 68**.

If the clients are on a switch, also check the access port is in the **right VLAN**, and that **DHCP snooping** isn't dropping server replies on an untrusted port (Module 14).

[task 2]

? [l54-helper-wrong] PCs on R2's LAN get 169.254 addresses. The DHCP server is on R1. R2's client interface has no ip helper-address. What happens to the Discovers?
( ) R2 forwards them to every interface
(x) R2 drops them, because routers don't forward broadcasts
( ) R2 answers them from its own pool
( ) They reach R1 through the default route

## The Server

### Pool, exclusions and conflicts

On an IOS DHCP server, check the pool and what it has handed out:

```cli
R1# show ip dhcp pool

Pool BRANCH :
 Utilization mark (high/low)    : 100 / 0
 Subnet size (first/next)       : 0 / 0
 Total addresses                : 254
 Leased addresses               : 0
 Excluded addresses             : 254
 Pending event                  : none
```

`show ip dhcp pool` shows each pool's numbers: **Total addresses** in the subnet, how many are **Leased** (handed out) and how many are **Excluded** (kept back). **254 excluded out of 254** leaves nothing to lease. Someone typed `ip dhcp excluded-address 192.168.20.1 192.168.20.254` instead of `.10`. Other server-side faults that look the same from the client:

- The pool's **network** statement doesn't match the client subnet (or the relay's giaddr), so no pool applies.
- The pool is **exhausted**: every address is leased (`Leased addresses` equals the free total). Shorten the lease or widen the subnet.
- Addresses are in **conflict**: the server pings an address before offering it, and if something answers, it marks the address as a conflict and skips it. `show ip dhcp conflict` lists them; `clear ip dhcp conflict *` clears them once the cause is fixed.

`debug ip dhcp server events` shows each Discover arriving and what the server did with it, which settles whether requests reach the server at all.

Remove the wrong exclusion and add the correct one:

```cli
R1(config)# no ip dhcp excluded-address 192.168.20.1 192.168.20.254
R1(config)# ip dhcp excluded-address 192.168.20.1 192.168.20.10
```

- `no ip dhcp excluded-address 192.168.20.1 192.168.20.254`: delete the wrong range. You must type it exactly as it was configured.
- `ip dhcp excluded-address 192.168.20.1 192.168.20.10`: keep back only the first ten addresses.

Then run `ipconfig /renew` on the PCs so they ask for an address again.

[task 3]

? [l54-exhausted] show ip dhcp pool shows 254 total addresses and 254 excluded. What will new clients get?
( ) Addresses from the excluded range
(x) No address: they fall back to 169.254
( ) An address from another pool
( ) The router's own address

? [l54-conflict] Which command lists addresses the DHCP server found already in use? = show ip dhcp conflict

## The Options

### A lease that doesn't work

A client with the right address but the wrong **default router** can talk only to its own subnet. Read what the pool hands out:

```cli
R1# show running-config | section dhcp pool
ip dhcp pool BRANCH
 network 192.168.20.0 255.255.255.0
 default-router 192.168.2.1
 dns-server 8.8.8.8
```

`show running-config | section dhcp pool` shows only the DHCP pool part of the configuration (`section` keeps a heading line and everything indented under it). `192.168.2.1` is a typo for `192.168.20.1`. Fix it inside the pool; the new `default-router` replaces the old one:

```cli
R1(config)# ip dhcp pool BRANCH
R1(dhcp-config)# default-router 192.168.20.1
```

Fixing the pool doesn't change leases that already exist: each client keeps the old gateway until it **renews**, so run `ipconfig /renew` (or wait for the renewal at half the lease time).

The same applies to a wrong **dns-server** option: addresses and pings work, names don't.

[task 4]

? [l54-renew] After you fix the default-router option in a DHCP pool, what must clients do to get the new gateway? = renew | renew the lease | ipconfig /renew

## Routers as DHCP Clients

### ip address dhcp

When a router's WAN interface uses `ip address dhcp`, the same faults apply in reverse: the ISP's server must answer, and `show ip interface brief` shows the method as **DHCP** and the address it got (or `unassigned` while it waits). `show dhcp lease` shows the lease details and the server, and the default route it installs has administrative distance **254**, so a static default route you configure always wins.

? [l54-lease] Which command shows the details of a DHCP lease a router interface received? = show dhcp lease

### Verify

With all three faults fixed and the PCs renewed, both branch PCs should reach R1.

[task 5]

## Lesson Summary

### What to remember

- **169.254** means no server answered; a **wrong-subnet** address means the wrong server, pool or VLAN; **right address but no gateway or names** means a wrong **option**.
- Relay: `ip helper-address` on the **client-facing** interface, the right server address, a **route back** from the server, and UDP 67/68 allowed.
- Server: `show ip dhcp pool` (total, leased, excluded), `show ip dhcp binding`, `show ip dhcp conflict`, `debug ip dhcp server events`.
- Fixing a pool option needs a **lease renewal** on the clients.
- Router as client: `ip address dhcp`, `show dhcp lease`, default route with **AD 254**.

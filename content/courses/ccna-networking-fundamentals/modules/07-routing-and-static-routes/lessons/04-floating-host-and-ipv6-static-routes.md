---
key: 7.4
title: Floating, Host and IPv6 Static Routes
description: Build a backup path with a floating static route, reach a single address with a host route, and configure IPv6 static routes.
lab: static-advanced
labTasks: all
objectives: 3.3, 3.3.b, 3.3.c, 3.3.d
labObjectives:
- Configure a static network route over the primary link
- Add a floating static route over a backup link
- Test failover by shutting down the primary link
- Configure a /32 host route
- Configure an IPv6 static route and verify IPv6 connectivity
---

## Floating Static Routes

### A backup that waits

A **floating static route** is a static route with a **higher administrative distance** than the route it backs up. While the primary route exists, the floating route loses on AD and stays out of the table, "floating" underneath. If the primary route disappears, the floating route is installed automatically.

```cli
R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.12.2
R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.21.2 5
```

The second route has AD **5**, so the first (AD 1) wins. To back up a route learned from OSPF (AD 110), the floating static needs an AD **above 110**, such as 115 or 200.

![A primary static route over fiber and a floating backup over LTE with administrative distance 200](media/ccna-floating-static.svg)

### When does it take over?

A static route is removed only when its **next hop becomes unreachable** or its **exit interface goes down**. On a point-to-point Ethernet link, shutting the interface or losing the cable removes the route. But if the failure is further away, beyond the next hop, the primary route stays and traffic is lost. Dynamic routing or IP SLA tracking handle those cases.

The lab for this lesson has a primary link (10.0.12.0/30) and a backup link (10.0.21.0/30) between R1 and R2. R2 is already configured with its own primary and backup routes back to site A.

[task 1]

[task 2]

Now shut down R1 G0/1 and look at the table:

```cli
R1# show ip route static
S     192.168.2.0/24 [5/0] via 10.0.21.2
```

The floating route, with AD 5, has taken over. Ping PC2 from PC1, then bring G0/1 back with `no shutdown`: the primary route returns and the floating route hides again.

[task 3]

? [l74-float-ad] A network is learned from OSPF. Which AD makes a static route a floating backup for it? = 115 | any value above 110 | 120 | 200

? [l74-float-hidden] Why doesn't a floating static route appear in the routing table normally?
( ) Its next hop is unreachable
(x) A route to the same prefix with a lower AD is already installed
( ) Floating routes are only shown with show ip route floating
( ) It has a longer prefix

## Host Routes

### A route to one address

A **host route** has a **/32** mask (255.255.255.255) and matches exactly one address. Typical uses: reaching another router's loopback (its management address or router ID), or sending traffic for one server along a particular path. Because /32 is the longest possible prefix, a host route always wins over any network route.

```cli
R1(config)# ip route 2.2.2.2 255.255.255.255 10.0.12.2
```

The router's own **local (L)** routes are host routes too, created automatically for each interface address.

[task 4]

? [l74-host-mask] Which mask does an IPv4 host route use? = 255.255.255.255 | /32

## IPv6 Static Routes

### The same idea, new syntax

IPv6 static routes use `ipv6 route` with a prefix length instead of a mask. The router must have `ipv6 unicast-routing` enabled.

```cli
R1(config)# ipv6 route 2001:db8:2::/64 2001:db8:12::2
```

The variants match IPv4:

- **Network route**: `ipv6 route 2001:db8:2::/64 2001:db8:12::2`
- **Default route**: `ipv6 route ::/0 2001:db8:12::2`
- **Host route**: `ipv6 route 2001:db8:2::99/128 2001:db8:12::2`
- **Floating**: add an AD: `ipv6 route 2001:db8:2::/64 2001:db8:21::2 5`

### Link-local next hops

A next hop can also be the neighbour's **link-local** address, but because the same link-local address can exist on every link, IOS then needs the **exit interface** too:

```cli
R1(config)# ipv6 route 2001:db8:2::/64 GigabitEthernet0/1 FE80::2
```

Without the interface, IOS refuses: `% Interface has to be specified for a link-local nexthop`.

Add the IPv6 route on R1 and test from PC1 to PC2's IPv6 address. Check `show ipv6 route` too: the static route shows as `S 2001:DB8:2::/64 [1/0] via 2001:DB8:12::2`.

[task 5]

? [l74-v6-default] Which prefix is the IPv6 default route? = ::/0

? [l74-v6-ll] Why must an IPv6 static route through a link-local next hop include the exit interface?
( ) Link-local addresses aren't routable
(x) The same link-local address can exist on many links, so the router needs to know which one
( ) IPv6 can't do recursive lookups
( ) Link-local addresses change when the router reboots

## Lesson Summary

### What to remember

- **Floating static**: a static route with a **higher AD**, installed only when the primary route disappears. Above **110** to back up OSPF.
- Static routes are withdrawn only when the **next hop is unreachable** or the **exit interface is down**.
- **Host route**: /32 (`255.255.255.255`), the most specific route possible.
- IPv6: `ipv6 route PREFIX/LEN NEXT-HOP`; default `::/0`; host `/128`; a **link-local** next hop needs the **exit interface** too.

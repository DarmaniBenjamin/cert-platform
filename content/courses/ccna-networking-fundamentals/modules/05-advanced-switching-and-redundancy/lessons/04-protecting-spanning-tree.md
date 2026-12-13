---
key: 5.4
title: Protecting Spanning Tree
description: Use PortFast, BPDU guard, BPDU filter, root guard and loop guard to keep spanning tree stable, and contain a rogue switch that tries to become the root bridge.
lab: stp-guards
labTasks: all
objectives: 2.5.c, 2.5.d
labObjectives:
- Spot a rogue root bridge with show spanning-tree
- Enable root guard on a distribution downlink
- Read root-inconsistent ports with show spanning-tree inconsistentports
- Shut out a rogue switch with PortFast and BPDU guard
- Confirm the intended root bridge and connectivity are restored
---

## Why Spanning Tree Needs Protecting

### Trusting every BPDU

Spanning tree believes every BPDU it receives. Anyone who connects a switch, or a laptop running software that sends BPDUs, can take part in the election. Plug in a switch with priority 0 and it becomes the **root bridge** for the whole VLAN: traffic between distribution switches may then flow through a cheap switch under someone's desk, or through an attacker's laptop.

The lab for this lesson shows exactly that. S1 is the distribution switch and should be root (priority 4096). S2 is an access switch. Someone has plugged a switch called ROGUE, priority 0, into S2's desk port Fa0/24. Open S1 and look:

```cli
S1# show spanning-tree
VLAN0001
  Spanning tree enabled protocol ieee
  Root ID    Priority    1
             Address     000a.4105.7c01
             Cost        23
             Port        25 (GigabitEthernet0/1)
...
```

S1 is no longer root. Its root port is G0/1, **pointing down** towards the access layer: the root is now somewhere below S2.

[task 1]

Cisco provides a set of features that each guard against a different mistake or attack. They are configured per port, so the trick is knowing **which feature goes on which kind of port**.

? [l54-rogue] A switch with bridge priority 0 is connected to an access port. What happens if nothing protects spanning tree?
( ) It is ignored because it is an access port
(x) It can become the root bridge for the VLAN
( ) The access port is err-disabled
( ) Spanning tree is disabled on the VLAN

## PortFast and BPDU Guard

### On ports to end devices

**PortFast** (Lesson 5.3) makes an access port forward immediately. Configure it on ports that connect to **one end device**: PCs, printers, servers.

```cli
S2(config-if)# switchport mode access
S2(config-if)# spanning-tree portfast
```

IOS answers with a warning and a reminder that PortFast "will only have effect when the interface is in a non-trunking mode". Neither is an error: the port is an access port, so PortFast works.

**BPDU guard** goes with it. A port to an end device should **never** receive a BPDU; if it does, someone has connected a switch, so BPDU guard puts the port in the **err-disabled** state immediately:

```cli
S2(config-if)# spanning-tree bpduguard enable
%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port FastEthernet0/24 with BPDU Guard enabled. Disabling port.
%PM-4-ERR_DISABLE: bpduguard error detected on Fa0/24, putting Fa0/24 in err-disable state
```

Both can also be enabled **globally**, which applies them to every access port that is not a trunk:

```cli
S2(config)# spanning-tree portfast default
S2(config)# spanning-tree portfast bpduguard default
```

With the global form, BPDU guard protects only ports that are operating as PortFast ports.

### Recovering an err-disabled port

An err-disabled port stays down until you fix the cause (unplug the rogue switch) and then reset the port with `shutdown` followed by `no shutdown`. The command `errdisable recovery cause bpduguard` can re-enable ports automatically after a timer (300 seconds by default).

? [l54-bpduguard-action] What does BPDU guard do when a BPDU arrives on a protected port?
( ) Ignores the BPDU
( ) Blocks the port until BPDUs stop
(x) Puts the port in the err-disabled state
( ) Makes the port a designated port

? [l54-recover] After removing the cause, how do you manually bring an err-disabled port back?
( ) no errdisable
(x) shutdown, then no shutdown
( ) clear spanning-tree
( ) It can only be fixed by reloading the switch

## Root Guard

### On ports where the root must never appear

**Root guard** goes on **designated ports that face away from the root**, typically a distribution switch's downlinks to the access layer. A superior BPDU (one that would make a different switch root) should never arrive there. If one does, root guard puts the port in the **root-inconsistent** state, which blocks it, instead of letting the rogue take over.

Unlike BPDU guard, root guard does **not** err-disable the port: it keeps listening, and as soon as the superior BPDUs stop, the port **recovers by itself**.

Put root guard on S1's downlink to S2:

```cli
S1(config)# interface g0/1
S1(config-if)# spanning-tree guard root
%SPANTREE-2-ROOTGUARD_BLOCK: Root guard blocking port GigabitEthernet0/1 on VLAN0001.
```

[task 2]

Now look at what happened:

```cli
S1# show spanning-tree inconsistentports
Name                 Interface                Inconsistency
-------------------- ------------------------ ------------------
VLAN0001             GigabitEthernet0/1       Root Inconsistent

Number of inconsistent ports (segments) in the system : 1
```

```cli
S1# show spanning-tree
...
Interface           Role Sts Cost      Prio.Nbr Type
------------------- ---- --- --------- -------- --------------------------------
Gi0/1               Desg BKN*4        128.25   P2p *ROOT_Inc
```

S1 is root again, but **BKN** (broken) on G0/1 means the link to the whole access switch is blocked: PC1 and PC2 still reach each other on S2, but nothing below S2 can reach the rest of the network. Root guard contained the problem; it didn't remove it.

[task 3]

? [l54-rootguard-where] On which ports should root guard be enabled?
( ) Ports connected to PCs
( ) The root port of an access switch
(x) Designated ports facing away from the root, such as distribution downlinks
( ) Every trunk on the root bridge's uplinks

? [l54-rootguard-state] Which state does root guard put a port in when it receives a superior BPDU? = root-inconsistent | root inconsistent

## Removing the Rogue

### BPDU guard at the access layer

The rogue switch is on a user port, so the right fix is at S2: PortFast and BPDU guard on every user port. Configure Fa0/1, Fa0/2 and Fa0/24 together with an interface range. As soon as BPDU guard is on, Fa0/24 receives ROGUE's BPDU and is err-disabled.

[task 4]

With ROGUE cut off, S1's G0/1 no longer receives superior BPDUs, and root guard unblocks it automatically:

```cli
%SPANTREE-2-ROOTGUARD_UNBLOCK: Root guard unblocking port GigabitEthernet0/1 on VLAN0001.
```

Check `show spanning-tree` on S2: the root bridge is S1 again. Then test that PC1 can still reach PC2.

[task 5]

## BPDU Filter and Loop Guard

### BPDU filter

**BPDU filter** stops a port from **sending and receiving** BPDUs. Configured on an interface (`spanning-tree bpdufilter enable`), it effectively **disables spanning tree** on that port. If a switch is ever connected there, nothing detects the loop, so it is dangerous. It is used only in special cases, such as a port to a service provider that must not see your BPDUs.

Enabled globally (`spanning-tree portfast bpdufilter default`), it is gentler: PortFast ports stop sending BPDUs, but if one is received, the port loses its PortFast status and runs spanning tree normally.

> Note: BPDU guard and BPDU filter sound alike but do opposite things. Guard **shuts the port** when a BPDU arrives; filter **ignores** BPDUs. If both are on a port, the filter wins and the guard never triggers.

### Loop guard

**Loop guard** protects against a **unidirectional link**, for example a fiber where one strand is broken. A blocked (alternate) port stays blocked only because it keeps receiving BPDUs. If the BPDUs stop arriving because of a fault rather than a topology change, a normal port would move to forwarding and create a loop. With loop guard, the port goes into the **loop-inconsistent** state (blocked) instead, and recovers when BPDUs return.

```cli
SW1(config-if)# spanning-tree guard loop
```

Loop guard goes on **root and alternate ports**: the non-designated ports between switches.

? [l54-filter] Which feature stops a port from sending and receiving BPDUs? = bpdu filter | bpdufilter

? [l54-loop] Which problem does loop guard protect against?
( ) A rogue switch becoming root
(x) A blocked port starting to forward after BPDUs stop arriving because of a one-way link fault
( ) A PC sending too many broadcasts
( ) A native VLAN mismatch

## Which Feature Goes Where

### Summary by port type

- **Access ports to end devices**: **PortFast** and **BPDU guard**.
- **Distribution downlinks** (designated ports facing the access layer): **root guard**.
- **Uplinks that are root or alternate ports**: **loop guard**.
- **Special cases only**: **BPDU filter**.
- **The root itself**: set it deliberately with `root primary` and `root secondary`.

![Root guard on distribution downlinks and PortFast with BPDU guard on access ports, stopping a rogue switch](media/ccna-stp-protection.svg)

## Lesson Summary

### What to remember

- Spanning tree trusts every BPDU, so a rogue switch can become **root**.
- **PortFast** + **BPDU guard** on end-device ports; a BPDU **err-disables** the port. Recover with `shutdown` / `no shutdown` or errdisable recovery.
- `spanning-tree portfast default` and `spanning-tree portfast bpduguard default` apply them to all access ports.
- **Root guard** on designated ports facing away from the root: a superior BPDU makes the port **root-inconsistent** (blocked); it **recovers automatically**.
- **BPDU filter** ignores BPDUs and can create loops; use it rarely.
- **Loop guard** keeps root and alternate ports blocked if BPDUs stop arriving (**loop-inconsistent**).
- Verify with `show spanning-tree`, `show spanning-tree inconsistentports` and `show interfaces status` (err-disabled).

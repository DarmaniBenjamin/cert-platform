---
key: 1.6
title: Troubleshooting Interface and Cable Problems
description: Read interface status, understand speed and duplex autonegotiation, recognise collisions, CRC errors and duplex mismatches, check fiber light levels and cable pinouts, and fix faults in a live network.
lab: interface-troubleshoot
labTasks: all
objectives: 1.1
labObjectives:
- Survey port status, speed and duplex with show interfaces status
- Find and fix an administratively disabled port
- Diagnose and fix a speed mismatch that keeps a link down
- Diagnose a duplex mismatch from the error counters and fix it
- Verify connectivity to every user
---

## Reading Interface Status

### Two words: status and protocol

`show ip interface brief` and `show interfaces` report two things for each interface. The **status** is Layer 1 (is there a working physical link?) and the **protocol** is Layer 2 (are frames getting through?).

- **up / up**: working normally.
- **administratively down / down**: someone configured `shutdown`. Fix with `no shutdown`.
- **down / down**: no physical link. The cable is unplugged or broken, the other end is shut down, or the two ends can't agree on a **speed**.
- **up / down**: Layer 1 works but Layer 2 doesn't, for example a keepalive or encapsulation mismatch on a serial link.

On a switch, **show interfaces status** gives a quick one-line view of every port:

```cli
S1# show interfaces status
Port      Name               Status       Vlan       Duplex  Speed Type
Fa0/1                        connected    1          a-full  a-100 10/100BaseTX
Fa0/2                        disabled     1            auto   auto 10/100BaseTX
Fa0/3                        notconnect   1            auto   auto 10/100BaseTX
Gi0/1                        connected    1            full    100 10/100/1000BaseTX
Gi0/2                        notconnect   1            auto    100 10/100/1000BaseTX
```

- **connected**: up. **notconnect**: no link. **disabled**: administratively shut down. **err-disabled**: shut down by the switch itself because of a violation, such as port security or BPDU guard.
- An **a-** in front of duplex or speed means the value was **negotiated automatically**. A value without it was **configured by hand**.

This lesson's lab is a network with three faults. Open S1 and run `show interfaces status`. Before you read on, try to spot all three problems.

[task 1]

? [l35-admin-down] An interface shows administratively down / down. Which command fixes it? = no shutdown

? [l35-down-down] Which status means there is no working physical link?
( ) up / up
(x) down / down
( ) administratively down / down
( ) up / down

### The first fault

S1 Fa0/2, PC2's port, shows **disabled**: someone switched it off with `shutdown`. Switch it back on:

```cli
S1# configure terminal
S1(config)# interface fastethernet0/2
S1(config-if)# no shutdown
S1(config-if)# end
```

- `interface fastethernet0/2`: choose PC2's port.
- `no shutdown`: turn the port back on (`no` cancels the earlier `shutdown`).

[task 2]

## Speed and Duplex

### Autonegotiation

Two Ethernet ports must agree on two things:

- **Speed**: 10, 100 or 1000 Mb/s.
- **Duplex**: **half duplex** (only one side can send at a time, like a walkie-talkie, and collisions are possible) or **full duplex** (both send at once, no collisions).

By default Cisco ports use `speed auto` and `duplex auto`, and **autonegotiation** (IEEE 802.3u) picks the **fastest speed** and **full duplex** that both ends support. Leave both ends on auto unless you have a good reason not to.

### When one side is hard-coded

If you configure the speed or duplex by hand, that port **stops negotiating**. The other port, still on auto, then has to guess:

- **Speed**: the auto port can sense the speed from the signal (this is called **parallel detection**), so the speeds still match.
- **Duplex**: it **can't** sense duplex. The IEEE rule says it must assume **half duplex** at 10 or 100 Mb/s, and **full duplex** at 1000 Mb/s.

So configuring one end as `speed 100` and `duplex full` while the other end stays on auto produces a **duplex mismatch**: one end full, the other half.

If **both** ends have a speed configured and the speeds **differ**, the link can't come up at all: both ports show **down/down** (notconnect).

![A duplex mismatch between a hard-coded full-duplex switch port and a half-duplex NIC, with its symptoms](media/ccna-duplex-mismatch.svg)

? [l35-auto-duplex] One end is set to speed 100, duplex full. The other is on auto. Which duplex does the auto end choose? = half | half duplex

? [l35-speed-mismatch] Two connected switch ports are hard-coded to different speeds. What happens?
( ) The link comes up at the lower speed
( ) The link comes up with a duplex mismatch
(x) The link stays down
( ) The faster port err-disables

### The second fault

S1 G0/2 and S2 G0/1 are **notconnect**, though the cable is fine. Look at the Speed column of `show interfaces status` on S1, then on S2. One end is set to 100 and the other to 1000. The best fix is to put both ends back on automatic:

```cli
S1(config)# interface gigabitethernet0/2
S1(config-if)# no speed
S2(config)# interface gigabitethernet0/1
S2(config-if)# no speed
```

- `no speed`: remove the speed someone typed in, so the port goes back to `speed auto` and negotiates with the other end. (Typing the same speed on both ends, such as `speed 1000`, also works, but auto is easier to live with.)

[task 3]

## Errors, Collisions and Mismatches

### Reading the counters

`show interfaces` ends with counters that reveal physical problems:

```cli
     187 runts, 0 giants, 0 throttles
     599 input errors, 412 CRC, 64 frame, 0 overrun, 0 ignored, 0 abort
     0 output errors, 0 collisions, 1 interface resets
     0 babbles, 0 late collision, 0 deferred
```

- **Runts**: frames **smaller than 64 bytes**, the Ethernet minimum. Usually fragments of collisions.
- **Giants**: frames **larger than 1518 bytes** (the maximum frame size).
- **CRC**: frames whose FCS check failed: the bits were damaged. Typical causes are bad or too-long cabling, interference, or a duplex mismatch.
- **Input errors**: the total of runts, giants, CRC and other receive errors.
- **Output errors**: errors while sending.
- **Collisions**: two devices sent at once. Normal in small numbers on a **half-duplex** link, impossible on full duplex.
- **Late collisions**: a collision after the first 64 bytes were sent. On a modern network this almost always means a **duplex mismatch** (or a cable longer than 100 m / 328 feet).

### Spotting a duplex mismatch

A duplex mismatch doesn't take the link down. Pings still work, which makes it easy to miss, but the link becomes very slow under load because frames are constantly destroyed:

- The **half-duplex** end sees the full-duplex end talking while it transmits, treats it as a collision, and counts **collisions and late collisions**.
- The **full-duplex** end receives the half-duplex end's broken-off frames and counts **runts and CRC errors**.

CDP also notices and logs a message on both switches:

```cli
%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on GigabitEthernet0/1 (not half duplex), with R1 GigabitEthernet0/0 (half duplex).
```

Read it from left to right: CDP found a duplex mismatch on this switch's port Gi0/1, which runs full duplex ("not half duplex"), and its neighbour R1's port Gi0/0, which runs half duplex.

### The third fault

Users said the link to R1 is slow. Compare the duplex line and the counters on both ends:

```cli
S1# show interfaces g0/1
R1# show interfaces g0/0
```

`show interfaces` followed by a port name shows everything about that one port: whether it's up, its speed and duplex, and the error counters you just learned. `g0/1` is short for GigabitEthernet0/1; IOS accepts any short form that can only mean one thing.

S1 G0/1 was hard-coded to `speed 100` and `duplex full`, so R1 fell back to half duplex. Remove both settings on S1 so both ends negotiate full duplex at 1000 Mb/s:

```cli
S1(config)# interface gigabitethernet0/1
S1(config-if)# no speed
S1(config-if)# no duplex
```

- `no speed` and `no duplex`: return the port to automatic speed and duplex, so it agrees with R1 instead of forcing values R1 has to guess.

[task 4]

? [l35-late] Which counter most strongly suggests a duplex mismatch? = late collisions | late collision

? [l35-full-side] On a duplex mismatch, which counters rise on the full-duplex end?
( ) Collisions and late collisions
(x) Runts and CRC errors
( ) Giants and output drops
( ) Interface resets only

? [l35-runt] What is a frame smaller than 64 bytes called? = runt | a runt | runts

## Cable Problems

### Copper

- Twisted-pair Ethernet has a maximum length of **100 metres (328 feet)**. Longer runs cause CRC errors and late collisions.
- Damaged cable, a bad crimp or a cable run next to motors or fluorescent lights (**EMI**) causes CRC errors.
- Old devices needed a **crossover** cable between like devices (switch to switch) and a **straight-through** cable between unlike devices (PC to switch). Nearly all current ports support **Auto-MDIX**, which detects and corrects the wiring automatically.

### Fiber

- **Single-mode** and **multimode** fiber and optics must match: plugging multimode cable into a single-mode SFP doesn't work reliably.
- Both ends must use the same wavelength and standard (for example 1000BASE-LX on both).
- Dirty or scratched connectors cause errors and link flaps. Clean them before blaming the optic.
- Every fiber standard has a **distance limit**: about 550 m (1,800 feet) for 1000BASE-SX on multimode, 10 km (6.2 miles) for 1000BASE-LX or 10GBASE-LR on single-mode. Past it, the signal arrives too weak.

### Signal levels on fiber

Fiber links can be **up but failing** because too little light (or too much) reaches the receiver. Most SFPs report what they measure, called **digital optical monitoring (DOM)**:

```cli
SW1# show interfaces transceiver
                                           Optical   Optical
            Temperature  Voltage  Current  Tx Power  Rx Power
Port        (Celsius)    (Volts)  (mA)     (dBm)     (dBm)
---------   -----------  -------  -------  --------  --------
Gi1/1/1     34.2         3.29     6.1      -5.1      -6.3
Gi1/1/2     35.0         3.30     6.0      -5.3     -21.8
```

`show interfaces transceiver` asks each plug-in optic (SFP) for its readings. The two columns that matter are **Tx Power**, the light it sends, and **Rx Power**, the light it receives from the other end.

Power is measured in **dBm**: 0 dBm is 1 milliwatt, and every 3 dB less halves it, so **more negative means weaker**. A 1000BASE-SX receiver typically needs better than about **-17 dBm**. Gi1/1/1 receives -6.3 dBm, which is healthy. Gi1/1/2 receives -21.8 dBm, far too little light: look for a dirty or damaged connector, a tight bend in the cable, a bad patch panel joint, or a run longer than the standard allows.

The opposite problem exists too: a long-reach optic (such as 10GBASE-ER, made for 40 km / 25 miles) on a short patch cable can **overload** the receiver. The fix is an **attenuator** or the right optic for the distance.

? [l16-rx-low] A fiber port shows an Rx power of -22 dBm and keeps flapping. What is the most likely cause?
( ) A duplex mismatch
(x) Too little light reaching the receiver: a dirty connector, damaged fiber or a run that is too long
( ) The wrong VLAN on the port
( ) Too much light from the far end

? [l16-dom] Which command shows the transmit and receive light levels of a switch's SFPs? = show interfaces transceiver | sh int transceiver | show int transceiver

### Pinouts and cable types

Copper Ethernet uses eight wires in four pairs, terminated in an RJ-45 plug in one of two colour orders, **T568A** or **T568B** (most installations use T568B).

- **Straight-through**: the same standard at both ends (B to B). Connects unlike devices, such as a PC to a switch or a switch to a router.
- **Crossover**: T568A at one end and T568B at the other, so transmit pins meet receive pins. Connects like devices, such as switch to switch, on old equipment without Auto-MDIX.
- **Rollover (console) cable**: pin 1 to pin 8, 2 to 7 and so on. It connects a PC's serial or USB adapter to a device's **console port**, never to an Ethernet port.

10 and 100 Mb/s Ethernet only use pairs 1-2 and 3-6. **Gigabit uses all four pairs**, so a cable with one damaged pair may still link up, but only at 100 Mb/s. If a gigabit port keeps coming up at `a-100`, suspect the cable before the switch.

? [l16-straight] Which cable type, without Auto-MDIX, connects a PC to a switch?
(x) Straight-through
( ) Crossover
( ) Rollover
( ) Console

? [l16-gig-pairs] A gigabit port always negotiates 100 Mb/s with a known-good PC. What should you check first?
( ) The VLAN of the port
(x) The cable, because gigabit needs all four pairs and 100 Mb/s only two
( ) The duplex setting of the PC
( ) The spanning tree state

### Shared media and point-to-point

Old hubs created **shared media**: every device on the hub is in one collision domain and must use half duplex with CSMA/CD. Switches give every port a **point-to-point** link to one device, which can run full duplex with no collisions. Seeing collisions on a switch port today is a warning sign, not normal behaviour.

? [l35-copper-max] What is the maximum length of a twisted-pair Ethernet cable run, in metres? = 100 | 100 m | 100 metres | 100 meters

? [l35-mdix] Which feature removes the need for crossover cables between switches? = auto-mdix | auto mdix | automdix

### Verify the fix

With all three faults fixed, every user should work. From PC1, ping R1, PC2 and PC3.

[task 5]

## Lesson Summary

### What to remember

- **admin down**: `shutdown` configured. **down/down**: no link (cable, far end down, speed mismatch). **err-disabled**: shut by the switch.
- Leave **speed and duplex on auto** at both ends. A hard-coded end stops negotiating; the auto end then assumes **half duplex at 10/100**.
- Two different hard-coded speeds keep the link **down**.
- A **duplex mismatch** keeps the link up but slow: **late collisions** on the half side, **runts and CRC** errors on the full side.
- **CRC** errors point to damaged frames: cabling, EMI, length or duplex.
- Copper runs max **100 m (328 feet)**; fiber types and optics must match; **Auto-MDIX** fixes crossover wiring.
- `show interfaces transceiver` shows fiber **light levels** in dBm: too low (more negative) means dirt, damage or too much distance.
- **Straight-through** for unlike devices, **crossover** for like devices, **rollover** for console. Gigabit needs **all four pairs**.

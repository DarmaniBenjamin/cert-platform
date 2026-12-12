---
key: 1.4
title: The OSI and TCP/IP Models
description: How networking is divided into layers, what each layer does, and how data is wrapped and unwrapped as it travels between two hosts.
lab: none
objectives:
---

## Why Networking Uses Layers

### Breaking a big problem into parts

Sending a web page from a server to your laptop involves a lot of work: turning the page into data, making sure none of it is lost, addressing it to the right computer, finding a path across many networks, and turning it into electrical, light or radio signals.

Instead of one enormous set of rules, networking splits this work into **layers**. Each layer does one job and relies on the layer below it. This has big benefits:

- Engineers can talk about problems precisely: "it's a Layer 1 problem" means a cable, connector or signal issue.
- Technologies can change at one layer without breaking the others. Your browser works the same over Wi-Fi, Ethernet or fiber.
- Equipment from different vendors works together because each follows the same layer standards.

Two layered models matter for the CCNA: the seven-layer **OSI model**, used mainly as a reference and a common language, and the **TCP/IP model**, which describes the protocols the internet actually uses.

? [l14-why-layers] What is a main benefit of dividing networking into layers?
( ) It removes the need for protocols
(x) A technology at one layer can change without redesigning the others
( ) It guarantees that data is never lost
( ) It lets routers work without addresses

## The OSI Model

### Seven layers, top to bottom

- **Layer 7, Application**: the network services applications use, such as HTTP for web pages or SMTP for email.
- **Layer 6, Presentation**: data formats, encryption and compression, so both sides understand the data the same way.
- **Layer 5, Session**: starting, managing and ending conversations between applications.
- **Layer 4, Transport**: delivering data between applications on two hosts, using **port numbers**. **TCP** (reliable) and **UDP** (fast, no guarantees) work here.
- **Layer 3, Network**: logical addressing and routing between networks, using **IP addresses**. Routers work here.
- **Layer 2, Data Link**: delivering frames on the local network, using **MAC addresses**. Switches work here.
- **Layer 1, Physical**: the actual signals, cables, connectors, and radio.

![The OSI and TCP/IP models, with the unit of data at each layer](media/ccna-osi-tcpip.svg)

A common way to remember the order from Layer 1 upwards is: **P**lease **D**o **N**ot **T**hrow **S**ausage **P**izza **A**way (Physical, Data Link, Network, Transport, Session, Presentation, Application).

> Note: When engineers say a "Layer 2 switch" or a "Layer 3 switch", they are using OSI layer numbers: one switches using MAC addresses (Layer 2), the other can also route using IP addresses (Layer 3).

? [l14-layer3-name] What is the name of OSI Layer 3? = network | network layer | the network layer

? [l14-ip-layer] At which OSI layer are IP addresses used to route packets between networks?
( ) Layer 1
( ) Layer 2
(x) Layer 3
( ) Layer 4

? [l14-cable-layer] A technician finds that a cable has a damaged connector. Which OSI layer does this problem belong to? = 1 | layer 1 | physical | physical layer

## The TCP/IP Model

### The model the internet actually uses

The TCP/IP model groups the same functions into fewer layers. You will see it drawn with four layers or five. The five-layer version lines up neatly with OSI:

- **Application** covers OSI Layers 5–7 (HTTP, DNS, DHCP, SSH and so on).
- **Transport** matches OSI Layer 4 (TCP and UDP).
- **Network** (also called Internet) matches OSI Layer 3 (IP).
- **Data Link** matches OSI Layer 2 (Ethernet, Wi-Fi).
- **Physical** matches OSI Layer 1.

The four-layer version simply combines Data Link and Physical into one **Network Access** (or Link) layer.

In practice, engineers use OSI layer numbers in conversation and TCP/IP names when talking about real protocols. You need to be comfortable with both.

? [l14-tcpip-app] In the TCP/IP model, which layer covers the work of OSI Layers 5, 6 and 7?
(x) Application
( ) Transport
( ) Network
( ) Network Access

## Encapsulation: How Data Moves Down and Up

### Wrapping data at each layer

When a host sends data, each layer adds its own information, called a **header**, in front of the data it receives from the layer above. This is **encapsulation**. The data unit at each layer has its own name, the **protocol data unit (PDU)**:

- At the Application layer the PDU is simply **data**.
- The Transport layer adds a TCP or UDP header with port numbers, producing a **segment** (TCP) or **datagram** (UDP).
- The Network layer adds an IP header with source and destination IP addresses, producing a **packet**.
- The Data Link layer adds an Ethernet header with MAC addresses, plus a trailer used for error checking, producing a **frame**.
- The Physical layer sends the frame as **bits**: electrical, light or radio signals.

The receiving host does the reverse, **de-encapsulation**: each layer reads and removes its own header and passes the rest up, until the application receives the original data.

### Following a web request

When you open a website:

- Your browser creates an HTTP request (**data**).
- TCP adds port numbers, including destination port **443** for HTTPS (**segment**).
- IP adds your IP address and the server's IP address (**packet**).
- Ethernet adds your MAC address and your default gateway's MAC address (**frame**), because the server is on another network.
- The network card sends it as **bits**.

Each router along the way removes the Ethernet frame, reads the IP packet to choose the next hop, and builds a new frame for the next link. The IP addresses stay the same from end to end, but the MAC addresses change at every hop.

Step through it yourself. Watch which headers are added on the way down, and which one changes at the router:

```walkthrough Opening a website, layer by layer
devices: PC1 | S1 | R1 | ISP | WEB
---
at: PC1
title: The browser creates the request
HTTP: GET / (the page you asked for)
text: This is the data. So far nothing says where it is going on the network; that is the job of the layers below.
---
at: PC1
title: Transport layer: TCP adds port numbers
HTTP: GET / (the page you asked for)
TCP: port 49152 > port 443
text: The destination port 443 says which application on the server should get it (HTTPS). The source port is picked at random so the reply finds its way back to this browser tab. Now it is a segment.
---
at: PC1
title: Network layer: IP adds the addresses of both ends
HTTP: GET / (the page you asked for)
TCP: port 49152 > port 443
IP: 192.168.1.10 > 198.51.100.80
text: These are the final source and destination. Now it is a packet. The server is on another network, so PC1 will send it to its default gateway, R1.
---
at: PC1
title: Data Link layer: Ethernet adds MAC addresses
HTTP: GET / (the page you asked for)
TCP: port 49152 > port 443
IP: 192.168.1.10 > 198.51.100.80
Ethernet: PC1 MAC > R1 G0/0 MAC
text: The destination MAC is the router's, not the server's, because the router is the next stop. Now it is a frame, and the network card sends it as bits.
---
at: PC1 > S1
title: The frame leaves PC1 as bits
HTTP: GET / (the page you asked for)
TCP: port 49152 > port 443
IP: 192.168.1.10 > 198.51.100.80
Ethernet: PC1 MAC > R1 G0/0 MAC
text: S1 reads only the Ethernet header. It looks up the destination MAC in its MAC address table and finds that R1 is on another port.
---
at: S1 > R1
title: S1 forwards it to the router unchanged
HTTP: GET / (the page you asked for)
TCP: port 49152 > port 443
IP: 192.168.1.10 > 198.51.100.80
Ethernet: PC1 MAC > R1 G0/0 MAC
text: A switch never changes the addresses. It just delivers the frame inside the LAN.
---
at: R1
title: R1 removes the frame and builds a new one
HTTP: GET / (the page you asked for)
TCP: port 49152 > port 443
IP: 192.168.1.10 > 198.51.100.80
Ethernet: R1 G0/1 MAC > ISP MAC
text: R1 strips the old Ethernet header, reads the destination IP, finds the route out of G0/1 and wraps the packet in a new frame for that link. The IP addresses did not change; the MAC addresses did.
---
at: R1 > ISP
title: Out to the provider
HTTP: GET / (the page you asked for)
TCP: port 49152 > port 443
IP: 192.168.1.10 > 198.51.100.80
Ethernet: R1 G0/1 MAC > ISP MAC
text: The ISP's router does exactly the same: new frame, same packet. On the internet this repeats at every hop.
---
at: ISP > WEB
title: The last hop reaches the server
HTTP: GET / (the page you asked for)
TCP: port 49152 > port 443
IP: 192.168.1.10 > 198.51.100.80
Ethernet: ISP MAC > WEB MAC
text: One more new frame, this time addressed to the server itself.
---
at: WEB
title: The server unwraps it, layer by layer
HTTP: GET / (the page you asked for)
text: Ethernet, IP and TCP each read and remove their own header (de-encapsulation) until the web server software gets the original request. Its reply makes the same journey in reverse.
```

> Note: That last point is one of the most important ideas in networking and comes up again and again on the exam: **IP addresses identify the final source and destination; MAC addresses only get the frame across the current link.**

? [l14-pdu-layer3] What is the PDU called at the Network layer? = packet | a packet | packets

? [l14-pdu-order] Which list shows the PDUs in the order they are created when a host sends data?
( ) Bits, frame, packet, segment
(x) Segment, packet, frame, bits
( ) Packet, segment, frame, bits
( ) Frame, packet, segment, bits

? [l14-mac-changes] As a packet crosses several routers, which addresses change at every hop?
( ) The source and destination IP addresses
(x) The source and destination MAC addresses
( ) The TCP port numbers
( ) Nothing changes

## Lesson Summary

### What to remember

- Networking is split into **layers** so each one has a single job and technologies can change independently.
- **OSI**, from 7 to 1: Application, Presentation, Session, Transport, Network, Data Link, Physical.
- **TCP/IP** combines OSI 5–7 into Application, and may combine Layers 1–2 into Network Access.
- Key protocols and devices by layer: TCP/UDP at Layer 4, IP and routers at Layer 3, Ethernet, MAC addresses and switches at Layer 2, cables and signals at Layer 1.
- **Encapsulation** adds headers on the way down: data → segment → packet → frame → bits. **De-encapsulation** removes them on the way up.
- IP addresses stay the same end to end; MAC addresses change at every router hop.

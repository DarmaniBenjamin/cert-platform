/**
 * Course glossary: acronyms and key terms that get a hover / tap explanation wherever they
 * appear in lesson text and in exam reviews (never in questions while they are being
 * answered, so the glossary can't give answers away).
 *
 * term:  how it is written. All-capital terms (and terms with digits, like 802.1Q) match
 *        with that exact capitalisation; other terms match in any capitalisation.
 * also:  other spellings that mean the same thing.
 * full:  what an acronym stands for.
 * def:   one or two plain sentences.
 */
export type GlossaryEntry = { term: string; also?: string[]; full?: string; def: string };

export const GLOSSARY: GlossaryEntry[] = [
  // Addressing and protocols
  { term: "IP", full: "Internet Protocol", def: "The Layer 3 protocol that gives every device an address and moves packets between networks." },
  { term: "IPv4", full: "Internet Protocol version 4", def: "32-bit addresses written as four decimal numbers, e.g. 192.168.1.10." },
  { term: "IPv6", full: "Internet Protocol version 6", def: "128-bit addresses written as eight groups of hex, e.g. 2001:db8::1. Has no broadcasts and no NAT in normal use." },
  { term: "MAC", full: "Media Access Control (address)", def: "The 48-bit hardware address of a network interface, e.g. 0060.2f81.4ab1. Switches forward frames by MAC address." },
  { term: "ARP", full: "Address Resolution Protocol", def: "Finds the MAC address for an IPv4 address on the local network by broadcasting a question and caching the reply." },
  { term: "TCP", full: "Transmission Control Protocol", def: "Layer 4, connection-oriented and reliable: a three-way handshake (SYN, SYN-ACK, ACK), sequencing, acknowledgements and retransmission." },
  { term: "UDP", full: "User Datagram Protocol", def: "Layer 4, connectionless: no handshake and no retransmission, so it is fast. Used by DNS, DHCP, voice and video." },
  { term: "ICMP", full: "Internet Control Message Protocol", def: "Carries error and test messages for IP, such as ping (echo request / reply) and 'destination unreachable'." },
  { term: "DHCP", full: "Dynamic Host Configuration Protocol", def: "Hands out IP addresses, the default gateway and DNS servers automatically, in four steps: Discover, Offer, Request, Acknowledge (DORA)." },
  { term: "DHCPv6", def: "DHCP for IPv6. Stateful DHCPv6 assigns the address; stateless DHCPv6 only gives extra settings like DNS, alongside SLAAC." },
  { term: "DORA", full: "Discover, Offer, Request, Acknowledge", def: "The four messages a client and server exchange in DHCP." },
  { term: "DNS", full: "Domain Name System", def: "Turns names like passpath.org into IP addresses. Uses UDP (and TCP) port 53." },
  { term: "NAT", full: "Network Address Translation", def: "Rewrites private inside addresses to public ones as packets leave the network, so private addresses can reach the internet." },
  { term: "PAT", full: "Port Address Translation", also: ["NAT overload"], def: "NAT that lets many inside devices share one public address by giving each connection its own port number. Configured with the 'overload' keyword." },
  { term: "APIPA", full: "Automatic Private IP Addressing", def: "A 169.254.x.x address a Windows PC gives itself when no DHCP server answers. Seeing one means DHCP failed." },
  { term: "CIDR", full: "Classless Inter-Domain Routing", def: "Writing a mask as a prefix length, e.g. /24 for 255.255.255.0, instead of using fixed classes." },
  { term: "VLSM", full: "Variable Length Subnet Masking", def: "Using different mask sizes inside one block, so each subnet is only as big as it needs to be." },
  { term: "SLAAC", full: "Stateless Address Autoconfiguration", def: "An IPv6 host builds its own address from the prefix in the router's advertisements, with no DHCP server." },
  { term: "EUI-64", full: "Extended Unique Identifier, 64-bit", def: "Builds the 64-bit host part of an IPv6 address from the MAC: split it in half, insert FFFE, and flip the 7th bit." },
  { term: "NDP", full: "Neighbor Discovery Protocol", def: "IPv6's replacement for ARP and more: finds neighbours' MAC addresses and routers, using ICMPv6 messages (NS, NA, RS, RA)." },
  { term: "RA", full: "Router Advertisement", def: "An ICMPv6 message in which a router announces itself and the network's prefix. SLAAC depends on it." },
  { term: "GUA", full: "Global Unicast Address", def: "An IPv6 address that is routable on the internet, currently from 2000::/3." },
  { term: "ULA", full: "Unique Local Address", def: "A private IPv6 address (FC00::/7, used as FD00::/8), like 10.0.0.0/8 in IPv4: not routed on the internet." },
  { term: "link-local", also: ["link-local address"], def: "An IPv6 address in FE80::/10 that every IPv6 interface has. Only valid on its own link; routers use it as the next hop." },
  { term: "anycast", def: "One address configured on several devices; traffic goes to the nearest one." },
  { term: "OUI", full: "Organizationally Unique Identifier", def: "The first half of a MAC address, which identifies the manufacturer." },
  { term: "TTL", full: "Time To Live", def: "A counter in each IP packet that every router lowers by one. At zero the packet is dropped, which stops routing loops." },
  { term: "MTU", full: "Maximum Transmission Unit", def: "The largest packet an interface sends without fragmenting it, normally 1500 bytes on Ethernet." },
  { term: "PDU", full: "Protocol Data Unit", def: "The name for data at each OSI layer: bits (1), frames (2), packets (3), segments (4)." },
  { term: "OSI", full: "Open Systems Interconnection (model)", def: "The 7-layer reference model: Physical, Data Link, Network, Transport, Session, Presentation, Application." },
  { term: "TCP/IP", def: "The 4-layer model the internet actually uses: Link, Internet, Transport, Application." },
  { term: "FCS", full: "Frame Check Sequence", def: "A checksum at the end of every Ethernet frame. A frame that fails it is dropped and counted as a CRC error." },
  { term: "CRC", full: "Cyclic Redundancy Check", def: "The error check behind the FCS. Rising CRC errors on an interface usually mean a bad cable or a duplex mismatch." },
  { term: "CSMA/CD", full: "Carrier Sense Multiple Access with Collision Detection", def: "How half-duplex Ethernet shares a wire: listen first, and back off if a collision is detected. Not used on full-duplex links." },
  { term: "CSMA/CA", full: "Carrier Sense Multiple Access with Collision Avoidance", def: "How Wi-Fi shares the air: devices wait and avoid collisions, since they can't detect them while transmitting." },
  { term: "Auto-MDIX", def: "Lets a port detect the cable type, so a straight-through cable works even where a crossover would be needed." },
  { term: "UTP", full: "Unshielded Twisted Pair", def: "Ordinary copper Ethernet cable (Cat5e, Cat6), up to 100 metres." },
  { term: "SFP", full: "Small Form-factor Pluggable", def: "A plug-in module that gives a switch port a fibre or copper connection of the type you need." },
  { term: "PoE", full: "Power over Ethernet", def: "Sends power down the Ethernet cable, so phones, access points and cameras need no power adapter." },

  // Switching
  { term: "LAN", full: "Local Area Network", def: "A network in one building or site, usually Ethernet and Wi-Fi." },
  { term: "WAN", full: "Wide Area Network", def: "A network that connects sites over long distances, usually through a service provider." },
  { term: "WLAN", full: "Wireless LAN", def: "A local network over Wi-Fi." },
  { term: "SOHO", full: "Small Office / Home Office", def: "A small network where one device is often the router, switch, firewall and access point at once." },
  { term: "VLAN", full: "Virtual LAN", def: "Splits one switch into separate broadcast domains. Devices in different VLANs need a router (or Layer 3 switch) to talk." },
  { term: "native VLAN", def: "The VLAN whose frames cross an 802.1Q trunk without a tag. Must match on both ends of the trunk (VLAN 1 by default)." },
  { term: "trunk", also: ["trunk port"], def: "A switch link that carries many VLANs at once, each frame tagged with its VLAN number (802.1Q)." },
  { term: "access port", def: "A switch port in one VLAN, for an end device. Frames on it are not tagged." },
  { term: "802.1Q", def: "The IEEE standard for VLAN tagging on trunks: a 4-byte tag with the VLAN number and the CoS priority." },
  { term: "DTP", full: "Dynamic Trunking Protocol", def: "Cisco protocol that lets two switch ports negotiate a trunk on their own. Best turned off with static access or trunk modes." },
  { term: "VTP", full: "VLAN Trunking Protocol", def: "Cisco protocol that copies the VLAN list from one switch to others in the same VTP domain." },
  { term: "SVI", full: "Switched Virtual Interface", def: "A virtual Layer 3 interface for a VLAN (interface vlan 10), used to manage a switch or to route between VLANs on a Layer 3 switch." },
  { term: "router-on-a-stick", def: "Inter-VLAN routing through one router interface split into subinterfaces, one per VLAN, over a trunk." },
  { term: "CAM", full: "Content Addressable Memory (MAC address table)", def: "The table a switch uses to know which port each MAC address is on." },
  { term: "STP", full: "Spanning Tree Protocol (802.1D)", def: "Stops Layer 2 loops by electing a root bridge and blocking redundant ports. Slow to converge (30–50 seconds)." },
  { term: "RSTP", full: "Rapid Spanning Tree Protocol (802.1w)", def: "A faster spanning tree that converges in seconds, using port roles like alternate and backup." },
  { term: "PVST+", also: ["PVST"], full: "Per-VLAN Spanning Tree Plus", def: "Cisco's spanning tree that runs a separate tree for every VLAN, so each VLAN can have a different root." },
  { term: "Rapid PVST+", also: ["rapid-pvst"], def: "Cisco's per-VLAN version of RSTP: one fast-converging tree per VLAN. The usual choice on Cisco switches." },
  { term: "BPDU", full: "Bridge Protocol Data Unit", def: "The messages switches exchange to run spanning tree." },
  { term: "root bridge", def: "The switch every other switch builds its spanning tree towards: the one with the lowest bridge ID (priority, then MAC)." },
  { term: "PortFast", def: "Lets a port to an end device skip the spanning tree listening and learning states and forward straight away." },
  { term: "BPDU Guard", def: "Err-disables a PortFast port the moment it receives a BPDU, which means someone plugged in a switch." },
  { term: "root guard", def: "Stops a port from accepting a better root bridge: the port is blocked (root-inconsistent) while superior BPDUs keep arriving." },
  { term: "err-disabled", def: "A port the switch has shut down because of an error or violation (e.g. BPDU Guard, port security). Fix the cause, then shutdown / no shutdown." },
  { term: "EtherChannel", also: ["port-channel"], def: "Bundles several physical links into one logical link, for more bandwidth and no blocked ports." },
  { term: "LACP", full: "Link Aggregation Control Protocol (802.3ad)", def: "The open standard for negotiating an EtherChannel. Modes: active and passive (at least one side active)." },
  { term: "PAgP", full: "Port Aggregation Protocol", def: "Cisco's own protocol for negotiating an EtherChannel. Modes: desirable and auto." },
  { term: "LAG", full: "Link Aggregation Group", def: "The general name for a bundle of links acting as one, such as an EtherChannel." },
  { term: "port security", def: "Limits which and how many MAC addresses can use a switch port, with a violation mode of shutdown, restrict or protect." },
  { term: "sticky", also: ["sticky MAC"], def: "Port security learns the connected device's MAC address and adds it to the running config, so it survives a reboot once saved." },
  { term: "DHCP snooping", def: "Lets DHCP server replies in only on trusted ports, so a rogue DHCP server can't hand out addresses." },
  { term: "DAI", full: "Dynamic ARP Inspection", def: "Checks ARP messages against the DHCP snooping table and drops fake ones, stopping ARP spoofing." },
  { term: "CDP", full: "Cisco Discovery Protocol", def: "Cisco devices announce themselves to directly connected neighbours: name, model, interface and address." },
  { term: "LLDP", full: "Link Layer Discovery Protocol (802.1AB)", def: "The open-standard version of CDP, for discovering neighbours from any vendor." },

  // Routing
  { term: "OSPF", full: "Open Shortest Path First", def: "A link-state routing protocol: routers share a map of the network and each works out the best paths with the SPF algorithm. AD 110." },
  { term: "OSPFv3", def: "OSPF for IPv6 (it can also carry IPv4)." },
  { term: "EIGRP", full: "Enhanced Interior Gateway Routing Protocol", def: "Cisco's advanced distance-vector routing protocol. AD 90 for internal routes." },
  { term: "RIP", full: "Routing Information Protocol", def: "An old distance-vector protocol that uses hop count (maximum 15). AD 120." },
  { term: "BGP", full: "Border Gateway Protocol", def: "The routing protocol between organisations on the internet (an EGP)." },
  { term: "IS-IS", full: "Intermediate System to Intermediate System", def: "A link-state routing protocol similar to OSPF, mostly used by service providers." },
  { term: "IGP", full: "Interior Gateway Protocol", def: "A routing protocol used inside one organisation: OSPF, EIGRP, RIP, IS-IS." },
  { term: "SPF", full: "Shortest Path First", def: "The algorithm (Dijkstra's) that OSPF uses to work out the lowest-cost path to every network." },
  { term: "LSA", full: "Link-State Advertisement", def: "The pieces of network map that OSPF routers exchange." },
  { term: "DR", full: "Designated Router", def: "On a multi-access OSPF network, the router everyone forms a full adjacency with, to cut down on updates. Elected by priority, then router ID." },
  { term: "BDR", full: "Backup Designated Router", def: "Takes over from the OSPF DR if it fails." },
  { term: "DROTHER", def: "An OSPF router on a multi-access network that is neither DR nor BDR." },
  { term: "router ID", def: "The 32-bit number (written like an IP address) that names an OSPF router. Set by router-id, else the highest loopback, else the highest interface address." },
  { term: "AD", full: "Administrative Distance", also: ["administrative distance"], def: "How much a router trusts a source of routes; lower wins. Connected 0, static 1, EIGRP 90, OSPF 110, RIP 120." },
  { term: "floating static route", def: "A backup static route with a higher administrative distance than the main route, so it is only used when the main route disappears." },
  { term: "default route", def: "The route used when nothing more specific matches: 0.0.0.0/0 in IPv4, ::/0 in IPv6. Often called the gateway of last resort." },
  { term: "wildcard mask", def: "The inverse of a subnet mask, used in ACLs and OSPF network statements: 0 bits must match, 1 bits don't matter. /24 is 0.0.0.255." },
  { term: "loopback", also: ["loopback interface"], def: "A virtual interface that is always up. Useful as a stable router ID or management address." },
  { term: "FHRP", full: "First Hop Redundancy Protocol", def: "Lets two or more routers share a virtual gateway address, so hosts keep working if one router fails: HSRP, VRRP, GLBP." },
  { term: "HSRP", full: "Hot Standby Router Protocol", def: "Cisco's FHRP: one active and one standby router share a virtual IP and MAC address." },
  { term: "VRRP", full: "Virtual Router Redundancy Protocol", def: "The open-standard FHRP, very similar to HSRP (master and backup routers)." },
  { term: "GLBP", full: "Gateway Load Balancing Protocol", def: "Cisco's FHRP that also load-balances: several routers forward traffic for the same virtual IP at once." },
  { term: "ISP", full: "Internet Service Provider", def: "The company that connects a network to the internet." },
  { term: "MPLS", full: "Multiprotocol Label Switching", def: "A service-provider WAN technology that forwards traffic by labels instead of IP lookups, often sold as private WAN links." },
  { term: "VRF", full: "Virtual Routing and Forwarding", def: "Several separate routing tables on one router, so different customers or networks stay apart." },

  // IP services
  { term: "NTP", full: "Network Time Protocol", def: "Keeps device clocks in sync, so log times line up. Uses UDP port 123; lower stratum means closer to the reference clock." },
  { term: "SNMP", full: "Simple Network Management Protocol", def: "Lets a management station read (get) and change (set) device settings, and receive alerts (traps). SNMPv3 adds security." },
  { term: "syslog", def: "Sends log messages to a central server. Severity levels run from 0 (emergencies) to 7 (debugging)." },
  { term: "FTP", full: "File Transfer Protocol", def: "Transfers files over TCP (ports 20 and 21), with a username and password." },
  { term: "TFTP", full: "Trivial File Transfer Protocol", def: "Simple file transfer over UDP port 69, with no login. Often used to copy IOS images and configs." },
  { term: "QoS", full: "Quality of Service", def: "Tools that give important traffic (like voice) better treatment when links are busy: classify, mark, queue, police and shape." },
  { term: "trust boundary", def: "The point where the network starts trusting QoS markings, usually the IP phone or the access switch port. Marks from beyond it are re-marked." },
  { term: "CoS", full: "Class of Service", def: "A 3-bit priority (0–7) in the 802.1Q tag. Only exists on trunks and is lost when a router removes the tag." },
  { term: "DSCP", full: "Differentiated Services Code Point", def: "A 6-bit priority (0–63) in the IP header. Stays with the packet end to end." },
  { term: "EF", full: "Expedited Forwarding", def: "DSCP 46, the marking for voice traffic." },
  { term: "AF", full: "Assured Forwarding", def: "DSCP classes written AFxy: x is the class (1–4, higher is better) and y the drop probability (1–3, higher is dropped first)." },
  { term: "NBAR", full: "Network-Based Application Recognition", def: "The Cisco tool that classifies traffic by recognising the application inside the packets." },
  { term: "policing", def: "QoS that drops (or re-marks) traffic above a set rate straight away." },
  { term: "shaping", def: "QoS that delays (buffers) traffic above a set rate instead of dropping it, smoothing it out." },

  // Security
  { term: "ACL", full: "Access Control List", def: "An ordered list of permit and deny rules for packets, checked top to bottom. Every ACL ends with an invisible 'deny any'." },
  { term: "AAA", full: "Authentication, Authorization and Accounting", def: "Who you are, what you may do, and a record of what you did. Usually done with a RADIUS or TACACS+ server." },
  { term: "RADIUS", full: "Remote Authentication Dial-In User Service", def: "Open-standard AAA protocol over UDP. Encrypts only the password. Common for network (Wi-Fi, 802.1X) access." },
  { term: "TACACS+", also: ["TACACS"], full: "Terminal Access Controller Access-Control System Plus", def: "Cisco AAA protocol over TCP 49. Encrypts the whole message and separates authentication and authorization. Common for device admin access." },
  { term: "802.1X", def: "Port-based network access control: a device must authenticate (usually through RADIUS) before the switch port or Wi-Fi lets it in." },
  { term: "SSH", full: "Secure Shell", def: "Encrypted remote command-line access over TCP 22. Replaces Telnet, which sends everything in clear text." },
  { term: "VTY", full: "Virtual Teletype (lines)", def: "The virtual lines (line vty 0 4) that remote SSH or Telnet sessions connect to." },
  { term: "RSA", def: "A public-key algorithm. Routers need RSA keys (crypto key generate rsa) before they can run SSH." },
  { term: "VPN", full: "Virtual Private Network", def: "An encrypted tunnel across an untrusted network such as the internet: site-to-site between offices, or remote access for a user." },
  { term: "IPsec", def: "A suite of protocols that encrypts and authenticates IP traffic, used for most site-to-site VPNs." },
  { term: "GRE", full: "Generic Routing Encapsulation", def: "A simple tunnel that can carry any protocol, but with no encryption on its own." },
  { term: "IPS", full: "Intrusion Prevention System", def: "Sits in the traffic path and blocks attacks it recognises." },
  { term: "IDS", full: "Intrusion Detection System", def: "Watches a copy of the traffic and alerts on attacks, but doesn't block them." },
  { term: "NGFW", full: "Next-Generation Firewall", def: "A firewall that also understands applications and users, and includes IPS and threat intelligence." },
  { term: "MFA", full: "Multi-Factor Authentication", def: "Logging in with two or more kinds of proof: something you know, have, or are." },
  { term: "PSK", full: "Pre-Shared Key", def: "A password both sides already know, e.g. the Wi-Fi password in WPA2-Personal." },

  // Wireless
  { term: "AP", full: "Access Point", def: "The device that connects Wi-Fi clients to the wired network." },
  { term: "WLC", full: "Wireless LAN Controller", def: "Centrally manages many lightweight access points: settings, security and roaming." },
  { term: "CAPWAP", full: "Control and Provisioning of Wireless Access Points", def: "The tunnels between lightweight APs and a WLC: UDP 5246 for control and 5247 for data." },
  { term: "SSID", full: "Service Set Identifier", def: "The name of a Wi-Fi network." },
  { term: "WPA2", full: "Wi-Fi Protected Access 2", def: "Wi-Fi security using AES-CCMP encryption, in Personal (PSK) or Enterprise (802.1X) mode." },
  { term: "WPA3", full: "Wi-Fi Protected Access 3", def: "The newest Wi-Fi security: SAE instead of a plain PSK handshake, and GCMP encryption." },
  { term: "SAE", full: "Simultaneous Authentication of Equals", def: "WPA3-Personal's handshake, which resists offline password guessing." },
  { term: "AES", full: "Advanced Encryption Standard", def: "The strong encryption used by WPA2 and WPA3." },
  { term: "WEP", full: "Wired Equivalent Privacy", def: "The original, long-broken Wi-Fi security. Never use it." },

  // Devices, management and automation
  { term: "IOS", full: "Internetwork Operating System", def: "The operating system on Cisco routers and switches." },
  { term: "CLI", full: "Command-Line Interface", def: "Configuring a device by typing commands." },
  { term: "NVRAM", def: "Memory that keeps its contents without power; the startup-config is stored here." },
  { term: "SDN", full: "Software-Defined Networking", def: "Separates the control plane from the data plane and puts it in a central controller that programs the network." },
  { term: "API", full: "Application Programming Interface", def: "A defined way for programs to talk to each other, e.g. a controller's REST API." },
  { term: "REST", full: "Representational State Transfer", def: "An API style over HTTP using GET, POST, PUT/PATCH and DELETE, usually with JSON data." },
  { term: "CRUD", full: "Create, Read, Update, Delete", def: "The four actions on data, mapped in REST to POST, GET, PUT/PATCH and DELETE." },
  { term: "JSON", full: "JavaScript Object Notation", def: "A text data format of key: value pairs in curly braces, used by most REST APIs." },
  { term: "YAML", def: "A human-friendly data format using indentation, used by Ansible playbooks." },
  { term: "XML", full: "Extensible Markup Language", def: "A tag-based data format, used by NETCONF." },
  { term: "NETCONF", def: "A protocol to configure network devices with XML data over SSH (port 830)." },
  { term: "RESTCONF", def: "Like NETCONF, but over HTTPS with REST methods and JSON or XML data." },
  { term: "HTTP", full: "Hypertext Transfer Protocol", def: "The web protocol, TCP port 80, unencrypted." },
  { term: "HTTPS", def: "HTTP encrypted with TLS, TCP port 443." },
  { term: "SaaS", full: "Software as a Service", def: "Cloud service where you just use the application, e.g. Microsoft 365." },
  { term: "PaaS", full: "Platform as a Service", def: "Cloud service that gives you a platform to run your own code on." },
  { term: "IaaS", full: "Infrastructure as a Service", def: "Cloud service that gives you virtual machines, storage and networks to run yourself." },
  { term: "VM", full: "Virtual Machine", def: "A complete computer running in software on a hypervisor." },
  { term: "SD-WAN", full: "Software-Defined WAN", def: "Manages WAN links (internet, MPLS, LTE) centrally and picks the best path for each application." },
  { term: "IEEE", full: "Institute of Electrical and Electronics Engineers", def: "The body that writes the 802 standards: Ethernet (802.3), Wi-Fi (802.11), VLAN tagging (802.1Q)." },
  { term: "RFC", full: "Request for Comments", def: "The documents that define internet standards, e.g. RFC 1918 for private IPv4 addresses." },
  { term: "AI", full: "Artificial Intelligence", def: "Software that performs tasks that normally need human judgement, such as spotting unusual network behaviour." },
  { term: "ML", full: "Machine Learning", def: "A kind of AI that learns patterns from data instead of following fixed rules." },
];

type Matcher = { regex: RegExp; byKey: Map<string, GlossaryEntry> };
let matcher: Matcher | null = null;

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** All-capital words, or anything with a digit, only match in that exact capitalisation. */
const exactCase = (word: string) => word === word.toUpperCase() || /\d/.test(word);

function build(): Matcher {
  const byKey = new Map<string, GlossaryEntry>();
  const words: string[] = [];
  for (const entry of GLOSSARY) {
    for (const word of [entry.term, ...(entry.also ?? [])]) {
      byKey.set(exactCase(word) ? word : word.toLowerCase(), entry);
      words.push(word);
    }
  }
  // Longest first, so "Rapid PVST+" wins over "PVST+" and "IPv6" over "IP". The search ignores
  // case; entryFor() then rejects acronyms written in the wrong case (e.g. "ip" in a sentence).
  const parts = words.sort((a, b) => b.length - a.length).map(escape);
  // Not inside another word, and optionally a plural "s" (VLANs, ACLs).
  const regex = new RegExp(`(?<![A-Za-z0-9])(${parts.join("|")})(?:s|es)?(?![A-Za-z0-9+])`, "gi");
  return { regex, byKey };
}

/** Find which glossary entry a matched word belongs to (exact case for acronyms). */
function entryFor(word: string, byKey: Map<string, GlossaryEntry>) {
  const exact = byKey.get(word);
  if (exact) return exact;
  const loose = byKey.get(word.toLowerCase());
  return loose && !exactCase(loose.term) ? loose : undefined;
}

export type GlossaryPiece = { text: string; entry?: GlossaryEntry };

/**
 * Split text into plain pieces and glossary terms. Each term is marked once per call
 * (its first appearance), so a paragraph isn't covered in underlines.
 */
export function splitGlossary(text: string, seen: Set<GlossaryEntry> = new Set()): GlossaryPiece[] {
  matcher ??= build();
  const pieces: GlossaryPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(matcher.regex)) {
    const entry = entryFor(match[1], matcher.byKey);
    if (!entry || seen.has(entry)) continue;
    seen.add(entry);
    if (match.index! > last) pieces.push({ text: text.slice(last, match.index) });
    pieces.push({ text: match[0], entry });
    last = match.index! + match[0].length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
}

/** splitGlossary for several texts that belong together (one paragraph): each word marked once. */
export function splitGlossaryAll(texts: string[]): GlossaryPiece[][] {
  const seen = new Set<GlossaryEntry>();
  return texts.map((text) => splitGlossary(text, seen));
}

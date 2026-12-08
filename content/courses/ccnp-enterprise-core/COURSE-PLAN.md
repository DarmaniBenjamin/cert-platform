# CCNP Enterprise Core (ENCOR 350-401 v1.2): course plan

This is the plan for the whole course and the exam topics each module covers. It
is for the course author; the importer reads only `course.json` and the
`modules/` folder.

The ENCOR exam weights its domains like this: 1.0 Architecture 15%,
2.0 Virtualization 10%, 3.0 Infrastructure 30%, 4.0 Network Assurance 10%,
5.0 Security 20%, 6.0 Automation and Artificial Intelligence 15%.

| Module | Title | Exam topics | Labs | Status |
| --- | --- | --- | --- | --- |
| 1 | Enterprise Campus Design, Trunking and EtherChannel | 1.1.a, 1.1.b, 3.1.a, 3.1.b | hsrp-gateway, trunk-troubleshoot, etherchannel-troubleshoot | Written |
| 2 | Spanning Tree in Depth: RSTP and MST | 3.1.c | rstp-tuning, mst-region | Written |
| 3 | Routing Concepts and Advanced OSPF | 3.2.a, 3.2.b | ospf-multiarea, ospf-summarization, ospfv3 | Written |
| 4 | eBGP and Policy-Based Routing | 3.2.c, 3.2.d | ebgp-peering, bgp-path-selection, pbr-guest | Written |
| 5 | IP Services: Time, NAT, FHRP and Multicast | 3.3.a, 3.3.b, 3.3.c, 3.3.d | NTP, NAT/PAT, HSRP and VRRP | Planned |
| 6 | QoS, SD-WAN and SD-Access | 1.2, 1.3, 1.4 | Reading MQC QoS policies | Planned |
| 7 | Virtualization: Hypervisors, VRF, Tunnels, LISP and VXLAN | 2.1, 2.2, 2.3 | VRF-Lite, GRE over IPsec | Planned |
| 8 | Network Assurance | 4.1 to 4.6 | Conditional debugs, NetFlow, SPAN, IP SLA | Planned |
| 9 | Securing the Enterprise Network | 5.1 to 5.4 | AAA, ACLs, CoPP | Planned |
| 10 | Automation and AI | 6.1 to 6.7 | EEM applets, reading Python and JSON | Planned |

After module 10: a timed 100-question ENCOR mock exam (120 minutes, weighted by
domain) and six topic exams, built the same way as the CCNA exams in
`exams/exams.json`.

## Modules written so far

### Module 1: Enterprise Campus Design, Trunking and EtherChannel

| Lesson | Title | Exam topics | Lab |
| --- | --- | --- | --- |
| 1.1 | Enterprise Campus Design | 1.1.a | none |
| 1.2 | High Availability in the Enterprise | 1.1.b | hsrp-gateway |
| 1.3 | 802.1Q Trunking and DTP in Depth | 3.1.a | none |
| 1.4 | Troubleshooting Trunks | 3.1.a | trunk-troubleshoot |
| 1.5 | EtherChannel: LACP, PAgP and Static | 3.1.b | none |
| 1.6 | Troubleshooting EtherChannels | 3.1.b | etherchannel-troubleshoot |

### Module 2: Spanning Tree in Depth: RSTP and MST

| Lesson | Title | Exam topics | Lab |
| --- | --- | --- | --- |
| 2.1 | Spanning Tree Revisited | 3.1.c | none |
| 2.2 | Rapid Spanning Tree (802.1w) | 3.1.c | none |
| 2.3 | Tuning the Spanning Tree Topology | 3.1.c | none |
| 2.4 | Protecting Spanning Tree | 3.1.c | rstp-tuning |
| 2.5 | Multiple Spanning Tree Concepts | 3.1.c | none |
| 2.6 | Configuring and Verifying MST | 3.1.c | mst-region |

### Module 3: Routing Concepts and Advanced OSPF

| Lesson | Title | Exam topics | Lab |
| --- | --- | --- | --- |
| 3.1 | How a Router Chooses a Route | 3.2.a | none |
| 3.2 | EIGRP and OSPF Compared | 3.2.a | none |
| 3.3 | OSPF Areas, LSAs and Area Types | 3.2.a, 3.2.b | none |
| 3.4 | Multi-Area OSPF, Adjacencies and Network Types | 3.2.b | ospf-multiarea |
| 3.5 | OSPF Summarization and Filtering | 3.2.b | ospf-summarization |
| 3.6 | OSPFv3 for IPv6 | 3.2.b | ospfv3 |

### Module 4: eBGP and Policy-Based Routing

| Lesson | Title | Exam topics | Lab |
| --- | --- | --- | --- |
| 4.1 | BGP Fundamentals | 3.2.c | none |
| 4.2 | Configuring and Troubleshooting eBGP | 3.2.c | ebgp-peering |
| 4.3 | BGP Path Attributes and Best Path Selection | 3.2.c | none |
| 4.4 | Prefix Lists and Route Maps | 3.2.c, 3.2.d | none |
| 4.5 | Influencing BGP Path Selection | 3.2.c | bgp-path-selection |
| 4.6 | Policy-Based Routing | 3.2.d | pbr-guest |

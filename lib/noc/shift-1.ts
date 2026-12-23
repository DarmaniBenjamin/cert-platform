import type { ShiftScenario } from "./engine";
import { HARBOUR_LAB } from "./harbour-network";
import * as c from "@/lib/netsim/checks";

const POS = "10.0.10.20";

/** Shift 1: a Friday night at Harbour & Pine Market, your first night on the NOC rotation. */
export const SHIFT_1: ShiftScenario = {
  id: "harbour-friday",
  title: "Your first night on the NOC",
  company: "Harbour & Pine Market",
  clockStart: 17 * 60,
  day: "Fri",
  speed: 10,
  lab: HARBOUR_LAB,
  ackTarget: 60,
  people: {
    renee: { name: "Renee Alleyne", role: "IT Manager" },
    marcus: { name: "Marcus Joseph", role: "Senior Network Engineer (on call)" },
    tasha: { name: "Tasha Mitchell", role: "Store Manager, Bayside" },
    devon: { name: "Devon Greaves", role: "Store Manager, Harbourfront" },
    carib: { name: "Carib Fibre NOC", role: "Carrier" },
    vendor: { name: "ScanRight Support", role: "Handheld vendor" },
  },
  sites: [
    { id: "hq", name: "Head office", devices: ["hqr", "hqsw", "possrv", "nms"] },
    { id: "bayside", name: "Bayside (Store 1)", devices: ["s1r", "s1sw", "t11", "t12", "t13", "hh1", "hh2", "hh3"] },
    { id: "harbourfront", name: "Harbourfront (Store 2)", devices: ["s2r", "s2sw", "t21", "t22"] },
  ],
  consoleDevices: ["hqr", "s1r", "s2r", "hqsw", "s1sw", "s2sw", "nms", "t11", "hh3", "t21"],
  poweredOn: ["t11", "t12", "t13"],
  workstation: "nms",
  management: { hqr: "10.0.10.1", hqsw: "10.0.10.2", s1r: "10.1.10.1", s1sw: "10.1.10.2", s2r: "10.2.10.1", s2sw: "10.2.10.2" },
  oob: ["hqr", "s1r", "s2r"],
  login: { user: "noc", password: "Noc-Shift-2026" },
  oobServer: { address: "10.0.10.60", user: "oob", password: "Cons0le-4G!" },
  vault: [
    { name: "Network devices (SSH)", url: "Routers and switches at every site", user: "noc", secret: "Noc-Shift-2026", note: "Privilege 15. Every change goes in the ticket notes." },
    { name: "Console server OOB-CS1", url: "10.0.10.60 (4G console server)", user: "oob", secret: "Cons0le-4G!", note: "Port 1 HQ-R1, port 2 S1-R1, port 3 S2-R1. Use it when SSH can't reach a router." },
    { name: "Carib Fibre carrier portal", url: "Account HP-20417", user: "harbourpine-noc", secret: "Ask Renee", note: "Circuits: CIR-1104 (Bayside), CIR-2210 (Harbourfront). Escalate from the ticket." },
    { name: "ServiceDesk", url: "helpdesk.harbourpine.local", user: "you", secret: "Single sign-on", note: "You're already signed in on this workstation." },
  ],
  runbook: [
    {
      title: "Your first shift",
      lines: [
        "1. Read the handover email from the last engineer and check the change calendar for tonight's changes.",
        "2. Open Netwatch (monitoring) and keep it on screen. Every alert opens a ticket in ServiceDesk.",
        "3. When a ticket opens: acknowledge it straight away, so the team and the stores know someone has it.",
        "4. Investigate, fix or escalate, write notes as you go, then resolve with the real root cause.",
        "5. Not sure? It's fine to call Marcus (on call), but try the runbook first.",
      ],
    },
    {
      title: "Logging in to the network",
      lines: [
        "Credentials are in the Vault app on your desktop. Never paste them into tickets or emails.",
        "SSH: open the SSH Client, double-click a saved session (or type noc@<address> in Quick connect), then log in as noc.",
        "From the Terminal you can also type: ssh noc@10.1.10.1",
        "If SSH times out, the device is cut off from HQ. Use its out-of-band console session (console server OOB-CS1, login oob).",
      ],
    },
    {
      title: "Where to look",
      lines: [
        "Interface down?           show ip interface brief · show interfaces description (circuit IDs are in the descriptions)",
        "Store unreachable?        show ip ospf neighbor · show ip route · show ip ospf interface brief",
        "DHCP problems?            show ip dhcp pool · show ip dhcp binding · show running-config | include dhcp",
        "App fails but ping works? show access-lists · show ip interface <interface> (look for an access list applied)",
        "Something changed?        check the change calendar, then show running-config on that device",
      ],
    },
    {
      title: "Who fixes what",
      lines: [
        "We fix: anything configured on our routers and switches.",
        "Carib Fibre (carrier) fixes: the circuits between sites. Interface down/down with no change on our side = call the carrier with the circuit ID.",
        "ScanRight fixes: the handheld scanners themselves.",
        "Informational alerts (UPS self-tests, scheduled jobs): acknowledge, note it and close as informational.",
      ],
    },
    {
      title: "Automation",
      lines: [
        "Scripts are in the Code app (noc-scripts). site_check.py gives a quick picture of every router.",
        "Put the noc password from the Vault into PASSWORD at the top of a script before you run it. Don't save it in shared files.",
      ],
    },
  ],
  domain: "harbourpine.local",
  files: [
    {
      name: "site_check.py",
      content: `# Quick health check of every router: interfaces and OSPF neighbours.
# Run it at the start of a shift, or whenever you want a fast picture of the network.
from netmiko import ConnectHandler

USERNAME = "noc"
PASSWORD = ""  # the noc password from the Vault (Network devices)

if not PASSWORD:
    raise SystemExit("Set PASSWORD first: open the Vault, copy the Network devices password and paste it between the quotes.")

ROUTERS = {
    "HQ-R1": "10.0.10.1",
    "S1-R1": "10.1.10.1",
    "S2-R1": "10.2.10.1",
}

for name, host in ROUTERS.items():
    print(f"===== {name} ({host}) =====")
    try:
        conn = ConnectHandler(device_type="cisco_ios", host=host, username=USERNAME, password=PASSWORD)
    except Exception as error:
        print(f"  UNREACHABLE: {error}")
        continue
    print(conn.send_command("show ip interface brief"))
    print(conn.send_command("show ip ospf neighbor"))
    conn.disconnect()
`,
    },
    {
      name: "dhcp_usage.py",
      content: `# How full is each store's DHCP pool?
from netmiko import ConnectHandler

USERNAME = "noc"
PASSWORD = ""  # the noc password from the Vault (Network devices)

conn = ConnectHandler(device_type="cisco_ios", host="10.1.10.1", username=USERNAME, password=PASSWORD)
print(conn.send_command("show ip dhcp pool"))
print(conn.send_command("show ip dhcp binding"))
conn.disconnect()
`,
    },
    {
      name: "README.md",
      content: `# NOC scripts

Python 3 with netmiko. Every router and switch accepts SSH as user noc
(password in the Vault: never commit it to a shared file).
Select a file and press Run (or Ctrl+Enter). Edit them, or write your own.
`,
    },
  ],

  intro: {
    story: [
      "You've spent eight months on the Harbour & Pine helpdesk: password resets, printers, the odd till that won't turn on.",
      "Three weeks ago, on a busy Saturday, Harbourfront's tills went offline while the network team was at a conference. You didn't wait for a callback. You logged into the store router, found the uplink someone had shut down during a cleanup, brought it back and had the store trading again in twenty minutes.",
      "You've since passed your CCNA. On Monday, Renee Alleyne, the IT manager, asked if you'd like to join the network team's night rotation in the NOC. You said yes.",
      "Tonight is your first shift: Friday evening, from 5 pm until the stores close, the busiest night of the week. Marcus Joseph, the senior network engineer, is on call if you really need him, but he's at his daughter's recital, so try to handle what you can yourself.",
    ],
    tips: [
      "Alerts come from the monitoring system and open tickets. Acknowledge new tickets quickly so the team knows someone is on it.",
      "You're new to the network side, so you've been given a runbook on the team wiki and access to the team Vault (where the router logins live). Read the runbook first: it's in the browser's bookmarks.",
      "Your workstation is a desktop like the one at work: the browser has the monitoring system, the helpdesk, the change calendar, the wiki and your email. Terminal, the SSH client, the code editor and the Vault are on the taskbar.",
      "Investigate over SSH: show ip interface brief, show ip ospf neighbor, show ip route, show running-config, show ip dhcp binding, show access-lists, ping. If a store is cut off, SSH can't reach it either: use its out-of-band console session.",
      "Fix what you can. Escalate what isn't yours to fix: the carrier owns the circuits between the sites.",
      "Check the change calendar. A lot of night-time problems start with a day-time change.",
      "Write notes the next shift can follow, pick the real root cause, then resolve. A ticket can't close while its alerts are still active.",
    ],
  },

  monitors: [
    { id: "s1-reach", source: "S1-R1", site: "bayside", severity: "critical", message: "Bayside store router not responding to ping", failing: (_, s) => !s.reaches("nms", "10.1.10.1") },
    { id: "s2-reach", source: "S2-R1", site: "harbourfront", severity: "critical", message: "Harbourfront store router not responding to ping", failing: (_, s) => !s.reaches("nms", "10.2.10.1") },
    { id: "wan1", source: "HQ-R1 Gi0/1", site: "bayside", severity: "major", message: "Interface down (CIR-1104 to Bayside)", failing: (lab) => !c.ifaceUp("hqr", "GigabitEthernet0/1")(lab) },
    { id: "wan2", source: "HQ-R1 Gi0/2", site: "harbourfront", severity: "major", message: "Interface down (CIR-2210 to Harbourfront)", failing: (lab) => !c.ifaceUp("hqr", "GigabitEthernet0/2")(lab) },
    { id: "ospf", source: "HQ-R1", site: "hq", severity: "major", message: "OSPF neighbor count below 2", failing: (lab) => !c.ospfFull("hqr", 2)(lab) },
    { id: "pos-b", source: "TILL-B1", site: "bayside", severity: "critical", message: "POS transaction test failed (POS-SRV tcp/8443)", failing: (_, s) => !s.tcp("t11", POS, 8443) },
    { id: "pos-h", source: "TILL-H1", site: "harbourfront", severity: "critical", message: "POS transaction test failed (POS-SRV tcp/8443)", failing: (_, s) => !s.tcp("t21", POS, 8443) },
    {
      id: "scan3",
      source: "SCAN-B3",
      site: "bayside",
      severity: "minor",
      message: "Handheld has no IP address (DHCP failed)",
      failing: (lab, s) => {
        const ip = lab.devices.hh3.pc!.ip;
        return s.hasFlag("scanners") && (!ip || ip.startsWith("169.254."));
      },
    },
    { id: "ups", source: "HQ-UPS1", site: "hq", severity: "info", message: "Battery self-test started (scheduled monthly test)", failing: (_, s) => s.hasFlag("ups") && !s.ticketFor("ups")?.resolvedAt },
  ],

  incidents: [
    {
      id: "dhcp",
      site: "bayside",
      owns: ["scan3"],
      cause: "dhcp",
      replies: {
        vendor:
          "Hi, ScanRight here. When we installed the scanners we asked for .1 to .249 to be kept free for our label printers, but you only have four printers. Reserve a small range for them and give the rest back to the pool.",
        oncall: "Marcus: Check the pool on S1-R1. show ip dhcp pool and show ip dhcp binding will tell you how many addresses are left. Look at what's excluded.",
      },
      debrief: {
        what: "Three new handheld scanners joined Bayside's network, but only two of them got an address.",
        why: "S1-R1 excluded 10.1.10.1–10.1.10.249 from its DHCP pool, leaving only five addresses (.250–.254). Three tills and two scanners used them up, so the third scanner fell back to a 169.254.x.x (APIPA) address.",
        fix: ["S1-R1(config)# no ip dhcp excluded-address 10.1.10.1 10.1.10.249", "S1-R1(config)# ip dhcp excluded-address 10.1.10.1 10.1.10.20", "The scanner retries DHCP on its own (or run ipconfig /renew on SCAN-B3)."],
      },
    },
    {
      id: "ups",
      site: "hq",
      owns: ["ups"],
      cause: "noise",
      debrief: {
        what: "The head-office UPS reported its scheduled monthly battery self-test.",
        why: "It's an informational alert: nothing is broken. Real monitoring systems are full of these, and part of NOC work is recognising them, acknowledging them and moving on.",
        fix: ["Acknowledge, note that it was the scheduled self-test, close it as informational (no action)."],
      },
    },
    {
      id: "circuit",
      site: "harbourfront",
      owns: ["wan2", "s2-reach", "pos-h", "ospf"],
      cause: "carrier",
      escalateTo: "carrier",
      replies: {
        carrier:
          "Carib Fibre NOC: Thanks, we've opened CF-88231. We can see loss of light on CIR-2210 at our Harbourfront cabinet; looks like roadworks cut the fibre. A crew is on the way. We'll let you know when it's restored.",
        oncall: "Marcus: If Gi0/2 is down/down and nothing changed on our side, it's the circuit. Raise it with Carib Fibre, the circuit ID is in the interface description.",
      },
      repair: {
        action: "restore-cir2210",
        after: 40,
        message: { from: "carib", subject: "CF-88231: CIR-2210 restored", text: "Carib Fibre NOC: CF-88231: the fibre has been spliced and CIR-2210 is back up. Please confirm on your side." },
      },
      debrief: {
        what: "Harbourfront dropped off the network completely: the router, the tills and the OSPF neighbour.",
        why: "HQ-R1 Gi0/2 went down/down (not administratively down) with no change on our side: the carrier circuit CIR-2210 had failed. Nothing you could configure would fix a cut fibre; the job was to confirm it was the circuit and escalate it to the carrier with the circuit ID.",
        fix: ["show ip interface brief on HQ-R1: Gi0/2 down/down.", "show interfaces description: CIR-2210, Carib Fibre.", "Escalate to the carrier, then confirm the interface, OSPF and the tills once they restore it."],
      },
    },
    {
      id: "ospf",
      site: "harbourfront",
      owns: ["ospf", "s2-reach", "pos-h"],
      cause: "ospf",
      replies: {
        oncall: "Marcus: The circuit is up but there's no neighbour? Check what changed on S2-R1 today. show ip ospf interface brief will show you which interfaces are passive.",
        carrier: "Carib Fibre NOC: CIR-2210 is clean on our side: no errors, no drops since the repair.",
      },
      debrief: {
        what: "Harbourfront went offline again, but this time the circuit was up.",
        why: "Change CHG-2207 added passive-interface default to S2-R1's OSPF process to stop hellos going out on the store LAN. That also made the WAN interface passive, so S2-R1 stopped sending hellos to HQ, the neighbourship dropped and HQ lost the route to the store.",
        fix: ["S2-R1# show ip ospf interface brief: Gi0/1 is passive.", "S2-R1(config)# router ospf 1", "S2-R1(config-router)# no passive-interface gigabitethernet0/1"],
      },
    },
    {
      id: "acl",
      site: "bayside",
      owns: ["pos-b"],
      cause: "acl",
      replies: {
        oncall: "Marcus: Ping working but the app failing usually means something is filtering by port. Security pushed a change to Bayside tonight; have a look at the ACL on S1-R1.",
        manager: "Renee: Thanks for the heads-up. Security did push their Bayside lockdown tonight; make sure the POS app still works.",
      },
      debrief: {
        what: "Bayside's tills could ping the POS server but card payments failed.",
        why: "Change CHG-2209 applied an inbound ACL on S1-R1's LAN that only allowed HTTPS (tcp/443) to POS-SRV. The POS application uses tcp/8443, so the ACL's final deny dropped it. ICMP was permitted, which is why ping still worked.",
        fix: ["S1-R1# show access-lists STORE1-LAN: no match for tcp 8443, hits on the deny.", "S1-R1(config)# ip access-list extended STORE1-LAN", "S1-R1(config-ext-nacl)# 25 permit tcp 10.1.10.0 0.0.0.255 host 10.0.10.20 eq 8443"],
      },
    },
  ],

  events: [
    {
      id: "welcome",
      at: 2,
      messages: [
        {
          from: "renee",
          subject: "Welcome to the NOC rotation",
          text: "Welcome to the NOC! I've added you to the team Vault: the router logins and the console server are in there. Before anything breaks, read the NOC runbook on the wiki (it's bookmarked in your browser). Everything's green at the moment. Shout if you need anything, but I trust you. That's why you're here.",
        },
        {
          from: "marcus",
          subject: "Handover: Friday night shift",
          text: "Handover from day shift: all three sites are up. Bayside gets three new handheld scanners tonight from ScanRight. Two changes are scheduled tonight, see the change calendar. The runbook on the wiki tells you who fixes what and which commands to start with. I'm on call but at my daughter's recital till about 9, so only call if you're stuck.",
        },
      ],
    },
    {
      id: "scanners",
      at: 25,
      starts: ["dhcp"],
      actions: ["power-scanners"],
      messages: [{ from: "tasha", subject: "Bayside: new scanner says No network", text: "Hi! The new scanners are here and the vendor just switched them on. Two are working but SCAN-B3 says \"No network\". Can someone look? We're doing price checks for tomorrow's sale." }],
    },
    { id: "ups", at: 95, starts: ["ups"], actions: ["ups-test"] },
    {
      id: "circuit",
      at: 170,
      starts: ["circuit"],
      actions: ["cut-cir2210"],
      messages: [{ from: "devon", subject: "URGENT: Harbourfront tills offline", text: "All our tills just went offline! Card machines say HOST UNREACHABLE. It's Friday night and the queue is out the door. Please help!" }],
    },
    {
      id: "ospf-change",
      at: 330,
      after: "circuit",
      delay: 35,
      starts: ["ospf"],
      actions: ["chg-2207"],
      messages: [{ from: "devon", subject: "Harbourfront tills down AGAIN", text: "Sorry to bother you again, the tills are down AGAIN. The fibre people said their line is fine this time." }],
    },
    {
      id: "acl-change",
      at: 480,
      after: "ospf",
      delay: 35,
      starts: ["acl"],
      actions: ["chg-2209"],
      messages: [{ from: "tasha", subject: "Bayside: card payments failing", text: "Cards are failing at all three tills: \"Cannot reach payment host\". Strange thing is the tills still show the server as online." }],
    },
  ],

  actions: {
    "power-scanners": (_, shift) => {
      shift.flag("scanners");
      for (const id of ["hh1", "hh2", "hh3"]) shift.powerOn(id);
    },
    "ups-test": (_, shift) => shift.flag("ups"),
    "cut-cir2210": (_, shift) => shift.cut("hqr", "GigabitEthernet0/2", true),
    "restore-cir2210": (_, shift) => shift.cut("hqr", "GigabitEthernet0/2", false),
    "chg-2207": (_, shift) => shift.push("s2r", ["router ospf 1", "passive-interface default", "exit"]),
    "chg-2209": (_, shift) =>
      shift.push("s1r", [
        "ip access-list extended STORE1-LAN",
        "10 permit udp any any eq bootps",
        "20 permit tcp 10.1.10.0 0.0.0.255 host 10.0.10.20 eq 443",
        "30 permit icmp 10.1.10.0 0.0.0.255 any",
        "40 deny ip any any",
        "exit",
        "interface gigabitethernet0/0",
        "ip access-group STORE1-LAN in",
        "exit",
      ]),
  },

  causes: [
    { id: "carrier", label: "Carrier circuit outage" },
    { id: "dhcp", label: "DHCP pool exhausted / excluded range too large" },
    { id: "ospf", label: "OSPF misconfiguration" },
    { id: "acl", label: "ACL blocking application traffic" },
    { id: "noise", label: "Informational: no action needed" },
    { id: "power", label: "Power or UPS failure" },
    { id: "hardware", label: "Faulty device, port or cable on our side" },
    { id: "self", label: "A change I made during this shift" },
    { id: "other", label: "Other" },
  ],

  changes: [
    { id: "CHG-2207", at: 330, event: "ospf-change", device: "S2-R1", title: "OSPF hardening: stop OSPF hellos on store LAN interfaces (passive-interface)", by: "K. Baptiste (day shift)" },
    { id: "CHG-2209", at: 480, event: "acl-change", device: "S1-R1", title: "Security: restrict Bayside LAN to POS traffic only (inbound ACL STORE1-LAN)", by: "Security team" },
  ],

  escalations: [
    { id: "carrier", label: "Carrier: Carib Fibre NOC", who: "carib" },
    { id: "vendor", label: "Vendor: ScanRight Support", who: "vendor" },
    { id: "oncall", label: "On-call: Marcus Joseph", who: "marcus" },
    { id: "manager", label: "Inform: Renee Alleyne (IT Manager)", who: "renee" },
  ],
  noHelp: {
    carrier: "Carib Fibre NOC: We've checked your circuits CIR-1104 and CIR-2210 and both are clean on our side. Nothing for us here.",
    vendor: "ScanRight Support: That's not one of our devices, sorry. We only support the handheld scanners.",
    oncall: "Marcus: Have a good look first: what does the alert say, what changed tonight, and what does the router show? You can do this.",
    manager: "Renee: Thanks for keeping me posted.",
  },
  closing: {
    from: "renee",
    subject: "Great first shift",
    text: "Quiet at last. Great first shift, thank you. Finish your notes and hit End shift when you're ready for the debrief.",
  },
};

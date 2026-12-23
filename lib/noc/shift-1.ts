import type { ShiftScenario } from "./engine";
import { HARBOUR_BASE, MONITORS } from "./harbour-common";

/** Day 5: Friday night at Harbour & Pine Market, the busiest night of the week, on your own. */
export const SHIFT_1: ShiftScenario = {
  id: "harbour-friday",
  title: "Friday night: the real deal",
  series: { day: 5, label: "Friday", help: "on-call only", blurb: "The busiest night of the week, five incidents, and Marcus only on the phone. Everything from Monday to Thursday, under pressure." },
  clockStart: 17 * 60,
  day: "Fri",
  speed: 10,
  ackTarget: 60,
  ...HARBOUR_BASE,
  intro: {
    story: [
      "It's Friday, the last night of your first week on the NOC rotation. Monday Marcus sat next to you. By Thursday you were working tickets on your own.",
      "Tonight is the real thing: Friday evening, from 5 pm until the stores close, the busiest night of the week. Marcus is on call but at his daughter's recital, so try to handle what you can yourself.",
      "There's no guide tonight. Use the runbook, the Vault, the change calendar and what you practised this week.",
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

  monitors: ["s1-reach", "s2-reach", "wan1", "wan2", "ospf", "pos-b", "pos-h", "scan3", "ups"].map((id) => MONITORS[id]),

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

  changes: [
    { id: "CHG-2207", at: 330, event: "ospf-change", device: "S2-R1", title: "OSPF hardening: stop OSPF hellos on store LAN interfaces (passive-interface)", by: "K. Baptiste (day shift)" },
    { id: "CHG-2209", at: 480, event: "acl-change", device: "S1-R1", title: "Security: restrict Bayside LAN to POS traffic only (inbound ACL STORE1-LAN)", by: "Security team" },
  ],

  closing: {
    from: "renee",
    subject: "Great first week",
    text: "Quiet at last. That was a proper Friday and you handled it. Finish your notes, then write your handover in ServiceDesk (Shift handover) to end the shift.",
  },
  handover: {
    prompt: "Five tickets tonight. List each one: what broke, why, what you did (or who you escalated to), and anything the weekend shift should keep an eye on.",
    example:
      "#4101 SCAN-B3 no IP: BAYSIDE pool excluded .1-.249, narrowed to .1-.20, scanner leased. #4102 UPS self-test, informational. #4103 Harbourfront down: CIR-2210 fibre cut, escalated to Carib Fibre (CF-88231), restored and confirmed. #4104 Harbourfront down again: CHG-2207 made S2-R1 Gi0/1 OSPF-passive, removed passive on Gi0/1, neighbour up; K. Baptiste to redo the change. #4105 Bayside cards failing: CHG-2209 ACL STORE1-LAN missed tcp/8443, added line 25. Watch Bayside payments tomorrow morning.",
  },
  learn: [
    { command: "show ip dhcp pool / show ip dhcp binding", what: "How many addresses a pool has left, and who has them." },
    { command: "show interfaces description", what: "Which circuit an interface is, and who to call." },
    { command: "show ip ospf interface brief", what: "Which interfaces are passive (no OSPF hellos)." },
    { command: "show access-lists", what: "Which ACL lines match and which are dropping traffic." },
    { command: "ip access-list extended NAME / 25 permit ...", what: "Insert one line into an ACL without rewriting it." },
  ],
};

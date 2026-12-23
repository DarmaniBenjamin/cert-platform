import type { NocShift, ShiftScenario } from "./engine";
import { HARBOUR_BASE, MONITORS, POS } from "./harbour-common";
import * as c from "@/lib/netsim/checks";

/*
 * Week 1 on the NOC: Monday to Thursday. Each night is small (one or two tickets, then a
 * handover) and a little harder than the night before, with less help each time, so by Friday
 * the student has done every part of the job at least once.
 */

const D = HARBOUR_BASE.domain;
const ticketOf = (s: NocShift, incident: string) => s.ticketFor(incident);
const resolved = (s: NocShift, incident: string) => ticketOf(s, incident)?.status === "resolved";
const cleared = (s: NocShift, incident: string) => {
  const ticket = ticketOf(s, incident);
  return !!ticket && s.alertsFor(ticket).every((alert) => alert.clearedAt !== null);
};
const handedOver = (s: NocShift) => !!s.state.handover;

const HANDOVER_STEP = {
  id: "handover",
  title: "Write your handover",
  text: "Last job of every shift: tell the next person what happened. Open ServiceDesk → Shift handover, write a few lines (ticket numbers, what you found, what you did, anything still open) and submit it. That ends the shift.",
  target: "browser",
  done: handedOver,
};

/* ---------------------------------------------------------------- Monday */

export const WEEK1_MON: ShiftScenario = {
  ...HARBOUR_BASE,
  id: "week1-mon",
  title: "Monday: your first shift, with Marcus beside you",
  series: { day: 1, label: "Monday", help: "fully guided", blurb: "One ticket, start to finish, with Marcus showing you each step: email, runbook, Vault, the ticket, SSH, the fix and your first handover." },
  clockStart: 18 * 60,
  day: "Mon",
  speed: 10,
  ackTarget: 900,
  intro: {
    story: [
      "You've spent eight months on the Harbour & Pine helpdesk: password resets, printers, the odd till that won't turn on.",
      "Three weeks ago, on a busy Saturday, Harbourfront's tills went offline while the network team was at a conference. You didn't wait for a callback. You found the uplink someone had shut down, brought it back and had the store trading again in twenty minutes.",
      "You've since passed your CCNA, and Renee Alleyne, the IT manager, asked if you'd like to join the network team's evening rotation in the NOC. You said yes.",
      "Tonight is your first shift. Monday evenings are quiet, and Marcus Joseph, the senior network engineer, is sitting next to you. He'll show you how a shift works, one step at a time.",
    ],
    tips: [
      "There's no rush tonight. Nothing is timed against you, and Marcus waits for you at every step.",
      "Marcus's notes appear at the top right of the screen. Each step finishes when you actually do it, and \"Show me how\" gives you the exact commands.",
      "The workstation is a desktop: the browser has monitoring, the helpdesk, the wiki and your email; the SSH client, Terminal, Code and the Vault are on the taskbar.",
    ],
  },
  monitors: ["s1-reach", "s2-reach", "wan1", "wan2", "pos-b", "pos-h", "till-b2"].map((id) => MONITORS[id]),
  incidents: [
    {
      id: "port",
      site: "bayside",
      owns: ["till-b2"],
      cause: "port-shut",
      replies: { oncall: "Marcus (next to you): Check the switch the till plugs into. show ip interface brief on S1-SW1: look for a port that isn't up/up." },
      debrief: {
        what: "TILL-B2 at Bayside couldn't take card payments.",
        why: "During CHG-2181 the day shift shut S1-SW1 Fa0/2 while they replaced the till's patch cable, then forgot to bring the port back. \"administratively down\" means someone typed shutdown: the cable and the till were fine.",
        fix: ["S1-SW1# show ip interface brief: Fa0/2 administratively down", "S1-SW1(config)# interface fastethernet0/2", "S1-SW1(config-if)# no shutdown", "Check: show ip interface brief (up/up), then the alert clears."],
      },
    },
  ],
  events: [
    {
      id: "welcome",
      at: 1,
      messages: [
        {
          from: "marcus",
          subject: "Handover: Monday evening",
          text: "Welcome! I'm sat right next to you tonight, so ask me anything. Handover from the day shift: all three sites up, one change done this afternoon (CHG-2181, a cable swap at Bayside). Start by reading the runbook on the wiki, then find your login in the Vault. After that we'll wait for something to come in. Something always does.",
        },
        { from: "renee", subject: "Welcome to the NOC rotation", text: "Welcome aboard! I've added you to the team Vault. Marcus will look after you this week. Enjoy it." },
      ],
    },
    {
      id: "till-port",
      at: 5,
      afterFlag: "guide:vault",
      delay: 8,
      starts: ["port"],
      actions: ["shut-b2"],
      messages: [{ from: "tasha", subject: "Bayside: counter 2 till offline", text: "Hi, TILL-B2 on counter 2 has said \"Payment host offline\" since the IT guy changed its cable this afternoon. The other tills are fine. Can someone look?" }],
    },
  ],
  actions: { "shut-b2": (_, shift) => shift.push("s1sw", ["interface fastethernet0/2", "shutdown", "exit"]) },
  changes: [{ id: "CHG-2181", at: 0, event: "welcome", device: "S1-SW1", title: "Replace damaged patch cable for TILL-B2 (port Fa0/2 shut during the work)", by: "J. Charles (day shift)" }],
  closing: { from: "marcus", subject: "Nice work", text: "That's the whole routine: alert, ticket, acknowledge, check changes, log in, find it, fix it, check it, note it, close it, hand over. Write your handover and we're done for tonight." },
  guide: [
    { id: "mail", title: "Read your email", text: "Every shift starts the same way: read the handover from the last shift. In Mail, open Marcus's email (Handover: Monday evening) and read it.", target: "mail", done: (s) => s.seen("read:marcus") },
    {
      id: "wiki",
      title: "Open the runbook",
      text: "The runbook is the team's instructions for the NOC. Open it from the desktop (Runbook) or the browser's bookmarks, and read \"Your first shift\" and \"Logging in to the network\".",
      target: "wiki",
      done: (s) => s.seen(`url:wiki.${D}`),
    },
    {
      id: "vault",
      title: "Find your login in the Vault",
      text: "Helpdesk staff don't know the router passwords, and you shouldn't need to remember them. Open the Vault and find the Network devices login. You'll use it in a minute.",
      how: ["Open Vault (taskbar or desktop)", "Network devices (SSH): user noc, click Show or Copy for the password"],
      target: "vault",
      done: (s) => s.seen("app:vault"),
    },
    {
      id: "ticket",
      title: "Wait for the ticket",
      text: "Marcus: \"Something will come in soon. When the notification pops up at the bottom right, click it.\" The monitoring system opened a ticket by itself. Read it: what's broken, and where?",
      target: "browser",
      done: (s) => !!ticketOf(s, "port") && s.seen(`url:helpdesk.${D}/ticket/${ticketOf(s, "port")!.id}`),
    },
    {
      id: "ack",
      title: "Acknowledge it",
      text: "Press Acknowledge on the ticket. Now the store and the team can see that someone owns it. Do this first, before you start investigating.",
      done: (s) => ticketOf(s, "port")?.ackAt != null,
    },
    { id: "nms", title: "Look at monitoring", text: "Open the Netwatch tab. Which site has a red check, and which device? (The ticket said TILL-B2's payment test is failing.)", target: "browser", done: (s) => s.seen(`url:nms.${D}`) },
    {
      id: "changes",
      title: "Check what changed today",
      text: "Marcus: \"Before you touch anything, ask: did something change today?\" Open the Change calendar in ServiceDesk. One change mentions TILL-B2.",
      target: "browser",
      done: (s) => s.seen(`url:helpdesk.${D}/changes`),
    },
    {
      id: "ssh",
      title: "Log in to the Bayside switch",
      text: "The change was on S1-SW1, the switch TILL-B2 plugs into. Open the SSH Client, double-click S1-SW1 and log in with the Vault login.",
      how: ["SSH Client → Saved sessions → S1-SW1", "login as: noc", "password: the Network devices password from the Vault (it doesn't show as you type)"],
      target: "ssh",
      done: (s) => s.seen("ssh:s1sw"),
    },
    {
      id: "brief",
      title: "Look at the ports",
      text: "Run show ip interface brief. Each line is one port with its Status and Protocol. A working port says up/up. Look for one that doesn't.",
      how: ["S1-SW1# show ip interface brief"],
      done: (s) => s.ran("s1sw", /^sh\w*\s+ip\s+int\w*\s+br/i),
    },
    {
      id: "status",
      title: "Find the till's port",
      text: "Fa0/2 says administratively down. \"Administratively\" means someone typed shutdown on it. show interfaces status shows the same thing as \"disabled\", plus the port's VLAN. It's a quick way to check one port.",
      how: ["S1-SW1# show interfaces status"],
      done: (s) => s.ran("s1sw", /^sh\w*\s+int\w*\s+stat/i),
    },
    {
      id: "fix",
      title: "Bring the port back",
      text: "The cable job is finished, so the port should be on. Go into configuration mode, select Fa0/2 and turn it back on.",
      how: ["S1-SW1# configure terminal", "S1-SW1(config)# interface fastethernet0/2", "S1-SW1(config-if)# no shutdown", "S1-SW1(config-if)# end"],
      done: (s) => c.ifaceUp("s1sw", "FastEthernet0/2")(s.lab),
    },
    {
      id: "verify",
      title: "Check it worked",
      text: "Never assume a fix worked. Run show ip interface brief again (Fa0/2 should be up/up), then look at Netwatch: the alert clears on its next check.",
      how: ["S1-SW1# show ip interface brief", "Netwatch: the TILL-B2 alert turns green"],
      done: (s) => cleared(s, "port"),
    },
    {
      id: "note",
      title: "Write a note on the ticket",
      text: "Add a note: what you found and what you did. Someone reading it tomorrow should understand it without asking you.",
      how: ["Example: S1-SW1 Fa0/2 was administratively down after CHG-2181 (cable swap). no shutdown, port up/up, till tested OK."],
      done: (s) => (ticketOf(s, "port")?.notes.length ?? 0) > 0,
    },
    {
      id: "resolve",
      title: "Resolve the ticket",
      text: "Pick the root cause (Switch port shut down) and write a one-line resolution, then Resolve.",
      done: (s) => resolved(s, "port"),
    },
    HANDOVER_STEP,
  ],
  handover: {
    prompt: "What came in tonight, what you found, what you did, and anything still open for the next shift.",
    example: "#4101 TILL-B2 at Bayside couldn't take cards: S1-SW1 Fa0/2 was left shut after CHG-2181 (cable swap). Re-enabled it (no shutdown), port up/up, till trading again. Nothing open.",
  },
  learn: [
    { command: "show ip interface brief", what: "Every interface on one screen: its IP, Status and Protocol. up/up is working." },
    { command: "show interfaces status", what: "On a switch: each port connected, notconnect or disabled, and its VLAN." },
    { command: "configure terminal → interface fa0/2", what: "Enter configuration mode, then select one port to change." },
    { command: "no shutdown", what: "Turns an administratively down interface back on." },
  ],
};

/* ---------------------------------------------------------------- Tuesday */

export const WEEK1_TUE: ShiftScenario = {
  ...HARBOUR_BASE,
  id: "week1-tue",
  title: "Tuesday: two small tickets",
  series: { day: 2, label: "Tuesday", help: "light guidance", blurb: "An alert that isn't a problem, and a till in the wrong VLAN. Marcus points you in the right direction; the commands are there if you need them." },
  clockStart: 18 * 60,
  day: "Tue",
  speed: 10,
  ackTarget: 600,
  intro: {
    story: [
      "Your second evening on the NOC. Marcus is at his own desk across the room tonight: he'll tell you what to look at, but you're driving.",
      "You'll get two tickets. One of them isn't really a problem at all, which is something you need to spot.",
    ],
    tips: [
      "Still no rush: nothing is timed against you tonight.",
      "Marcus's notes tell you what to do, not how. Press \"Show me how\" if you want the commands.",
      "New tonight: show vlan brief, and closing an alert as informational.",
    ],
  },
  monitors: ["s1-reach", "s2-reach", "wan1", "wan2", "pos-b", "pos-h", "till-h2", "ups"].map((id) => MONITORS[id]),
  incidents: [
    {
      id: "ups",
      site: "hq",
      owns: ["ups"],
      cause: "noise",
      replies: { oncall: "Marcus: Read it again. Does it say anything failed? Check \"Who fixes what\" in the runbook." },
      debrief: {
        what: "The head-office UPS reported its scheduled monthly battery self-test.",
        why: "It's an informational alert: nothing is broken. Recognising these, closing them with a short note and moving on is part of the job.",
        fix: ["Acknowledge, note \"scheduled monthly UPS self-test\", resolve as Informational: no action needed."],
      },
    },
    {
      id: "vlan",
      site: "harbourfront",
      owns: ["till-h2"],
      cause: "vlan",
      replies: { oncall: "Marcus: A port can be up/up and still be wrong. Check which VLAN Fa0/2 is in on S2-SW1: show vlan brief." },
      debrief: {
        what: "TILL-H2 at Harbourfront couldn't reach the payment server.",
        why: "CHG-2190 was meant to move Fa0/3 (the back-office PC) into VLAN 20, but it was applied to Fa0/2, the till's port. The port was up/up, but in VLAN 20 the till can't reach its gateway in VLAN 1.",
        fix: ["S2-SW1# show vlan brief: Fa0/2 listed under VLAN 20", "S2-SW1(config)# interface fastethernet0/2", "S2-SW1(config-if)# switchport access vlan 1", "Leave Fa0/3 to the change owner and mention CHG-2190 in your note."],
      },
    },
  ],
  events: [
    {
      id: "welcome",
      at: 1,
      messages: [
        {
          from: "marcus",
          subject: "Handover: Tuesday evening",
          text: "Evening! Day shift says all quiet. One change this afternoon at Harbourfront (CHG-2190). Same routine as yesterday: email, change calendar, then wait. I'm across the room if you need me.",
        },
      ],
    },
    { id: "ups", at: 5, afterFlag: "guide:start", delay: 6, starts: ["ups"], actions: ["ups-test"] },
    {
      id: "vlan",
      at: 20,
      after: "ups",
      delay: 15,
      starts: ["vlan"],
      actions: ["chg-2190"],
      messages: [{ from: "devon", subject: "Harbourfront: TILL-H2 not working", text: "TILL-H2 says it can't reach the payment server. TILL-H1 is fine. Your IT guy was in the back office this afternoon setting up the new PC, could that be it?" }],
    },
  ],
  actions: {
    "ups-test": (_, shift) => shift.flag("ups"),
    "chg-2190": (_, shift) => shift.push("s2sw", ["interface fastethernet0/2", "switchport access vlan 20", "exit"]),
  },
  changes: [{ id: "CHG-2190", at: 0, event: "welcome", device: "S2-SW1", title: "Move back-office PC port Fa0/3 into VLAN 20 (new office VLAN)", by: "J. Charles (day shift)" }],
  closing: { from: "marcus", subject: "Good night's work", text: "Both done. Spotting the one that wasn't a problem is just as important as fixing the one that was. Write your handover and you're done." },
  guide: [
    { id: "start", title: "Start the shift", text: "Same routine as yesterday: read the handover email, then check the change calendar.", target: "mail", done: (s) => s.seen(`url:mail.${D}`) && s.seen(`url:helpdesk.${D}/changes`) },
    {
      id: "ups",
      title: "An alert. Is it a problem?",
      text: "A UPS alert just came in. Read it carefully, then check \"Who fixes what\" in the runbook. Not every alert means something is broken.",
      how: ["Acknowledge the ticket", "Note: scheduled monthly UPS self-test, no action", "Resolve with cause \"Informational: no action needed\""],
      done: (s) => resolved(s, "ups"),
    },
    { id: "ack", title: "A second ticket", text: "A till at Harbourfront. Acknowledge it first, then read what the store says and look at today's change.", done: (s) => ticketOf(s, "vlan")?.ackAt != null },
    {
      id: "look",
      title: "Investigate the switch",
      text: "The change was on S2-SW1. Log in and check TILL-H2's port (Fa0/2): is it up, and which VLAN is it in?",
      how: ["SSH Client → S2-SW1, log in as noc", "S2-SW1# show interfaces status", "S2-SW1# show vlan brief"],
      target: "ssh",
      done: (s) => s.ran("s2sw", /^sh\w*\s+vl\w*/i),
    },
    {
      id: "fix",
      title: "Put the till back in its VLAN",
      text: "The change was for Fa0/3 but landed on Fa0/2. Put Fa0/2 back in VLAN 1. Leave Fa0/3 alone: redoing the change is the change owner's job.",
      how: ["S2-SW1# configure terminal", "S2-SW1(config)# interface fastethernet0/2", "S2-SW1(config-if)# switchport access vlan 1", "S2-SW1(config-if)# end", "S2-SW1# show vlan brief"],
      done: (s) => s.tcp("t22", POS, 8443),
    },
    {
      id: "close",
      title: "Note it and close it",
      text: "When the alert clears, add a note that mentions CHG-2190 (so the day shift knows their change needs redoing) and resolve it with the right cause.",
      done: (s) => resolved(s, "vlan"),
    },
    HANDOVER_STEP,
  ],
  handover: {
    prompt: "Both tickets: what they were and what you did. Is there anything the day shift needs to follow up?",
    example: "#4101 HQ-UPS1 monthly self-test, informational, closed. #4102 TILL-H2 couldn't reach POS: CHG-2190 put S2-SW1 Fa0/2 (the till) in VLAN 20 instead of Fa0/3. Moved Fa0/2 back to VLAN 1, till OK. Day shift: CHG-2190 still needs doing on Fa0/3.",
  },
  learn: [
    { command: "show vlan brief", what: "Every VLAN and the ports in it. The fastest way to spot a port in the wrong VLAN." },
    { command: "switchport access vlan 1", what: "Puts an access port into a VLAN." },
    { command: "Informational alerts", what: "Read, note and close. Not every alert is a fault." },
  ],
};

/* ---------------------------------------------------------------- Wednesday */

export const WEEK1_WED: ShiftScenario = {
  ...HARBOUR_BASE,
  id: "week1-wed",
  title: "Wednesday: not ours to fix",
  series: { day: 3, label: "Wednesday", help: "hints only", blurb: "A whole store drops off the network. Find out why, work out whose problem it is, escalate it properly and check the fix yourself. Then your first script." },
  clockStart: 18 * 60,
  day: "Wed",
  speed: 10,
  ackTarget: 240,
  intro: {
    story: [
      "Wednesday. Marcus is in a meeting for the first part of the evening, so you start on your own. He's left you a few notes in case you get stuck.",
      "Tonight's lesson: some problems aren't yours to fix. Your job is to prove where the fault is and get the right people working on it.",
    ],
    tips: [
      "Marcus's notes are hints now: the steps say what to aim for, \"Show me how\" still has the commands.",
      "When a store is cut off you can't SSH to it. Look from the other end of the link, or use the out-of-band console.",
      "New tonight: show interfaces description, escalating to the carrier, and running a Python script.",
    ],
  },
  monitors: ["s1-reach", "s2-reach", "wan1", "wan2", "ospf", "pos-b", "pos-h"].map((id) => MONITORS[id]),
  incidents: [
    {
      id: "circuit",
      site: "bayside",
      owns: ["wan1", "s1-reach", "pos-b", "ospf"],
      cause: "carrier",
      escalateTo: "carrier",
      replies: {
        carrier: "Carib Fibre NOC: Thanks, ticket CF-87102 opened. We have a power fault at our Bayside street cabinet affecting CIR-1104. An engineer is on site; we'll update you when it's restored.",
        oncall: "Marcus (from his meeting): Look at it from HQ-R1. If Gi0/1 is down/down and nobody changed anything, it's the circuit. The ID is in the description.",
      },
      repair: {
        action: "restore-cir1104",
        after: 40,
        message: { from: "carib", subject: "CF-87102: CIR-1104 restored", text: "Carib Fibre NOC: CF-87102: power restored at the cabinet, CIR-1104 is back up. Please confirm on your side." },
      },
      debrief: {
        what: "Bayside dropped off the network completely: router, tills and its OSPF neighbour.",
        why: "HQ-R1 Gi0/1 went down/down (not administratively down) with no change on our side, so the carrier circuit CIR-1104 had failed. A power fault at the carrier's cabinet isn't something we can configure our way out of: the job was to show it was the circuit and escalate it with the circuit ID.",
        fix: ["HQ-R1# show ip interface brief: Gi0/1 down/down", "HQ-R1# show interfaces description: CIR-1104 (Carib Fibre)", "Escalate to Carib Fibre from the ticket", "After the repair: show ip ospf neighbor on HQ-R1, then the alerts clear"],
      },
    },
  ],
  events: [
    {
      id: "welcome",
      at: 1,
      messages: [{ from: "marcus", subject: "Handover: Wednesday evening", text: "No changes today. I'm in a meeting until about 7, so you're on your own for a bit. The notes at the top right are hints if you need them. You've got this." }],
    },
    {
      id: "circuit",
      at: 30,
      starts: ["circuit"],
      actions: ["cut-cir1104"],
      messages: [{ from: "tasha", subject: "URGENT: Bayside tills all offline", text: "Every till at Bayside just went offline at once, and the scanners too. Card machines say HOST UNREACHABLE. Help!" }],
    },
  ],
  actions: {
    "cut-cir1104": (_, shift) => shift.cut("hqr", "GigabitEthernet0/1", true),
    "restore-cir1104": (_, shift) => shift.cut("hqr", "GigabitEthernet0/1", false),
  },
  changes: [],
  closing: { from: "marcus", subject: "Back from my meeting", text: "Saw the Bayside ticket: textbook. You proved it was the circuit, gave the carrier the ID and checked it yourself afterwards. Run the site check if you haven't, then write your handover." },
  guide: [
    { id: "wait", title: "Start the shift", text: "Read Marcus's email. No changes today, so if something breaks, it probably isn't us.", target: "mail", done: (s) => s.seen(`url:mail.${D}`) },
    {
      id: "look",
      title: "Bayside is offline. Where do you look?",
      text: "Acknowledge the ticket. You can't SSH to Bayside (try it: it times out). Look from the other end of the link instead: which interface on HQ-R1 goes to Bayside, and what state is it in?",
      how: ["SSH Client → HQ-R1, log in as noc", "HQ-R1# show ip interface brief", "HQ-R1# show interfaces description"],
      target: "ssh",
      done: (s) => s.ran("hqr", /^sh\w*\s+int\w*\s+desc/i) || (s.ran("hqr", /^sh\w*\s+ip\s+int\w*\s+br/i) && ticketOf(s, "circuit")?.ackAt != null),
    },
    {
      id: "escalate",
      title: "Whose problem is it?",
      text: "Gi0/1 is down/down, not administratively down, and nothing changed today. Check \"Who fixes what\" in the runbook, then escalate from the ticket. Put the circuit ID in your note.",
      how: ["Ticket → Escalate → Carrier: Carib Fibre NOC", "Note: HQ-R1 Gi0/1 down/down, CIR-1104, no changes on our side"],
      done: (s) => !!ticketOf(s, "circuit")?.escalations.some((item) => item.to === "carrier"),
    },
    {
      id: "confirm",
      title: "Check their fix yourself",
      text: "When Carib Fibre emails that it's restored, don't just take their word for it. Check the interface and the OSPF neighbour, wait for the alerts to clear, then resolve.",
      how: ["HQ-R1# show ip interface brief (Gi0/1 up/up)", "HQ-R1# show ip ospf neighbor (2.2.2.2 FULL)"],
      done: (s) => resolved(s, "circuit"),
    },
    {
      id: "python",
      title: "Before you go: run the site check",
      text: "Open Code, put the noc password from the Vault into site_check.py and press Run. It logs into every router and shows its interfaces and OSPF neighbours: a 10-second health check for the end of a shift.",
      how: ["Code → site_check.py", "PASSWORD = \"(paste from the Vault)\"", "Run (or Ctrl+Enter)"],
      target: "code",
      done: (s) => s.seen("python"),
    },
    HANDOVER_STEP,
  ],
  handover: {
    prompt: "The outage: when it started, what you found, who you escalated to (with their reference) and how you confirmed it was fixed. Add what the site check showed.",
    example: "#4101 Bayside offline 18:05: HQ-R1 Gi0/1 down/down, CIR-1104, no changes our side. Escalated to Carib Fibre (CF-87102, cabinet power fault). Restored, Gi0/1 up/up, OSPF FULL with 2.2.2.2, tills OK. Site check: all three routers up, all neighbours FULL.",
  },
  learn: [
    { command: "show interfaces description", what: "What each interface connects to: circuit IDs and who owns them." },
    { command: "down/down vs administratively down", what: "down/down with no change on our side points at the link or the carrier; administratively down means someone typed shutdown." },
    { command: "show ip ospf neighbor", what: "Confirms the routers are talking again after a repair." },
    { command: "site_check.py", what: "Python (netmiko) logging into every router: the same show commands, automated." },
  ],
};

/* ---------------------------------------------------------------- Thursday */

export const WEEK1_THU: ShiftScenario = {
  ...HARBOUR_BASE,
  id: "week1-thu",
  title: "Thursday: on your own",
  series: { day: 4, label: "Thursday", help: "on your own", blurb: "No guide tonight, just the runbook and Marcus at the end of a message. A quick one to warm up, then a change that broke routing to a store." },
  clockStart: 18 * 60,
  day: "Thu",
  speed: 10,
  ackTarget: 120,
  intro: {
    story: [
      "Thursday. Marcus has gone home and is on call. There's no guide tonight: you have the runbook, the Vault and the change calendar, and you can message Marcus from a ticket if you're stuck.",
      "Two tickets. The first is something you've fixed before. The second is a change that went wrong, and you'll need to find a way in to the router.",
    ],
    tips: [
      "Acknowledge tickets within a couple of minutes of shift time: the debrief checks it from tonight.",
      "If SSH to a router's normal address times out, try another of its addresses, or the out-of-band console (its own login is in the Vault).",
      "Stuck? Escalate to On-call: Marcus from the ticket. He'll give you a hint, not the answer.",
    ],
  },
  monitors: ["s1-reach", "s2-reach", "wan1", "wan2", "ospf", "pos-b", "pos-h", "till-b3"].map((id) => MONITORS[id]),
  incidents: [
    {
      id: "port",
      site: "bayside",
      owns: ["till-b3"],
      cause: "port-shut",
      replies: { oncall: "Marcus: You did this on Monday. Which switch does the till plug into, and what state is its port in?" },
      debrief: {
        what: "TILL-B3 at Bayside stopped taking payments.",
        why: "CHG-2196 shut every unused port on S1-SW1 as a security clean-up, but the list included Fa0/3, which is TILL-B3's port. It was administratively down.",
        fix: ["S1-SW1# show interfaces status: Fa0/3 disabled", "S1-SW1(config)# interface fastethernet0/3", "S1-SW1(config-if)# no shutdown", "Note CHG-2196 so the security team fixes their port list."],
      },
    },
    {
      id: "route",
      site: "bayside",
      owns: ["s1-reach", "pos-b", "till-b3"],
      cause: "routing",
      replies: {
        oncall: "Marcus: The OSPF neighbour is up but HQ can't reach the store LAN? Then HQ hasn't been told about that network. What did tonight's change on S1-R1 touch? You can SSH to its WAN address, 10.255.1.2, or use the OOB console.",
        carrier: "Carib Fibre NOC: CIR-1104 is clean on our side: no errors, no drops.",
      },
      debrief: {
        what: "Bayside's store LAN became unreachable from HQ: the router's LAN address, the tills and the payments, even though the circuit and the OSPF neighbour stayed up.",
        why: "CHG-2198 tidied S1-R1's OSPF configuration and removed network 10.1.10.0 0.0.0.255 area 0. S1-R1 stopped advertising the store LAN, so HQ-R1 had no route to 10.1.10.0/24. The neighbour was still FULL because the WAN network was still in OSPF. SSH to 10.1.10.1 timed out for the same reason; 10.255.1.2 (the WAN side) or the console server still worked.",
        fix: ["HQ-R1# show ip route: no 10.1.10.0/24", "SSH noc@10.255.1.2 (or OOB S1-R1)", "S1-R1# show running-config | section ospf", "S1-R1(config)# router ospf 1", "S1-R1(config-router)# network 10.1.10.0 0.0.0.255 area 0"],
      },
    },
  ],
  events: [
    {
      id: "welcome",
      at: 1,
      messages: [{ from: "marcus", subject: "Handover: Thursday evening", text: "Two changes at Bayside today, both on the change calendar. I'm home and on call: message me from a ticket if you're stuck, but have a proper look first." }],
    },
    {
      id: "port",
      at: 15,
      starts: ["port"],
      actions: ["chg-2196"],
      messages: [{ from: "tasha", subject: "Bayside: TILL-B3 offline", text: "TILL-B3 can't take cards. The other two are fine. Nobody's touched it, honest!" }],
    },
    {
      id: "route",
      at: 60,
      after: "port",
      delay: 25,
      starts: ["route"],
      actions: ["chg-2198"],
      messages: [{ from: "tasha", subject: "Bayside: ALL tills offline now", text: "Now all three tills say Payment host unreachable. The router lights look normal. What's going on?" }],
    },
  ],
  actions: {
    "chg-2196": (_, shift) => shift.push("s1sw", ["interface fastethernet0/3", "shutdown", "exit"]),
    "chg-2198": (_, shift) => shift.push("s1r", ["router ospf 1", "no network 10.1.10.0 0.0.0.255 area 0", "exit"]),
  },
  changes: [
    { id: "CHG-2196", at: 15, event: "port", device: "S1-SW1", title: "Security: shut down unused switch ports (Fa0/3-Fa0/10, Fa0/14-Fa0/24)", by: "Security team" },
    { id: "CHG-2198", at: 60, event: "route", device: "S1-R1", title: "OSPF tidy-up: remove unused network statements", by: "K. Baptiste (day shift)" },
  ],
  closing: { from: "marcus", subject: "Ready for Friday", text: "Saw both tickets. The routing one is exactly the kind of thing that catches people out: the neighbour's up so it looks fine. You're ready for Friday. Write your handover." },
  handover: {
    prompt: "Both tickets and the changes behind them. Who needs to follow up on what?",
    example: "#4101 TILL-B3 offline: CHG-2196 shut S1-SW1 Fa0/3 (the till's port). no shutdown, till OK; security to fix their port list. #4102 Bayside LAN unreachable: CHG-2198 removed network 10.1.10.0 0.0.0.255 area 0 from S1-R1 OSPF. Added it back (via 10.255.1.2), route back on HQ-R1, tills OK. K. Baptiste to review the change.",
  },
  learn: [
    { command: "show ip route", what: "Whether a router knows how to reach a network. A missing route explains \"unreachable\" even when the links are up." },
    { command: "show running-config | section ospf", what: "Just the OSPF part of the configuration." },
    { command: "network 10.1.10.0 0.0.0.255 area 0", what: "Tells OSPF to advertise a network (using a wildcard mask)." },
    { command: "ssh noc@10.255.1.2 / OOB console", what: "Other ways in when a device's usual address is unreachable." },
  ],
};

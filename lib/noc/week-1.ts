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
    {
      id: "tasha-queue",
      at: 5,
      afterFlag: "guide:ack",
      delay: 30,
      unless: (s) => c.ifaceUp("s1sw", "FastEthernet0/2")(s.lab) || resolved(s, "port"),
      messages: [{ from: "tasha", subject: "Counter 2: queue update", text: "Quick update: the queue for counter 2 now reaches the bakery. Two customers have started discussing the weather. No pressure!" }],
    },
    {
      id: "tasha-ok",
      at: 5,
      afterFlag: "guide:verify",
      delay: 5,
      unless: (s) => resolved(s, "port"),
      messages: [{ from: "tasha", subject: "Counter 2 is back!", text: "It's working!! Counter 2 just took a card payment: a man bought fourteen coconuts. The queue is moving again. Thank you so much!" }],
    },
  ],
  actions: { "shut-b2": (_, shift) => shift.push("s1sw", ["interface fastethernet0/2", "shutdown", "exit"]) },
  changes: [{ id: "CHG-2181", at: 0, event: "welcome", device: "S1-SW1", title: "Replace damaged patch cable for TILL-B2 (port Fa0/2 shut during the work)", by: "J. Charles (day shift)" }],
  closing: { from: "marcus", subject: "Nice work", text: "That's the whole routine: alert, ticket, acknowledge, check changes, log in, find it, fix it, check it, note it, close it, hand over. Write your handover and we're done for tonight." },
  guide: [
    {
      id: "mail",
      title: "Read your email",
      text: "Every shift starts the same way: read the handover from the person before you. Open Mail and click Marcus's email, \"Handover: Monday evening\".",
      hints: ["Mail is on the desktop on the left, or the Mail tab in the browser.", "In Mail, the inbox is on the left. Click the email from Marcus Joseph."],
      target: "mail mail-marcus url-mail",
      done: (s) => s.seen("read:marcus"),
    },
    {
      id: "wiki",
      title: "Open the runbook",
      text: "The runbook is the team's instructions for the NOC: what to do, which commands, who to call. Open it and read \"Your first shift\" and \"Logging in to the network\". It takes two minutes and saves you twenty later.",
      hints: ["It's the Runbook icon on the desktop.", "Or use the \"Runbook (wiki)\" bookmark in the browser."],
      target: "wiki url-wiki",
      done: (s) => s.seen(`url:wiki.${D}`),
    },
    {
      id: "vault",
      title: "Find your login in the Vault",
      text: "Helpdesk staff don't get the router passwords, and on the network team nobody memorises them: they live in a password vault. Open the Vault and look at \"Network devices\". You'll need it in a minute.",
      hints: ["The Vault is the teal clock icon on the taskbar.", "Find the \"Network devices (SSH)\" entry: user noc, and Show or Copy for the password."],
      how: ["Open Vault (taskbar or desktop)", "Network devices (SSH): user noc, click Show or Copy for the password"],
      target: "vault vault-net",
      done: (s) => s.seen("app:vault"),
    },
    {
      id: "ticket",
      title: "Wait for the ticket",
      text: "Now we wait, the most NOC thing there is. When something breaks, the monitoring system opens a ticket by itself and a notification pops up at the bottom right. Click it and read the ticket: what's broken, and where?",
      hints: ["Nothing to do until the notification appears. Feel free to read the runbook meanwhile.", "When it pops up, click the \"ServiceDesk · New ticket\" notification. Missed it? ServiceDesk → Tickets."],
      target: "toast ticket-row",
      done: (s) => !!ticketOf(s, "port") && s.seen(`url:helpdesk.${D}/ticket/${ticketOf(s, "port")!.id}`),
    },
    {
      id: "ack",
      title: "Acknowledge it",
      text: "Press the yellow Acknowledge button on the ticket. It tells the store and the team \"someone's on it\", so nobody else starts on it and Tasha knows help is coming. Always do this first, before you investigate.",
      hints: ["It's the big yellow button near the top of the ticket."],
      target: "ack",
      done: (s) => ticketOf(s, "port")?.ackAt != null,
    },
    {
      id: "nms",
      title: "Look at monitoring",
      text: "Open the Netwatch tab. It shows every site and every check. Find the red one: which site, and which device? Everything else being green tells you something too: the store's network is up, only one till is affected.",
      hints: ["Netwatch is the first tab in the browser, or the Monitoring bookmark."],
      target: "url-nms",
      done: (s) => s.seen(`url:nms.${D}`),
    },
    {
      id: "changes",
      title: "Check what changed today",
      text: "Before you touch anything, ask: did something change today? Most problems on a quiet night are caused by a change made in the day. Open the Change calendar in ServiceDesk and read today's change.",
      hints: ["ServiceDesk has a \"Change calendar\" link at the top.", "There's one change today, CHG-2181, on S1-SW1: the switch at Bayside."],
      target: "url-helpdesk changes",
      done: (s) => s.seen(`url:helpdesk.${D}/changes`),
    },
    {
      id: "ssh",
      title: "Log in to the Bayside switch",
      text: "The change was on S1-SW1, the Bayside switch that TILL-B2 plugs into. SSH lets you log in to it from here. Open the SSH Client, double-click S1-SW1, then log in with the Vault login (the password doesn't show as you type, that's normal).",
      hints: ["The SSH Client is the terminal-with-a-padlock icon.", "Saved sessions are on the left: double-click S1-SW1. Then login as: noc, and paste the password from the Vault."],
      how: ["SSH Client → Saved sessions → S1-SW1", "login as: noc", "password: the Network devices password from the Vault (it doesn't show as you type)"],
      target: "ssh ssh-s1sw",
      done: (s) => s.seen("ssh:s1sw"),
    },
    {
      id: "brief",
      title: "Look at the ports",
      text: "First command: show ip interface brief. It lists every port on the switch, one per line. Read the last two columns: Status (is something plugged in and switched on?) and Protocol (is it actually talking?). A healthy port says up / up. Type it and press Enter, then find the line that doesn't.",
      hints: ["Type it in the terminal at the S1-SW1# prompt.", "You can type it in full, or the short way: sh ip int br"],
      how: ["S1-SW1# show ip interface brief"],
      target: "terminal-pane",
      done: (s) => s.ran("s1sw", /^sh\w*\s+ip\s+int\w*\s+br/i),
    },
    {
      id: "meaning",
      title: "What does that mean?",
      text: "Look at the line for FastEthernet0/2. Its Status says \"administratively down\". Quick check before we go on:",
      quiz: {
        question: "What does \"administratively down\" mean?",
        options: [
          { id: "cable", text: "The cable is unplugged or broken", why: "Good guess, but a missing or broken cable shows as down / down: the port is on and waiting for a signal. \"Administratively\" points to something else." },
          { id: "shut", text: "Someone switched the port off with the shutdown command", right: true, why: "Exactly. An admin (a person) turned it off on purpose. The cable and the till could be perfectly fine." },
          { id: "till", text: "The till is switched off", why: "A switched-off till looks like down / down on the switch, like an unplugged cable. \"Administratively\" means the switch itself was told to turn the port off." },
          { id: "security", text: "The switch blocked it for security", why: "That's a different state, err-disabled (port security, for example). \"Administratively down\" means a person turned it off." },
        ],
      },
      target: "terminal-pane",
      done: (s) => s.hasFlag("quiz:meaning"),
    },
    {
      id: "status",
      title: "Find the till's port",
      text: "A second way to look: show interfaces status. On a switch it shows each port's state in one word (connected, notconnect or disabled) plus its VLAN. Run it and find Fa0/2: it should say disabled, which is the same \"shut off\" you just saw.",
      hints: ["Short form: sh int status"],
      how: ["S1-SW1# show interfaces status"],
      target: "terminal-pane",
      done: (s) => s.ran("s1sw", /^sh\w*\s+int\w*\s+stat/i),
    },
    {
      id: "safe",
      title: "Is it safe to turn it back on?",
      text: "Marcus: \"Hold on. Ports get shut on purpose sometimes: a faulty device, a security problem, work still going on. Before you turn it on, check why it's off.\" Look at CHG-2181 again on the change calendar.",
      quiz: {
        question: "From CHG-2181, should Fa0/2 be back on now?",
        options: [
          { id: "yes", text: "Yes: it was only shut for the cable swap, and the swap was finished this afternoon", right: true, why: "Right. The change says why it was shut (the cable work), and the work is done: Tasha says the till's had its new cable since this afternoon. Nobody meant it to stay off." },
          { id: "wait", text: "No: leave it off until the day shift is back tomorrow", why: "Being careful is good, but the change has the answer: the port was shut only while the cable was being swapped, and that's finished. Leaving it off means counter 2 can't take cards all night." },
          { id: "always", text: "Doesn't matter, a shut port should always be turned on", why: "Careful: sometimes a port is shut on purpose, because the device on it is faulty or compromised, or work is still in progress. Always find out why first. Here, CHG-2181 tells you." },
        ],
      },
      target: "url-helpdesk changes chg",
      done: (s) => s.hasFlag("quiz:safe"),
    },
    {
      id: "fix",
      title: "Bring the port back",
      text: "Time to fix it, in three moves. configure terminal enters configuration mode (the prompt changes to (config)#). interface fastethernet0/2 picks the port you want to change (the prompt becomes (config-if)#). no shutdown turns it back on: \"no\" undoes a command, so it undoes the shutdown. Then end takes you back out. Watch the live Bayside link view as you do it.",
      hints: ["Start with configure terminal (short: conf t).", "Then interface fastethernet0/2 (short: int fa0/2), then no shutdown (short: no shut)."],
      how: ["S1-SW1# configure terminal", "S1-SW1(config)# interface fastethernet0/2", "S1-SW1(config-if)# no shutdown", "S1-SW1(config-if)# end"],
      target: "terminal-pane link",
      done: (s) => c.ifaceUp("s1sw", "FastEthernet0/2")(s.lab),
    },
    {
      id: "recheck",
      title: "Prove it on the switch",
      text: "Never assume a fix worked: prove it. Run show ip interface brief again. This time the Fa0/2 line should say up / up: switched on and talking to the till.",
      hints: ["The same command as before: show ip interface brief (or sh ip int br)."],
      how: ["S1-SW1# show ip interface brief"],
      target: "terminal-pane",
      done: (s) => s.ranAfter("fix", "s1sw", /^sh\w*\s+ip\s+int\w*\s+br/i),
    },
    {
      id: "verify",
      title: "Watch monitoring go green",
      text: "Now check from the outside. Netwatch tests the till's payment connection every few seconds. Open the Netwatch tab and wait for the TILL-B2 alert to clear.",
      hints: ["It can take a few seconds: the till has to reconnect first."],
      how: ["Netwatch: the TILL-B2 alert turns green"],
      target: "url-nms",
      done: (s) => cleared(s, "port"),
    },
    {
      id: "tasha",
      title: "Wait for the store to confirm",
      text: "Marcus: \"Green on our side isn't fixed. Fixed is when the customer says it's fixed.\" Tasha's going to try a card payment on counter 2. Wait for her email.",
      hints: ["Her email will pop up at the bottom right. Open it in Mail."],
      target: "mail url-mail",
      done: (s) => s.state.messages.some((message, index) => message.subject === "Counter 2 is back!" && s.hasFlag(`readmsg:${index}`)),
    },
    {
      id: "save",
      title: "Save the config",
      text: "One habit worth having: the switch is running your change, but it's only in memory (the running-config). If the switch reboots tonight, Fa0/2 comes back shut. copy running-config startup-config saves it so it survives a restart. Press Enter to accept the file name it suggests.",
      hints: ["Short form: copy run start. Accept the suggested name with Enter."],
      how: ["S1-SW1# copy running-config startup-config", "Destination filename [startup-config]? (press Enter)"],
      target: "terminal-pane",
      optional: true,
      done: (s) => s.ranAfter("fix", "s1sw", /^(cop\w*\s+r[\w-]*\s+st[\w-]*|wr\w*(\s+mem\w*)?)$/i),
    },
    {
      id: "note",
      title: "Write a note on the ticket",
      text: "Back to the ticket. Add a note: what you found and what you did. Someone reading it tomorrow should understand it without having to ask you. Here's how I'd write it: copy it into the Work notes box (or type it out), then press Add. Next time you'll write your own.",
      hints: ["The \"Work notes\" box is on the ticket, under the alerts."],
      examples: [
        {
          label: "Work note",
          text: "S1-SW1 Fa0/2 (TILL-B2) was administratively down: it was shut during CHG-2181 (cable swap) and never re-enabled. Ran no shutdown, port is up/up, saved the config. Tasha confirmed counter 2 is taking cards again.",
        },
      ],
      target: "note",
      done: (s) => (ticketOf(s, "port")?.notes.length ?? 0) > 0,
    },
    {
      id: "resolve",
      title: "Resolve the ticket",
      text: "Now close it. The root cause is why it broke, not what you did: pick \"Switch port shut down (administratively down)\" from the list. Then copy the resolution into the box (or type it out) and press Resolve ticket.",
      hints: ["The port was switched off. Which cause in the list says that?"],
      examples: [
        { label: "Root cause: pick this in the list", text: "Switch port shut down (administratively down)", pick: true },
        { label: "Resolution", text: "S1-SW1 Fa0/2 was left shut after CHG-2181. Re-enabled it with no shutdown and saved the config. TILL-B2 is trading again." },
      ],
      target: "resolve",
      done: (s) => resolved(s, "port"),
    },
    {
      ...HANDOVER_STEP,
      text: "Last job of every shift: tell the next person what happened. Open ServiceDesk → Shift handover. Here's a good handover for tonight: copy it into the box (or type it out), then press Submit handover. That ends the shift. From tomorrow you'll write your own.",
      examples: [
        {
          label: "Handover",
          text: "#4101 TILL-B2 at Bayside couldn't take cards. Cause: S1-SW1 Fa0/2 was left shut after CHG-2181 (cable swap). Fix: no shutdown, port up/up, config saved, Tasha confirmed cards working. Nothing open for the next shift.",
        },
      ],
      target: "handover url-helpdesk",
    },
  ],
  cover: {
    image: "week1-mon/01-opening",
    alt: "Evening in a small network operations room. The new engineer sits at the desk, seen from behind, as Marcus pulls up a chair beside them with two mugs of tea.",
  },
  story: [
    {
      id: "problem",
      image: "week1-mon/02-problem",
      alt: "At the Bayside supermarket, a growing queue waits at counter 2 while Tasha frowns at a card terminal glowing red.",
      title: "The problem arrives",
      text: "Across town at Bayside, counter 2's card machine flashes red. The queue is growing, and Tasha is already reaching for the phone.",
      when: (s) => !!ticketOf(s, "port"),
    },
    {
      id: "investigation",
      image: "week1-mon/03-investigation",
      alt: "Over the engineer's shoulder, a terminal glows on the monitor while Marcus leans in and points at the screen.",
      title: "The investigation",
      text: "Marcus rolls his chair closer. \"Monitoring tells you where it hurts. The switch tells you why. Let's go and ask it.\"",
      when: (s) => !!ticketOf(s, "port") && (s.seen("app:ssh") || s.seen("ssh:")),
    },
    {
      id: "discovery",
      image: "week1-mon/04-discovery",
      alt: "The engineer sits up as one line on the screen glows amber. Marcus raises his eyebrows with a knowing grin.",
      title: "The discovery",
      text: "One line stands out: Fa0/2, administratively down. Nothing's broken. Someone switched the port off and never switched it back on.",
      when: (s) => s.hasFlag("quiz:meaning"),
    },
    {
      id: "fix",
      image: "week1-mon/05-fix",
      alt: "The wall map's red dot turns green as the engineer raises a fist in celebration and Marcus laughs and claps.",
      title: "The fix",
      text: "The link flickers green. Across town, counter 2's card machine wakes up with a cheerful beep. Now let's prove it.",
      when: (s) => s.seen("linkup-seen") || (s.hasFlag("guide:fix") && s.state.time - (s.state.flagAt?.["guide:fix"] ?? s.state.time) >= 8),
    },
  ],
  coach: [
    { id: "vault-joke", text: "Don't worry, nobody remembers router passwords. Not even the routers.", when: (s) => s.seen("app:vault") },
    { id: "change-joke", text: "Ah, CHG-2181. The day shift fixes one thing and leaves a little surprise for the night shift. Every time.", when: (s) => !!ticketOf(s, "port") && s.seen(`url:helpdesk.${D}/changes`) },
    {
      id: "early",
      kind: "catch",
      text: "You turned it on before checking why it was off. It's fine this time, but on a real shift always check first. Let's still do the check, it's a good habit.",
      when: (s) => s.hasFlag("guide:brief") && !s.hasFlag("quiz:safe") && !s.hasFlag("guide:fix") && c.ifaceUp("s1sw", "FastEthernet0/2")(s.lab),
    },
    {
      id: "noshut-mode",
      kind: "catch",
      text: "Close! no shutdown only works inside the port's settings. First configure terminal, then interface fastethernet0/2, and then no shutdown.",
      when: (s) => !s.hasFlag("guide:fix") && s.ran("s1sw", /^no\s+sh/i) && !c.ifaceUp("s1sw", "FastEthernet0/2")(s.lab),
    },
    {
      id: "wrong-port",
      kind: "catch",
      text: "Careful: TILL-B2 is on Fa0/2. Check your prompt says (config-if)# for the right port before you change anything. If you changed another port by mistake, tell me in the ticket notes.",
      when: (s) => !s.hasFlag("guide:fix") && s.ran("s1sw", /^int\w*\s+(f\w*\s*0\/(?!2$)\d+|g\w*\s*0\/\d+)$/i),
    },
    {
      id: "reshut",
      kind: "catch",
      text: "Whoa, Fa0/2 has gone down again! If you typed shutdown, undo it the same way: interface fastethernet0/2, then no shutdown.",
      when: (s) => s.hasFlag("guide:fix") && !c.ifaceUp("s1sw", "FastEthernet0/2")(s.lab),
    },
  ],
  linkWatch: { device: "s1sw", port: "FastEthernet0/2", peer: "t12", show: (s) => !!ticketOf(s, "port"), reveal: (s) => s.hasFlag("guide:brief") },
  ending: {
    image: "week1-mon/06-ending",
    alt: "End of the shift: Renee smiles from the doorway with her coat over her arm, Marcus gives a thumbs-up, and the engineer takes off their headset, harbour lights glowing outside.",
    title: "Shift complete",
    lines: [
      {
        from: "marcus",
        text: "That was the whole job, start to finish. You read the handover, owned the ticket, checked why the port was off before touching it, fixed it, proved it and handed over. Thanks for tonight. Same time tomorrow?",
      },
      { from: "renee", text: "Tasha just messaged me to say thank you. Welcome to the team, properly this time." },
    ],
  },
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
  series: { day: 2, label: "Tuesday", help: "light guidance", blurb: "An alert that isn't a problem, and a till that's connected but can't pay. Marcus gives you the goal; the commands are there if you need them." },
  clockStart: 18 * 60,
  day: "Tue",
  speed: 10,
  ackTarget: 600,
  intro: {
    story: [
      "Your second evening on the NOC. There's a crate of coconuts on your desk with a card: a thank-you from Tasha at Bayside, for last night.",
      "Marcus is in the chair beside you again, coffee in hand. Tonight he'll tell you what you're aiming for, but you're driving: you did most of this yesterday.",
      "You'll get two tickets. One of them isn't really a problem at all, which is something you need to spot.",
    ],
    tips: [
      "Still no rush: nothing is timed against you tonight.",
      "Marcus gives you goals now, not commands. \"Stuck?\" still has a small hint, a bigger one, then the exact command.",
      "New tonight: show vlan brief and switchport access vlan. Marcus explains both before you use them.",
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
          text: "Evening! Day shift says all quiet. One change this afternoon at Harbourfront (CHG-2190). Same routine as yesterday: email, change calendar, then wait. It's the first Tuesday of the month, so Gerald will probably say hello. You'll see. I'm right here if you need me.",
        },
        { from: "tasha", subject: "A little thank-you", text: "I left something on your desk at head office. Counter 2 has been beeping happily all day. That's fourteen coconuts' worth of thank you!" },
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
      messages: [
        {
          from: "devon",
          subject: "Harbourfront: TILL-H2 not working",
          text: "TILL-H2 says it can't reach the payment server. TILL-H1 right next to it is fine. Your IT guy was in the back office this afternoon setting up the new PC, could that be it? The lady at the front of the queue is holding a frozen turkey and looking at me.",
        },
      ],
    },
    {
      id: "drip",
      at: 30,
      afterFlag: "ssh:s2sw",
      delay: 25,
      unless: (s) => s.tcp("t22", POS, 8443) || resolved(s, "vlan"),
      messages: [{ from: "devon", subject: "TILL-H2: update", text: "It's dripping." }],
    },
    {
      id: "devon-ok",
      at: 30,
      afterFlag: "guide:verify",
      delay: 5,
      unless: (s) => resolved(s, "vlan"),
      messages: [
        {
          from: "devon",
          subject: "TILL-H2 is back!",
          text: "It's working! The turkey lady just paid. The turkey has left a small lake on counter 2 and the whole queue is laughing, but she's happy and so am I. Thank you!",
        },
      ],
    },
  ],
  actions: {
    "ups-test": (_, shift) => shift.flag("ups"),
    "chg-2190": (_, shift) => shift.push("s2sw", ["vlan 20", "name OFFICE", "exit", "interface fastethernet0/2", "switchport access vlan 20", "exit"]),
  },
  changes: [{ id: "CHG-2190", at: 0, event: "welcome", device: "S2-SW1", title: "Create VLAN 20 OFFICE and move back-office PC port Fa0/3 into it", by: "J. Charles (day shift)" }],
  closing: { from: "marcus", subject: "Good night's work", text: "Both done. Spotting the one that wasn't a problem is just as important as fixing the one that was. Write your handover and you're done." },
  guide: [
    {
      id: "start",
      title: "Start the shift",
      text: "Same routine as yesterday. You know where everything is.",
      hints: ["Read the handover email, then look at today's change.", "Mail for the handover; ServiceDesk → Change calendar for CHG-2190."],
      target: "mail",
      done: (s) => s.seen(`url:mail.${D}`) && s.seen(`url:helpdesk.${D}/changes`),
    },
    {
      id: "ups",
      title: "An alert. Is it a problem?",
      text: "An alert from the head-office UPS (the battery backup that keeps HQ running in a power cut). Read exactly what it says, decide whether anything is actually broken, then deal with the ticket the way the runbook says.",
      hints: [
        "The runbook covers self-test alerts. Open it (Runbook on the desktop, or the \"Wiki · NOC runbook\" tab) and look for what it says about them.",
        "It's in \"Who fixes what\", highlighted now: the line about informational alerts (UPS self-tests) tells you exactly what to do.",
      ],
      hintTargets: [undefined, "wiki url-wiki rb-who-fixes-what"],
      how: [
        "1. ServiceDesk → Tickets → open #4101 (HQ-UPS1) → Acknowledge",
        "2. Add a note: Scheduled monthly UPS self-test, nothing failed → Add",
        "3. Resolve: cause \"Informational: no action needed\", a short resolution → Resolve ticket",
      ],
      target: "url-helpdesk ticket-row",
      done: (s) => resolved(s, "ups"),
    },
    {
      id: "ack",
      title: "A second ticket",
      text: "A till at Harbourfront this time. Do the first thing you always do with a new ticket, then read what Devon says.",
      hints: ["Acknowledge it, so Devon knows someone's on it."],
      target: "toast ticket-row ack",
      done: (s) => ticketOf(s, "vlan")?.ackAt != null,
    },
    {
      id: "login",
      title: "Get onto Harbourfront's switch",
      text: "TILL-H2 plugs into S2-SW1, the Harbourfront switch, and today's change was on it too. Log in to it.",
      hints: ["Same as yesterday, just a different switch.", "SSH Client → S2-SW1, then the noc login from the Vault."],
      how: ["SSH Client → Saved sessions → S2-SW1", "login as: noc", "password: from the Vault"],
      target: "ssh ssh-s2sw",
      done: (s) => s.seen("ssh:s2sw"),
    },
    {
      id: "portcheck",
      title: "Check the till's port",
      text: "Start with what you know from Monday: is TILL-H2's port (Fa0/2) up?",
      hints: ["The command that shows every port with its Status and Protocol.", "show ip interface brief, or show interfaces status."],
      how: ["S2-SW1# show interfaces status"],
      target: "terminal-pane",
      done: (s) => s.ran("s2sw", /^sh\w*\s+(ip\s+int\w*\s+br|int\w*\s+stat)/i),
    },
    {
      id: "look",
      title: "It's up. So what's wrong?",
      text: "Fa0/2 is connected and up/up: Monday's fix won't help here. New command: show vlan brief. It lists every VLAN on the switch, its name, and the ports in it. A VLAN is a separate network inside the switch: devices only talk directly to others in the same VLAN. TILL-H1 and the router are in VLAN 1. Run it and find which VLAN Fa0/2 is in.",
      hints: ["Look for Fa0/2 in the Ports column. Which VLAN's row is it on?", "If you ran show interfaces status, look at its Vlan column for Fa0/2 too."],
      how: ["S2-SW1# show vlan brief"],
      target: "terminal-pane",
      done: (s) => s.ran("s2sw", /^sh\w*\s+(vl\w*|run\w*|int\w*\s+f\w*\s*0\/2\s+sw\w*)/i),
    },
    {
      id: "meaning",
      title: "What does that mean?",
      text: "Fa0/2 is in VLAN 20 (OFFICE), on its own. Quick check:",
      quiz: {
        question: "The port is up/up. Why can't TILL-H2 reach the payment server?",
        options: [
          { id: "vlan", text: "It's in VLAN 20, a different network from its gateway and everything else in VLAN 1", right: true, why: "Exactly. Up/up only means the cable and port work. In VLAN 20 the till is cut off from its gateway (the router) in VLAN 1, so it can't reach anything beyond the switch." },
          { id: "cable", text: "The cable is faulty", why: "A faulty cable would show down/down or notconnect. Fa0/2 is connected and up/up, so the cable is fine." },
          { id: "server", text: "The payment server is down", why: "TILL-H1 is taking payments fine through the same server, so the server is OK. The problem is only TILL-H2." },
          { id: "shut", text: "The port was shut down", why: "That was Monday. A shut port says administratively down or disabled. Fa0/2 is up." },
        ],
      },
      target: "terminal-pane",
      done: (s) => s.hasFlag("quiz:meaning"),
    },
    {
      id: "safe",
      title: "How much should you fix?",
      text: "Look at CHG-2190 again. Fa0/3, the back-office PC's port, is still in VLAN 1.",
      quiz: {
        question: "While you're on the switch, should you finish CHG-2190 by moving Fa0/3 into VLAN 20?",
        options: [
          { id: "no", text: "No: put Fa0/2 back so the till works, and leave CHG-2190 to its owner with a note", right: true, why: "Right. Your job tonight is to restore the service. Finishing someone else's change means doing work nobody approved or checked tonight. Note it for the change owner." },
          { id: "yes", text: "Yes: it's one command, and it saves the day shift a job", why: "Tempting, but that's a change nobody approved for tonight, on a port you weren't asked to touch. If the back-office PC then breaks, it's on you. Fix the till, note the rest for the change owner." },
          { id: "undo", text: "Undo the whole change: delete VLAN 20 as well", why: "That goes further than you need. VLAN 20 isn't hurting anything; only Fa0/2 being in it is. Change as little as possible to restore the service." },
        ],
      },
      target: "url-helpdesk changes chg",
      done: (s) => s.hasFlag("quiz:safe"),
    },
    {
      id: "fix",
      title: "Put the till back in VLAN 1",
      text: "New command: switchport access vlan sets which VLAN an access port belongs to. Inside Fa0/2's settings, switchport access vlan 1 puts it back in VLAN 1 (no switchport access vlan does the same: VLAN 1 is the default). You know how to get into a port's settings from Monday. Watch the Harbourfront link view as you do it.",
      hints: ["Get into configuration mode, then select Fa0/2, like Monday.", "configure terminal → interface fastethernet0/2 → switchport access vlan 1 → end"],
      how: ["S2-SW1# configure terminal", "S2-SW1(config)# interface fastethernet0/2", "S2-SW1(config-if)# switchport access vlan 1", "S2-SW1(config-if)# end"],
      target: "terminal-pane link",
      done: (s) => s.tcp("t22", POS, 8443),
    },
    {
      id: "prove",
      title: "Prove it on the switch",
      text: "Prove it, the way you did on Monday: show that Fa0/2 is back in VLAN 1.",
      hints: ["Tonight's new command shows every port's VLAN.", "show vlan brief (or show interfaces status, or show running-config)."],
      how: ["S2-SW1# show vlan brief"],
      target: "terminal-pane",
      done: (s) => s.ranAfter("fix", "s2sw", /^sh\w*\s+(vl\w*|run\w*|int\w*\s+(stat\w*|f\w*\s*0\/2))/i),
    },
    {
      id: "verify",
      title: "Watch monitoring go green",
      text: "Now from the outside: wait for Netwatch's TILL-H2 alert to clear.",
      hints: ["Netwatch tab. It can take a few seconds."],
      target: "url-nms",
      done: (s) => cleared(s, "vlan"),
    },
    {
      id: "devon",
      title: "Wait for the store to confirm",
      text: "Green on our side isn't fixed until the customer says so. Wait for Devon's email.",
      hints: ["It'll pop up at the bottom right. Open it in Mail."],
      target: "mail url-mail",
      done: (s) => s.state.messages.some((message, index) => message.subject === "TILL-H2 is back!" && s.hasFlag(`readmsg:${index}`)),
    },
    {
      id: "save",
      title: "Make it survive a reboot",
      text: "Your fix is only in the switch's memory right now. Make sure it survives a restart, like on Monday.",
      hints: ["Monday's last command on the switch.", "Copy the running config to the startup config."],
      how: ["S2-SW1# copy running-config startup-config", "Destination filename [startup-config]? (press Enter)"],
      target: "terminal-pane",
      optional: true,
      done: (s) => s.ranAfter("fix", "s2sw", /^(cop\w*\s+r[\w-]*\s+st[\w-]*|wr\w*(\s+mem\w*)?)$/i),
    },
    {
      id: "close",
      title: "Note it and close it",
      text: "Your turn to write it. A good note says what you found, the change behind it, what you did, how you proved it, and what's left for someone else. Fill in the blanks in this template (or write your own), add it as a note, then resolve the ticket with the right cause.",
      hints: ["Which cause in the list says the port was in the wrong VLAN?"],
      examples: [
        {
          label: "Note template (fill in the blanks)",
          text: "S2-SW1 Fa0/2 (TILL-H2) was in VLAN __ because CHG-____ was applied to Fa0/_ instead of Fa0/_. Moved it back to VLAN _ and proved it with ____________. Devon confirmed TILL-H2 is taking cards. Day shift still needs to redo CHG-____ on Fa0/_.",
        },
      ],
      target: "note resolve",
      done: (s) => resolved(s, "vlan"),
    },
    {
      ...HANDOVER_STEP,
      text: "Last job: the handover. Write it yourself tonight. Include both ticket numbers, what each one was, the cause and fix, and who still needs to do what. Then submit it.",
      hints: ["Two tickets: Gerald's (informational) and TILL-H2's. The day shift still owes CHG-2190 on Fa0/3."],
      target: "handover url-helpdesk",
    },
  ],
  cover: {
    image: "week1-tue/01-opening",
    alt: "Blue hour in the network operations room. A crate of coconuts with a thank-you card sits on the new engineer's desk while Marcus, in the chair beside it, raises his coffee mug.",
  },
  story: [
    {
      id: "problem",
      image: "week1-tue/02-problem",
      alt: "At the Harbourfront supermarket, Devon frowns at counter 2's red card terminal while the customer at the front of the queue waits, holding a frozen turkey.",
      title: "The problem arrives",
      text: "Across the island at Harbourfront, counter 2's card machine glows red. TILL-H1 next to it is fine. At the front of the queue, a lady holds a frozen turkey and waits.",
      when: (s) => !!ticketOf(s, "vlan"),
    },
    {
      id: "investigation",
      image: "week1-tue/03-investigation",
      alt: "Marcus points at the engineer's terminal; on the wall map, the right-hand dot is red.",
      title: "The investigation",
      text: "Marcus leans over to look at your screen. \"Same store chain, same kind of switch, different problem. Don't assume it's yesterday's.\"",
      when: (s) => !!ticketOf(s, "vlan") && (s.seen("app:ssh") || s.seen("ssh:s2sw")),
    },
    {
      id: "discovery",
      image: "week1-tue/04-discovery",
      alt: "One line on the terminal glows amber. The engineer leans in while Marcus strokes his beard with one eyebrow raised; the right-hand dot on the wall map is still red.",
      title: "The discovery",
      text: "There it is: Fa0/2, alone in VLAN 20. The day shift typed 2 where they meant 3. The till is plugged in, switched on, and on the wrong network.",
      when: (s) => s.hasFlag("quiz:meaning"),
    },
    {
      id: "fix",
      image: "week1-tue/05-fix",
      alt: "The engineer and Marcus high-five as the right-hand dot on the wall map turns green with a glowing ripple.",
      title: "The fix",
      text: "The Harbourfront link turns green. Somewhere a card machine beeps, and a turkey's long wait is nearly over. Now prove it.",
      when: (s) => s.seen("linkup-seen") || (s.hasFlag("guide:fix") && s.state.time - (s.state.flagAt?.["guide:fix"] ?? s.state.time) >= 8),
    },
  ],
  coach: [
    {
      id: "gerald",
      text: "Ha, that's Gerald, the head-office UPS. Gerald tests his battery on the first Tuesday of every month, right at the start of the evening shift, and panics every time. Say hi to Gerald, note it, close it.",
      when: (s) => !!ticketOf(s, "ups"),
    },
    {
      id: "typo",
      text: "Day shift typed a 2 instead of a 3. Everyone does it exactly once. This was their once.",
      when: (s) => s.hasFlag("quiz:meaning") && !s.hasFlag("guide:fix"),
    },
    {
      id: "noshut",
      kind: "catch",
      text: "Good instinct, wrong night. Fa0/2 was never shut: it's connected and up/up. Something else is keeping the till off the network.",
      when: (s) => s.ran("s2sw", /^no\s+sh/i),
    },
    {
      id: "fa03",
      kind: "catch",
      text: "Careful: Fa0/3 is the back-office PC's port, and it isn't broken. Leave it for CHG-2190's owner. TILL-H2 is on Fa0/2.",
      when: (s) => s.ran("s2sw", /^int\w*\s+f\w*\s*0\/3$/i),
    },
  ],
  linkWatch: {
    device: "s2sw",
    port: "FastEthernet0/2",
    peer: "t22",
    title: "Harbourfront link",
    show: (s) => !!ticketOf(s, "vlan"),
    healthy: (s) => s.tcp("t22", POS, 8443),
    // Nothing about VLANs until the student has seen it on the switch themselves.
    // (Remembered after a refresh: once the "look" step is done they've seen it.)
    reveal: (s) => s.hasFlag("guide:look") || s.ran("s2sw", /^sh\w*\s+(vl\w*|run\w*|int\w*\s+(stat\w*|f\w*\s*0\/2))/i),
    status: (s, healthy, revealed) => (healthy ? (revealed ? "Fa0/2 · VLAN 1 · payment server OK" : "Fa0/2 · payment server OK") : revealed ? "Fa0/2 · VLAN 20 · can't reach gateway" : "Fa0/2 · link up · no payment server"),
    tag: (s) => (s.tcp("t22", POS, 8443) ? "VLAN 1" : "VLAN 20"),
  },
  ending: {
    image: "week1-tue/06-ending",
    alt: "At Harbourfront, the turkey customer pays at counter 2 as her dripping turkey leaves a small puddle on the counter, and Devon and the queue burst out laughing.",
    title: "Shift complete",
    lines: [
      {
        from: "marcus",
        text: "Two tickets: one that only looked like a problem, and one hiding behind a port that looked fine. You found it, fixed only what was broken and left the rest to the change owner. That's the job. Good night, and say goodnight to Gerald.",
      },
      { from: "devon", text: "The turkey lady says thank you. The turkey is fine. Counter 2 will dry eventually." },
    ],
  },
  handover: {
    prompt: "Both tickets: what they were and what you did. Is there anything the day shift needs to follow up?",
    example: "#4101 HQ-UPS1 monthly self-test, informational, closed. #4102 TILL-H2 couldn't reach POS: CHG-2190 put S2-SW1 Fa0/2 (the till) in VLAN 20 instead of Fa0/3. Moved Fa0/2 back to VLAN 1, proved with show vlan brief, config saved, Devon confirmed. Day shift: CHG-2190 still needs doing on Fa0/3.",
  },
  learn: [
    { command: "show vlan brief", what: "Every VLAN and the ports in it. The fastest way to spot a port in the wrong VLAN." },
    { command: "switchport access vlan 1", what: "Puts an access port into a VLAN (no switchport access vlan sets it back to the default, VLAN 1)." },
    { command: "up/up isn't the whole story", what: "A port can be connected and working, and still be in the wrong VLAN." },
    { command: "Informational alerts", what: "Read, note and close. Not every alert is a fault (say hi to Gerald)." },
  ],
};

/* ---------------------------------------------------------------- Wednesday */

export const WEEK1_WED: ShiftScenario = {
  ...HARBOUR_BASE,
  id: "week1-wed",
  title: "Wednesday: the iguana did it",
  series: { day: 3, label: "Wednesday", help: "goals only", blurb: "A whole store drops off the network at once, and you can't even reach it to look. Find out why, prove it and get it fixed. Then your first script." },
  people: { ...HARBOUR_BASE.people, kevin: { name: "Kevin", role: "Iguana, Bayside (unofficial)" } },
  clockStart: 18 * 60,
  day: "Wed",
  speed: 10,
  ackTarget: 240,
  intro: {
    story: [
      "Wednesday. Marcus is in a meeting until about seven, so you start the evening on your own. His note is stuck to the coconut crate: \"11 left. Don't let Renee near them.\"",
      "Tonight a whole shop full of people can't pay for anything, and the only one who doesn't seem bothered is the iguana sitting on the card machine.",
    ],
    tips: [
      "Marcus gives you goals now. \"Stuck?\" first tells you where to look, and the last hint shows you exactly what to do.",
      "New tonight, each explained when you need it: what down/down really means, and a back door into a router you can't reach. Plus your first script.",
      "Still no rush: nothing is timed against you, except acknowledging the ticket.",
    ],
  },
  // The interface alert without the circuit ID: finding it is part of tonight's job.
  monitors: ["s1-reach", "s2-reach", "wan1", "wan2", "ospf", "pos-b", "pos-h"].map((id) => (id === "wan1" ? { ...MONITORS[id], message: "Interface down (to Bayside)" } : MONITORS[id])),
  incidents: [
    {
      id: "circuit",
      site: "bayside",
      owns: ["wan1", "s1-reach", "pos-b", "ospf"],
      cause: "carrier",
      escalateTo: "carrier",
      replies: {
        carrier: "Carib Fibre NOC: Thanks, ticket CF-87102 opened. We have a power fault at our Bayside street cabinet affecting CIR-1104. An engineer is on the way; we'll update you when it's restored.",
        oncall: "Marcus (from his meeting): You can't reach Bayside from here, so look at both ends of its link: HQ-R1 Gi0/1, and S1-R1 through the console server. If both are down/down and nobody shut anything, check \"Who fixes what\" in the runbook.",
      },
      repair: {
        action: "restore-cir1104",
        // Long on its own, but the clock jumps forward once you escalate (see "carrier-wait"), so it lands a few seconds after.
        after: 250,
        message: {
          from: "carib",
          subject: "CF-87102: CIR-1104 restored",
          text: "Carib Fibre NOC: CF-87102: power restored at the cabinet, CIR-1104 is back up. Cause: an iguana got into the cabinet and shorted the power supply. The iguana is unharmed and has been relocated. Please confirm on your side.",
        },
      },
      debrief: {
        what: "Bayside dropped off the network completely: router, tills and its OSPF neighbour.",
        why: "Both ends of the Bayside link (HQ-R1 Gi0/1 and, through the console server, S1-R1 Gi0/1) were down/down, not administratively down, with no change on our side. Both routers were alive, so the line between them, Carib Fibre's circuit CIR-1104, had failed: an iguana in their street cabinet. Nothing to configure; the job was to prove it was the circuit and escalate it with the circuit ID.",
        fix: ["HQ-R1# show ip interface brief: Gi0/1 down/down", "Console server → S1-R1# show ip interface brief: Gi0/1 down/down", "HQ-R1# show interfaces description: CIR-1104 (Carib Fibre)", "Escalate to Carib Fibre from the ticket, with the circuit ID", "After the repair: Gi0/1 up/up and show ip ospf neighbor FULL, then the alerts clear"],
      },
    },
  ],
  events: [
    {
      id: "welcome",
      at: 1,
      actions: ["log-off"],
      messages: [{ from: "marcus", subject: "Handover: Wednesday evening", text: "No changes today. I'm in a meeting until about 7, so you're on your own for a bit. Stuck? My notes at the top right tell you where to look. You've got this. PS: I've counted the coconuts." }],
    },
    {
      id: "circuit",
      at: 30,
      starts: ["circuit"],
      actions: ["cut-cir1104"],
      messages: [
        {
          from: "tasha",
          subject: "URGENT: Bayside tills all offline",
          text: "Every till at Bayside just went offline at once, and the scanners too. Card machines say HOST UNREACHABLE. Also, there's an iguana sitting on card machine 1. He was there before it happened. I think. Help!",
        },
      ],
    },
    {
      id: "kevin-name",
      at: 40,
      afterFlag: "guide:console",
      delay: 6,
      unless: (s) => c.ifaceUp("hqr", "GigabitEthernet0/1")(s.lab) || resolved(s, "circuit"),
      messages: [{ from: "tasha", subject: "Bayside: still down", text: "Still nothing here. The queue has named the iguana Kevin. Kevin has not moved." }],
    },
    {
      id: "carrier-wait",
      at: 40,
      afterFlag: "guide:escalate",
      delay: 2,
      unless: (s) => c.ifaceUp("hqr", "GigabitEthernet0/1")(s.lab) || resolved(s, "circuit"),
      actions: ["carrier-wait"],
      messages: [{ from: "tasha", subject: "Kevin update", text: "Kevin has a fan club now. Someone offered him a chip. He declined." }],
    },
    {
      id: "tasha-ok",
      at: 40,
      afterFlag: "guide:prove",
      delay: 4,
      unless: (s) => resolved(s, "circuit"),
      messages: [
        {
          from: "tasha",
          subject: "Bayside is back!",
          text: "Tills are back, card machines are taking cards, and the queue is moving. Kevin has been cleared of all charges. He's still on card machine 1, by the way. He seems to like it there. Thank you!",
        },
      ],
    },
  ],
  actions: {
    "cut-cir1104": (_, shift) => shift.cut("hqr", "GigabitEthernet0/1", true),
    "restore-cir1104": (_, shift) => shift.cut("hqr", "GigabitEthernet0/1", false),
    // Someone switched HQ-R1's event log off years ago (tonight's optional bonus turns it back on).
    "log-off": (_, shift) => shift.push("hqr", ["no logging buffered"]),
    // No real waiting while the carrier works: forty minutes pass in a moment.
    "carrier-wait": (_, shift) => {
      shift.flag("carrier-wait");
      shift.jump(240);
    },
  },
  changes: [],
  closing: { from: "marcus", subject: "Textbook", text: "You proved where the fault was from both ends, gave Carib Fibre exactly what they needed and checked their fix yourself. Run the site check if you haven't, then write your handover." },
  guide: [
    {
      id: "wait",
      title: "Start the shift",
      text: "Read Marcus's email. You're on your own until about seven.",
      hints: ["Mail on the desktop: Marcus's handover is the newest email."],
      target: "mail",
      done: (s) => s.seen(`url:mail.${D}`),
    },
    {
      id: "ack",
      title: "Something's wrong",
      text: "A ticket just came in from Bayside. Do the first thing you always do with a new ticket, then read what Tasha says.",
      hints: ["ServiceDesk → Tickets: the new ticket is at the top.", "Open it and press Acknowledge, then read Tasha's email in Mail."],
      how: ["Browser → ServiceDesk → Tickets → open the new Bayside ticket", "Acknowledge"],
      target: "toast ticket-row ack",
      done: (s) => ticketOf(s, "circuit")?.ackAt != null,
    },
    {
      id: "look",
      title: "Can you reach Bayside?",
      text: "Try to get onto Bayside's router, S1-R1, the way you know. When that doesn't work, look from the other end of its link instead: HQ-R1's Gi0/1 goes to Bayside. Find out what state it's in.",
      hints: [
        "SSH Client → S1-R1 first. When it times out, SSH Client → HQ-R1 (the noc login is in the Vault).",
        "On HQ-R1, the command from Monday that lists every interface with its Status and Protocol.",
      ],
      how: ["SSH Client → S1-R1 (it times out: Bayside is cut off)", "SSH Client → HQ-R1, log in as noc", "HQ-R1# show ip interface brief"],
      target: "ssh",
      done: (s) => s.ran("hqr", /^sh\w*\s+(ip\s+int\w*\s+br\w*|int\w*)/i),
    },
    {
      id: "meaning",
      title: "What does that mean?",
      text: "Gi0/1 says down/down. Read both words: Status is the physical link (is there any signal on the wire?) and Protocol is whether data can flow over it. \"administratively down\" would mean someone typed shutdown. Plain down/down means nobody shut it: the link itself has lost its signal.",
      quiz: {
        question: "HQ-R1 Gi0/1 is down/down, not administratively down, and nothing changed today. What does that tell you?",
        options: [
          { id: "signal", text: "Nobody shut it: the link has lost its signal somewhere between HQ-R1 and Bayside", right: true, why: "Right. down/down without \"administratively\" means the port is enabled but there's no signal. The fault is somewhere along the link: the cable, the router at the far end, or the line in between. Next: find out which." },
          { id: "shut", text: "Someone typed shutdown on it", why: "That would show \"administratively down\". This port was never shut: it's enabled and waiting for a signal that isn't there." },
          { id: "power", text: "HQ-R1 has lost power", why: "You're logged into HQ-R1 and it's answering you, so it definitely has power." },
          { id: "noshut", text: "It just needs no shutdown", why: "no shutdown only fixes a port that was shut down (administratively down). This one is already enabled; there's simply no signal on it." },
        ],
      },
      target: "terminal-pane",
      done: (s) => s.hasFlag("quiz:meaning"),
    },
    {
      id: "console",
      title: "Look from Bayside's end too",
      text: "There's a back door. The console server, OOB-CS1, sits at head office and connects over 4G (mobile data, not our network) to the console port of every router. It works even when a store is cut off. Open S1-R1 through it (the console server has its own login, in the Vault), press Enter to get the router's console, and check its interfaces: is the router alive, and what does its end of the link say? (Ignore Gi0/2: it's a spare port, shut down on purpose.)",
      hints: [
        "SSH Client → \"▸ Sessions\" (top left, if the list is hidden) → Out-of-band console → S1-R1. Log in with the console server's own login from the Vault.",
        "Once you're on S1-R1, the same command you just ran on HQ-R1. Look at Gi0/1.",
      ],
      how: ["SSH Client → ▸ Sessions → Out-of-band console → S1-R1 (OOB-CS1:2)", "login as: oob, password: from the Vault (Console server OOB-CS1)", "Press Enter for the router's console, then enable", "S1-R1# show ip interface brief: look at Gi0/1"],
      target: "ssh ssh-sessions oob-s1r",
      done: (s) => s.seen("oob:s1r") && s.ran("s1r", /^sh\w*\s+(ip\s+int\w*\s+br\w*|int\w*)/i),
    },
    {
      id: "safe",
      title: "Is it safe?",
      text: "Marcus is back from his meeting and reads over your shoulder: \"Some people would run clear ip ospf process on HQ-R1 now, to make it look for Bayside again.\" That command restarts OSPF on the router: every neighbour it has is dropped and rebuilt from scratch.",
      quiz: {
        question: "Should you run clear ip ospf process on HQ-R1?",
        options: [
          { id: "no", text: "No: it would briefly interrupt Harbourfront too, and it can't repair a dead link anyway", right: true, why: "Exactly. Restarting OSPF drops every neighbour, including Harbourfront, which is working fine. And OSPF can't bring up a neighbour over a link with no signal. It would cause a second outage and fix nothing." },
          { id: "yes", text: "Yes: OSPF will find Bayside again", why: "OSPF can only form a neighbour over a working link. Gi0/1 has no signal, so there's nothing for it to find. Fix the link first; OSPF comes back by itself." },
          { id: "harmless", text: "Yes: it's harmless, so it's worth a try", why: "Not harmless: it drops every OSPF neighbour on HQ-R1, so Harbourfront would blip too. Never run something that hurts a working site just to see what happens." },
        ],
      },
      target: "terminal-pane",
      done: (s) => s.hasFlag("quiz:safe"),
    },
    {
      id: "circuit",
      title: "Find its name",
      text: "Both routers are alive and both ends are down/down: the line between them is dead. The lines between our sites are circuits we rent from a carrier, and each one has an ID that carrier needs before it can do anything. New command: show interfaces description lists every interface with the label we gave it: what it connects to, its circuit ID and who provides it.",
      hints: [
        "On HQ-R1 (SSH Client): look at the label on Gi0/1. The runbook's \"Who fixes what\" (Runbook on the desktop) says what to do with it.",
        "HQ-R1# show interfaces description. The Description column for Gi0/1 has the circuit ID and the carrier.",
      ],
      hintTargets: ["wiki url-wiki rb-who-fixes-what", undefined],
      how: ["HQ-R1# show interfaces description", "Gi0/1 → CIR-1104 to Bayside (Carib Fibre)"],
      target: "terminal-pane",
      done: (s) => s.ran("hqr", /^sh\w*\s+int\w*\s+desc\w*/i),
    },
    {
      id: "escalate",
      title: "Whose problem is it?",
      text: "New: escalating. When something belongs to another team, your job is to hand it over properly so they can start straight away. Check \"Who fixes what\" in the runbook, escalate from the ticket to that team, and add a note with the circuit ID, what you checked at both ends, and that nothing changed on our side.",
      hints: [
        "The runbook (Runbook on the desktop) → \"Who fixes what\": the line about down/down with no change on our side. Then the \"Escalate or inform\" box in the ticket.",
        "In the ticket: choose \"Carrier: Carib Fibre NOC\" and press Send, then add a note with CIR-1104 and what you found.",
      ],
      hintTargets: ["wiki url-wiki rb-who-fixes-what", "url-helpdesk escalate note"],
      how: [
        "1. ServiceDesk → the Bayside ticket → Escalate or inform → \"Carrier: Carib Fibre NOC\" → Send",
        "2. Add a note: HQ-R1 Gi0/1 and S1-R1 Gi0/1 both down/down, CIR-1104, no changes on our side → Add",
      ],
      target: "url-helpdesk",
      done: (s) => !!ticketOf(s, "circuit")?.escalations.some((item) => item.to === "carrier"),
    },
    {
      id: "prove",
      title: "Check their fix yourself",
      text: "When Carib Fibre says it's fixed, don't just take their word for it. Check Gi0/1 on HQ-R1, then check the routers are talking again: show ip ospf neighbor lists the routers HQ-R1 talks to. All you need from it tonight: FULL means they're talking again.",
      hints: [
        "On HQ-R1 (SSH Client), once Carib Fibre's email arrives: the interface first, then the neighbours.",
        "show ip interface brief (Gi0/1 up/up), then show ip ospf neighbor (look for FULL).",
      ],
      how: ["HQ-R1# show ip interface brief (Gi0/1 up/up)", "HQ-R1# show ip ospf neighbor (2.2.2.2 … FULL)"],
      target: "terminal-pane",
      done: (s) => c.ifaceUp("hqr", "GigabitEthernet0/1")(s.lab) && s.ranAfter("escalate", "hqr", /^sh\w*\s+ip\s+ospf\s+nei\w*/i),
    },
    {
      id: "tasha",
      title: "Wait for the store to confirm",
      text: "Green on our side isn't fixed until the store says so. Wait for Tasha's email.",
      hints: ["It pops up at the bottom right. Open it in Mail."],
      target: "mail url-mail",
      done: (s) => resolved(s, "circuit") || s.state.messages.some((message, index) => message.subject === "Bayside is back!" && s.hasFlag(`readmsg:${index}`)),
    },
    {
      id: "confirm",
      title: "Note it and close it",
      text: "Write the note and close the ticket once Netwatch's alerts have cleared. Fill in the blanks in this template (or write your own), add it as a note, then resolve with the right cause.",
      hints: ["ServiceDesk → the Bayside ticket. Which cause in the list is about the line between sites?", "Add the note, then Resolve with the carrier cause. If it won't close, wait a few seconds for Netwatch to clear."],
      examples: [
        {
          label: "Note template (fill in the blanks)",
          text: "Bayside offline from 18:__. HQ-R1 Gi0/1 and S1-R1 Gi0/1 (via console server) both ____/____, no changes on our side. Circuit CIR-____ (Carib Fibre). Escalated, their ref CF-_____ (cause: ________ in their cabinet). Restored: Gi0/1 up/up, OSPF ____ with Bayside, Tasha confirmed the tills are working.",
        },
      ],
      target: "note resolve",
      done: (s) => resolved(s, "circuit"),
    },
    {
      id: "python",
      title: "Before you go: run the site check",
      text: "This script is ready-made: you only run it and read the result. Open Code, paste the noc password from the Vault into site_check.py and press Run. It logs into every router and lists its interfaces and OSPF neighbours. Check that every neighbour says FULL.",
      hints: ["Code on the desktop → site_check.py. The password is in the Vault.", "Paste it between the quotes on the PASSWORD line, then press Run."],
      how: ["Code → site_check.py", "PASSWORD = \"(paste from the Vault)\"", "Run (or Ctrl+Enter)"],
      target: "code",
      done: (s) => s.seen("python"),
    },
    {
      id: "logging",
      title: "Bonus: give HQ-R1 a memory",
      text: "Optional, skip it if you like. HQ-R1 couldn't tell you when Bayside dropped: its event log is switched off. show logging shows it (\"Buffer logging: disabled\"). In configuration mode, logging buffered turns it on, so next time the router keeps a record of what happened. Then make it survive a reboot.",
      hints: ["On HQ-R1: show logging first, then configuration mode.", "configure terminal → logging buffered → end, then save it like on Monday."],
      how: ["HQ-R1# show logging", "HQ-R1# configure terminal", "HQ-R1(config)# logging buffered", "HQ-R1(config)# end", "HQ-R1# copy running-config startup-config"],
      target: "terminal-pane",
      optional: true,
      done: (s) => s.ran("hqr", /^logg\w*\s+buf\w*/i) && s.ran("hqr", /^(cop\w*\s+r[\w-]*\s+st[\w-]*|wr\w*(\s+mem\w*)?)$/i),
    },
    {
      ...HANDOVER_STEP,
      text: "Last job: the handover. Write it yourself: the ticket number, when it started, what you found at both ends, who you escalated to (with their reference), how you confirmed the fix and what the site check showed.",
      hints: ["ServiceDesk → Shift handover. The carrier's reference is in their email."],
      target: "handover url-helpdesk",
    },
  ],
  cover: {
    image: "week1-wed/01-opening",
    alt: "Sunset in the network operations room. Marcus waves on his way out to a meeting, a laptop under his arm, while the new engineer settles in beside a crate of coconuts with a sticky note on it.",
  },
  story: [
    {
      id: "problem",
      image: "week1-wed/02-problem",
      alt: "At the Bayside supermarket, a calm iguana sits on top of a red card machine. Tasha stares at him in disbelief while a customer politely holds her card out to the iguana.",
      title: "The problem arrives",
      text: "At Bayside, every card machine glows red. On top of card machine 1 sits a large, calm iguana. Tasha stares at him. A customer politely offers him her card.",
      when: (s) => !!ticketOf(s, "circuit"),
    },
    {
      id: "investigation",
      image: "week1-wed/03-investigation",
      alt: "Alone at night, the engineer studies two terminal windows, chin in hand. Marcus's chair is empty, his jacket over the back; on the wall map, the top dot is red.",
      title: "On your own",
      text: "Marcus's chair is empty. The top dot on the wall map is red. Bayside won't even answer you. Time to find another way in.",
      when: (s) => !!ticketOf(s, "circuit") && s.seen("ssh:hqr"),
    },
    {
      id: "discovery",
      image: "week1-wed/04-discovery",
      alt: "Marcus, back from his meeting with a laptop under his arm, leans in as the engineer points at a glowing line on the screen; the top dot on the wall map is still red.",
      title: "The discovery",
      text: "Marcus walks back in just as you find it. Both routers are alive. Both ends of the link say down/down. Whatever is wrong, it's in the line between them.",
      when: (s) => s.hasFlag("guide:console"),
    },
    {
      id: "fix",
      image: "week1-wed/05-fix",
      alt: "The engineer leans back with hands behind their head while Marcus gives a slow, proud clap; the top dot on the wall map turns green with a glowing ripple.",
      title: "The fix",
      text: "The Bayside link comes back. You didn't type a single fix tonight, and that was exactly the right call. Now prove it.",
      when: (s) => s.seen("linkup-seen") || (c.ifaceUp("hqr", "GigabitEthernet0/1")(s.lab) && s.hasFlag("carrier-wait")),
    },
  ],
  coach: [
    {
      id: "jump",
      from: "narrator",
      text: "Forty minutes later. Carib Fibre's engineer is at the cabinet, the coconut count is unchanged, and Kevin has not moved.",
      when: (s) => s.hasFlag("carrier-wait") && !c.ifaceUp("hqr", "GigabitEthernet0/1")(s.lab),
    },
    {
      id: "noshut",
      kind: "catch",
      text: "Good instinct, but this port was never shut: it's down/down, not administratively down. no shutdown can't bring back a signal that isn't there.",
      when: (s) => s.ran("hqr", /^no\s+sh/i) || s.ran("s1r", /^no\s+sh/i),
    },
    {
      id: "clear",
      kind: "catch",
      text: "Careful: clear ip ospf process drops every OSPF neighbour on the router, Harbourfront included, and it can't fix a dead link. Leave OSPF alone tonight.",
      when: (s) => s.ran("hqr", /^cl\w*\s+ip\s+ospf/i) || s.ran("s1r", /^cl\w*\s+ip\s+ospf/i),
    },
  ],
  linkWatch: {
    device: "hqr",
    port: "GigabitEthernet0/1",
    peer: "s1r",
    title: "Bayside link",
    show: (s) => !!ticketOf(s, "circuit"),
    healthy: (s) => c.ifaceUp("hqr", "GigabitEthernet0/1")(s.lab),
    // Nothing about down/down until the student has looked at both ends themselves.
    reveal: (s) => s.hasFlag("guide:console"),
    status: (s, healthy, revealed) => (healthy ? "Gi0/1 · link up · Bayside answering" : revealed ? "Gi0/1 · down/down at both ends" : "Bayside · not answering"),
    tag: (s) => (c.ifaceUp("hqr", "GigabitEthernet0/1")(s.lab) ? "up/up" : "down/down"),
  },
  ending: {
    image: "week1-wed/06-ending",
    alt: "Back at Bayside, the card machine glows green. Kevin the iguana sits on top of it looking very pleased with himself as a customer pays, Tasha laughs and someone films him on their phone.",
    title: "Shift complete",
    lines: [
      {
        from: "marcus",
        text: "A store you couldn't even reach, and you still proved exactly where the fault was: both ends alive, the line between them dead. You handed it to the right people with everything they needed, and you checked their work. That's a real NOC night. Good night.",
      },
      { from: "tasha", text: "Kevin is now on the staff noticeboard. Nobody knows who put him there." },
      { from: "kevin", text: "(blinks slowly)" },
    ],
  },
  handover: {
    prompt: "The outage: when it started, what you found at both ends, who you escalated to (with their reference), how you confirmed it was fixed, and what the site check showed.",
    example: "#4101 Bayside offline 18:05: HQ-R1 Gi0/1 and S1-R1 Gi0/1 (console server) both down/down, no changes our side. Circuit CIR-1104, escalated to Carib Fibre (CF-87102, iguana in their cabinet). Restored: Gi0/1 up/up, OSPF FULL with 2.2.2.2, Tasha confirmed. Site check: all routers up, all neighbours FULL.",
  },
  learn: [
    { command: "down/down vs administratively down", what: "down/down with no change on our side means the link lost its signal; administratively down means someone typed shutdown." },
    { command: "The console server (OOB)", what: "A back door over 4G to a router's console port, for when you can't reach it over the network." },
    { command: "show interfaces description", what: "The label on each interface: what it connects to, the circuit ID and who provides it." },
    { command: "Escalating to the carrier", what: "Prove it's their line, then hand it over with the circuit ID and what you checked." },
    { command: "show ip ospf neighbor", what: "FULL means the routers are talking again." },
    { command: "site_check.py", what: "A ready-made script that runs the same show commands on every router." },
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

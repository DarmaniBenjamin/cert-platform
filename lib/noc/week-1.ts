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
      hints: ["Does the alert say anything failed? \"Self-test started\" is not the same as \"battery failed\".", "The runbook's \"Who fixes what\" covers informational alerts: acknowledge, note it and close it."],
      how: ["Acknowledge the ticket", "Note: scheduled monthly UPS self-test, nothing failed", "Resolve with cause \"Informational: no action needed\""],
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

/**
 * Plays every NOC shift start to finish in the simulator, the way a good student would:
 * check that each incident raises the alerts it should, that the fix (or escalation) really
 * clears them, that nothing unplanned fires along the way and, on guided shifts, that the
 * guide follows along and finishes.
 *
 *   npx tsx scripts/noc-shifts.ts
 */
import { NocShift } from "../lib/noc/engine";
import * as c from "../lib/netsim/checks";
import { NOC_SHIFTS } from "../lib/noc/shifts";

type Step = {
  incident: string;
  /** Things the student opens first: pages ("url:..."), apps ("app:vault"), logins ("ssh:s1sw"). */
  marks?: (string | ((shift: NocShift) => string))[];
  console?: [string, string[]][];
  escalate?: "carrier" | "oncall" | "vendor" | "manager";
  /** Before the console commands (quick-check answers, for example). */
  before?: (shift: NocShift) => void;
  /** After the console commands and a couple of seconds (proving the fix, saving). */
  after?: (shift: NocShift) => void;
  /** After the wait, before the notes (reading the store's confirmation). */
  final?: (shift: NocShift) => void;
  note?: string;
  cause: string;
  wait?: number;
};

const D = "harbourpine.local";
const viewTicket = (incident: string) => (shift: NocShift) => `url:helpdesk.${D}/ticket/${shift.ticketFor(incident)?.id}`;

const PLAYS: Record<string, { before?: string[]; steps: Step[]; after?: string[] }> = {
  "week1-mon": {
    before: [`url:mail.${D}`, "read:marcus", `url:wiki.${D}/noc-runbook`, "app:vault"],
    steps: [
      {
        incident: "port",
        marks: [viewTicket("port"), `url:nms.${D}`, `url:helpdesk.${D}/changes`, "ssh:s1sw"],
        before: (shift) => {
          // A wrong answer first: it must explain, and not finish the step.
          const wrong = shift.answer("meaning", "cable");
          if (!wrong || wrong.right || shift.hasFlag("quiz:meaning")) throw new Error("a wrong quick-check answer finished the step");
          shift.answer("meaning", "shut");
          shift.answer("safe", "always");
          shift.answer("safe", "yes");
        },
        console: [["s1sw", ["", "enable", "show ip interface brief", "show interfaces status", "configure terminal", "interface fastethernet0/2", "no shutdown", "end"]]],
        after: (shift) => {
          for (const line of ["show ip interface brief", "copy running-config startup-config", ""]) shift.lab.submit("s1sw", line);
        },
        final: (shift) => {
          shift.mark("linkup-seen");
          const index = shift.state.messages.findIndex((message) => message.subject === "Counter 2 is back!");
          if (index < 0) throw new Error("Tasha's confirmation never arrived");
          shift.mark(`readmsg:${index}`);
          for (const id of ["problem", "investigation", "discovery", "fix"]) {
            if (shift.pendingStory()?.id !== id) throw new Error(`story card ${id} isn't the next one waiting (got ${shift.pendingStory()?.id ?? "none"})`);
            shift.mark(`story:${id}`);
          }
        },
        note: "S1-SW1 Fa0/2 administratively down after CHG-2181, no shutdown, up/up, Tasha confirmed.",
        cause: "port-shut",
        wait: 20,
      },
    ],
  },
  "week1-tue": {
    before: [`url:mail.${D}`, `url:helpdesk.${D}/changes`],
    steps: [
      { incident: "ups", cause: "noise" },
      {
        incident: "vlan",
        marks: ["app:ssh", "ssh:s2sw"],
        before: (shift) => {
          const wrong = shift.answer("meaning", "cable");
          if (!wrong || wrong.right || shift.hasFlag("quiz:meaning")) throw new Error("a wrong quick-check answer finished the step");
          shift.answer("meaning", "vlan");
          shift.answer("safe", "yes");
          shift.answer("safe", "no");
        },
        // Monday's fix first (it must only get a friendly catch), then the real one, the other correct way.
        console: [["s2sw", ["", "enable", "show interfaces status", "show vlan brief", "configure terminal", "interface fastethernet0/2", "no shutdown", "no switchport access vlan", "end"]]],
        after: (shift) => {
          for (const line of ["show vlan brief", "copy running-config startup-config", ""]) shift.lab.submit("s2sw", line);
        },
        final: (shift) => {
          shift.mark("linkup-seen");
          const index = shift.state.messages.findIndex((message) => message.subject === "TILL-H2 is back!");
          if (index < 0) throw new Error("Devon's confirmation never arrived");
          shift.mark(`readmsg:${index}`);
          for (const id of ["problem", "investigation", "discovery", "fix"]) {
            if (shift.pendingStory()?.id !== id) throw new Error(`story card ${id} isn't the next one waiting (got ${shift.pendingStory()?.id ?? "none"})`);
            shift.mark(`story:${id}`);
          }
          if (!(shift.state.coach ?? []).some((line) => line.id === "noshut")) throw new Error("no friendly catch for no shutdown");
        },
        note: "S2-SW1 Fa0/2 was in VLAN 20 after CHG-2190 (meant for Fa0/3). Back in VLAN 1, proved, Devon confirmed.",
        cause: "vlan",
        wait: 20,
      },
    ],
  },
  "week1-wed": {
    before: [`url:mail.${D}`],
    steps: [
      {
        incident: "circuit",
        marks: ["ssh:hqr", "oob:s1r"],
        console: [
          ["hqr", ["", "enable", "show ip interface brief"]],
          ["s1r", ["", "enable", "show ip interface brief"]],
          ["hqr", ["show interfaces description"]],
        ],
        after: (shift) => {
          shift.answer("meaning", "shut");
          shift.answer("meaning", "signal");
          shift.answer("safe", "yes");
          shift.answer("safe", "no");
        },
        escalate: "carrier",
        wait: 30,
        final: (shift) => {
          if (!shift.hasFlag("carrier-wait")) throw new Error("the clock never skipped ahead after escalating");
          if (!c.ifaceUp("hqr", "GigabitEthernet0/1")(shift.lab)) throw new Error("the carrier never restored CIR-1104 (no real waiting expected)");
          shift.lab.submit("hqr", "show ip ospf neighbor");
          for (let i = 0; i < 15; i++) shift.advance(1);
          const index = shift.state.messages.findIndex((message) => message.subject === "Bayside is back!");
          if (index < 0) throw new Error("Tasha never confirmed");
          shift.mark(`readmsg:${index}`);
          for (const line of ["show logging", "configure terminal", "logging buffered", "end", "copy running-config startup-config", ""]) shift.lab.submit("hqr", line);
        },
        cause: "carrier",
      },
    ],
    after: ["python"],
  },
  "week1-thu": {
    steps: [
      { incident: "port", console: [["s1sw", ["", "enable", "configure terminal", "interface fastethernet0/3", "no shutdown", "end"]]], cause: "port-shut", wait: 15 },
      { incident: "route", console: [["s1r", ["", "enable", "configure terminal", "router ospf 1", "network 10.1.10.0 0.0.0.255 area 0", "end"]]], cause: "routing", wait: 10 },
    ],
  },
  "harbour-friday": {
    steps: [
      { incident: "dhcp", console: [["s1r", ["enable", "configure terminal", "no ip dhcp excluded-address 10.1.10.1 10.1.10.249", "ip dhcp excluded-address 10.1.10.1 10.1.10.20", "end"]]], cause: "dhcp", wait: 15 },
      { incident: "ups", cause: "noise" },
      { incident: "circuit", escalate: "carrier", cause: "carrier", wait: 45 },
      { incident: "ospf", console: [["s2r", ["enable", "configure terminal", "router ospf 1", "no passive-interface gigabitethernet0/1", "end"]]], cause: "ospf" },
      { incident: "acl", console: [["s1r", ["enable", "configure terminal", "ip access-list extended STORE1-LAN", "25 permit tcp 10.1.10.0 0.0.0.255 host 10.0.10.20 eq 8443", "end"]]], cause: "acl" },
    ],
  },
};

let failed = 0;
const fail = (message: string) => {
  failed++;
  console.log(`  ✗ ${message}`);
};

for (const scenario of NOC_SHIFTS) {
  console.log(scenario.title);
  const play = PLAYS[scenario.id];
  if (!play) {
    fail("no playthrough written for this shift");
    continue;
  }
  const shift = new NocShift(scenario);
  shift.advance(1);
  if (shift.state.tickets.length) fail(`tickets before anything happened: ${shift.state.tickets.map((t) => t.title).join("; ")}`);
  for (const mark of play.before ?? []) shift.mark(mark);
  for (const step of play.steps) {
    // Run the clock until this incident's ticket appears.
    for (let i = 0; i < 1200 && !shift.ticketFor(step.incident); i++) shift.advance(1);
    const ticket = shift.ticketFor(step.incident);
    if (!ticket) {
      fail(`${step.incident}: no ticket opened (guide on: ${shift.guideStep()?.id ?? "none"})`);
      continue;
    }
    const alerts = shift.alertsFor(ticket).map((alert) => alert.monitor);
    console.log(`  ${step.incident}: ticket #${ticket.id} "${ticket.title}" (alerts: ${alerts.join(", ")})`);
    for (const mark of step.marks ?? []) shift.mark(typeof mark === "string" ? mark : mark(shift));
    shift.acknowledge(ticket.id);
    step.before?.(shift);
    for (const [device, lines] of step.console ?? []) for (const line of lines) shift.lab.submit(device, line);
    if (step.after) {
      shift.advance(1);
      shift.advance(1);
      step.after(shift);
    }
    if (step.escalate) shift.escalate(ticket.id, step.escalate);
    for (let i = 0; i < (step.wait ?? 3); i++) shift.advance(1);
    try {
      step.final?.(shift);
    } catch (problem) {
      fail(`${step.incident}: ${(problem as Error).message}`);
    }
    shift.note(ticket.id, step.note ?? `Investigated ${step.incident} and fixed it during the test run.`);
    const error = shift.resolve(ticket.id, step.cause, `Root cause found and fixed during the test run for ${step.incident}.`);
    if (error) fail(`${step.incident}: ${error} (active: ${shift.alertsFor(ticket).filter((a) => a.clearedAt === null).map((a) => a.monitor).join(", ")})`);
    else console.log(`    resolved at ${shift.clock()}`);
  }
  for (const mark of play.after ?? []) shift.mark(mark);
  for (let i = 0; i < 60; i++) shift.advance(1);
  const unplanned = shift.state.tickets.filter((ticket) => ticket.incident.startsWith("unplanned:"));
  if (unplanned.length) fail(`unplanned tickets: ${unplanned.map((t) => t.title).join("; ")}`);
  const open = shift.state.alerts.filter((alert) => alert.clearedAt === null);
  if (open.length) fail(`alerts still active at the end: ${open.map((a) => a.monitor).join(", ")}`);
  if (!shift.state.complete) fail("the shift never completed");
  if (scenario.guide) {
    const waiting = shift.guideStep();
    if (waiting?.id !== "handover") fail(`guide stuck on "${waiting?.id ?? "nothing"}" (expected the handover step)`);
    const catches = (shift.state.coach ?? []).filter((line) => line.kind === "catch" && !(scenario.id === "week1-tue" && line.id === "noshut"));
    if (catches.length) fail(`friendly catches fired on a clean run: ${catches.map((line) => line.id).join(", ")}`);
  }
  shift.submitHandover("Test run handover: every ticket fixed and closed, nothing open for the next shift.");
  if (scenario.guide && shift.guideStep()) fail("guide not finished after the handover");
  if (!shift.state.ended) fail("handover didn't end the shift");
  const report = shift.report();
  console.log(`  debrief: ${report.map((row) => `${row.ticket.incident} ${row.score}/4`).join(", ")}`);
}

console.log(failed ? `\n${failed} problem(s)` : "\nAll shifts play through cleanly.");
process.exit(failed ? 1 : 0);

/**
 * Plays every NOC shift start to finish in the simulator, the way a good student would:
 * check that each incident raises the alerts it should, that the fix (or escalation) really
 * clears them, and that nothing unplanned fires along the way.
 *
 *   npx tsx scripts/noc-shifts.ts
 */
import { NocShift } from "../lib/noc/engine";
import { SHIFT_1 } from "../lib/noc/shift-1";

type Step = { incident: string; console?: [string, string[]][]; escalate?: "carrier" | "oncall" | "vendor" | "manager"; cause: string; wait?: number };

const PLAYS: Record<string, Step[]> = {
  "harbour-friday": [
    { incident: "dhcp", console: [["s1r", ["enable", "configure terminal", "no ip dhcp excluded-address 10.1.10.1 10.1.10.249", "ip dhcp excluded-address 10.1.10.1 10.1.10.20", "end"]]], cause: "dhcp", wait: 15 },
    { incident: "ups", cause: "noise" },
    { incident: "circuit", escalate: "carrier", cause: "carrier", wait: 45 },
    { incident: "ospf", console: [["s2r", ["enable", "configure terminal", "router ospf 1", "no passive-interface gigabitethernet0/1", "end"]]], cause: "ospf" },
    { incident: "acl", console: [["s1r", ["enable", "configure terminal", "ip access-list extended STORE1-LAN", "25 permit tcp 10.1.10.0 0.0.0.255 host 10.0.10.20 eq 8443", "end"]]], cause: "acl" },
  ],
};

let failed = 0;
const fail = (message: string) => {
  failed++;
  console.log(`  ✗ ${message}`);
};

for (const scenario of [SHIFT_1]) {
  console.log(scenario.title);
  const shift = new NocShift(scenario);
  shift.advance(1);
  if (shift.state.tickets.length) fail(`tickets before anything happened: ${shift.state.tickets.map((t) => t.title).join("; ")}`);
  for (const step of PLAYS[scenario.id]) {
    // Run the clock until this incident's ticket appears.
    for (let i = 0; i < 1200 && !shift.ticketFor(step.incident); i++) shift.advance(1);
    const ticket = shift.ticketFor(step.incident);
    if (!ticket) {
      fail(`${step.incident}: no ticket opened`);
      continue;
    }
    const alerts = shift.alertsFor(ticket).map((alert) => alert.monitor);
    console.log(`  ${step.incident}: ticket #${ticket.id} "${ticket.title}" (alerts: ${alerts.join(", ")})`);
    shift.acknowledge(ticket.id);
    for (const [device, lines] of step.console ?? []) for (const line of lines) shift.lab.submit(device, line);
    if (step.escalate) shift.escalate(ticket.id, step.escalate);
    for (let i = 0; i < (step.wait ?? 3); i++) shift.advance(1);
    const error = shift.resolve(ticket.id, step.cause, `Root cause found and fixed during the test run for ${step.incident}.`);
    if (error) fail(`${step.incident}: ${error} (active: ${shift.alertsFor(ticket).filter((a) => a.clearedAt === null).map((a) => a.monitor).join(", ")})`);
    else console.log(`    resolved at ${shift.clock()}`);
  }
  for (let i = 0; i < 60; i++) shift.advance(1);
  const unplanned = shift.state.tickets.filter((ticket) => ticket.incident.startsWith("unplanned:"));
  if (unplanned.length) fail(`unplanned tickets: ${unplanned.map((t) => t.title).join("; ")}`);
  const open = shift.state.alerts.filter((alert) => alert.clearedAt === null);
  if (open.length) fail(`alerts still active at the end: ${open.map((a) => a.monitor).join(", ")}`);
  if (!shift.state.complete) fail("the shift never completed");
  const report = shift.report();
  console.log(`  debrief: ${report.map((row) => `${row.ticket.incident} ${row.score}/4`).join(", ")}`);
}

console.log(failed ? `\n${failed} problem(s)` : "\nAll shifts play through cleanly.");
process.exit(failed ? 1 : 0);

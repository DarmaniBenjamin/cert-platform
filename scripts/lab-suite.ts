/**
 * The solver behind scripts/mega-labs.ts and scripts/practice-labs.ts: proves every lab in a
 * suite can be solved, and writes its hints and generated configs.
 *
 * Troubleshooting labs first get their broken network: the matching build lab's solution
 * (config commands only, per device) with the faults from MEGA_FAULTS injected.
 *
 * Then, for each lab, it builds the network, checks that the tasks don't already pass, and
 * types the solution from lib/netsim/mega-solutions.ts into the simulator one command at a
 * time (entering and leaving config mode as needed). Any IOS error fails the lab. At the end
 * every task must pass. The prompts seen along the way become the task hints, so a hint
 * always shows the exact mode each command runs in. Everything is written to
 * lib/netsim/mega-data.ts.
 */
import { writeFileSync } from "node:fs";
import { Lab } from "../lib/netsim/lab";
import { isHost } from "../lib/netsim/labs";
import type { LabSpec } from "../lib/netsim/labs";
import { SECRET } from "../lib/netsim/mega/kit";
import { format6, pcIpv6 } from "../lib/netsim/ipv6";
import type { Fault, Step } from "../lib/netsim/mega-solutions";

/** One set of generated labs (the mega labs, the practice labs...) and where its data goes. */
export type Suite = {
  labs: LabSpec[];
  solutions: Record<string, Step[][]>;
  faults: Record<string, { from: string; faults: Fault[] }>;
  derived: Record<string, string[]>;
  hints: Record<string, [string, string][][]>;
  presets: Record<string, Record<string, string[]>>;
  /** Where to write the generated hints and presets. */
  dataFile: string;
  hintsName: string;
  presetsName: string;
  source: string;
};

const EXEC = /^(show|ping|traceroute|copy|write|wr|clear|debug|undebug|ssh|telnet|terminal|reload)\b|^(enable|disable|configure terminal|end)$/
const ERROR = /^% (Invalid|Incomplete|Ambiguous|Unknown|Unrecognized)|^%Error|^Command rejected|% Bad/m;

type Hint = [string, string][];

/** A build lab's finished configuration, per device: the config commands of its solution, in order. */
function configOf(S: Suite, buildId: string): Record<string, string[]> {
  const spec = S.labs.find((lab) => lab.id === buildId)!;
  const out: Record<string, string[]> = {};
  for (const device of spec.devices) if ("preset" in device || !isHost(device)) out[device.id] = [...(("preset" in device && device.preset) || [])];
  for (const task of S.solutions[buildId] ?? []) {
    // Each task starts again from global config (as the build solution did).
    for (const lines of Object.values(out)) if (lines.length && lines[lines.length - 1] !== "end") lines.push("end", "configure terminal");
    for (const step of task) {
      if (typeof step === "string") continue;
      const [id, line] = step;
      if (!out[id] || EXEC.test(line)) continue;
      out[id].push(line);
    }
  }
  // Tidy up: no trailing or doubled mode changes.
  for (const [id, lines] of Object.entries(out)) {
    const tidy: string[] = [];
    for (const line of lines) {
      if (line === "configure terminal" && tidy[tidy.length - 1] === "end") {
        tidy.push(line);
        continue;
      }
      if (line === "end" && tidy[tidy.length - 2] === "end" && tidy[tidy.length - 1] === "configure terminal") continue;
      tidy.push(line);
    }
    while (tidy.length && (tidy[tidy.length - 1] === "configure terminal" || tidy[tidy.length - 1] === "end")) tidy.pop();
    out[id] = tidy;
  }
  return out;
}

function brokenNetwork(S: Suite, fixId: string, problems: string[]): Record<string, string[]> {
  const { from, faults: original } = S.faults[fixId];
  const faults = original.map((fault) => ({ ...fault }));
  const config = configOf(S, from);
  // {mac:ap} stands for a device's MAC address (APs are tagged by MAC on the controller).
  const spec = S.labs.find((lab) => lab.id === fixId)!;
  const probe = new Lab(spec, 0);
  const macs = (line: string) => line.replace(/\{mac:([a-z0-9]+)\}/g, (_, target: string) => probe.device(target).pc!.mac);
  for (const lines of Object.values(config)) lines.forEach((line, index) => (lines[index] = macs(line)));
  for (const fault of faults) {
    fault.add = fault.add?.map(macs);
    fault.with = fault.with?.map(macs);
    if (fault.find) fault.find = macs(fault.find);
  }
  for (const fault of faults) {
    const lines = config[fault.device];
    if (!lines) {
      problems.push(`fault on unknown device ${fault.device}`);
      continue;
    }
    if (fault.add) lines.push(...fault.add);
    if (fault.find === undefined) continue;
    // With `after`, the line must sit in that section: the closest section header above it
    // (interface, router, pool, ACL, line...) must be `after`.
    const SECTION = /^(interface|router|ip dhcp pool|ip access-list|line|vlan|spanning-tree mst configuration|route-map|ipv6 router|wlan|wireless profile|wireless tag|ap)\b/;
    const at = lines.findIndex((line, index) => {
      if (line !== fault.find) return false;
      if (fault.after === undefined) return true;
      for (let back = index - 1; back >= 0; back--) if (SECTION.test(lines[back])) return lines[back] === fault.after;
      return false;
    });
    if (at < 0) {
      problems.push(`fault: "${fault.find}"${fault.after ? ` after "${fault.after}"` : ""} not found on ${fault.device}`);
      continue;
    }
    lines.splice(at, 1, ...(fault.with ?? []));
  }
  return config;
}

function solve(S: Suite, labId: string, presets: Record<string, Record<string, string[]>>): { hints: Hint[]; problems: string[] } {
  const spec = S.labs.find((lab) => lab.id === labId)!;
  const steps = S.solutions[labId];
  const problems: string[] = [];
  if (!steps) return { hints: [], problems: ["no solution"] };
  if (steps.length !== spec.tasks.length) problems.push(`solution has ${steps.length} tasks, lab has ${spec.tasks.length}`);

  // A troubleshooting lab: build its broken network and use it.
  if (S.faults[labId]) {
    const config = brokenNetwork(S, labId, problems);
    presets[labId] = {};
    for (const device of spec.devices) {
      if (isHost(device) || !("model" in device) || !config[device.id]) continue;
      if (!S.derived[labId]?.includes(device.id) || isHost(device)) continue;
      if (!("preset" in device) && isHost(device)) continue;
      (device as { preset?: string[] }).preset = config[device.id];
      presets[labId][device.id] = config[device.id];
    }
  }

  const lab = new Lab(spec, 0);
  // Presets must apply cleanly too.
  for (const device of spec.devices) {
    const dev = lab.device(device.id);
    const named = "preset" in device ? [...(device.preset ?? [])].reverse().find((line) => /^hostname \S+$/.test(line))?.slice(9) : undefined;
    if (dev.ios && named && dev.ios.cfg.hostname !== named) problems.push(`${device.id}: preset didn't apply`);
  }
  // Factory-fresh devices start in the setup dialog: answer no, like the student would.
  for (const id of lab.order) {
    const dev = lab.device(id);
    if (!dev.ios || !dev.pending) continue;
    lab.submit(id, "no");
    let guard = 0;
    while (dev.pending && guard++ < 3) lab.submit(id, "");
  }
  const before = lab.progress();
  before.forEach((done, index) => done && problems.push(`task ${index + 1} "${spec.tasks[index].title}" already passes at the start`));

  const quiet = (id: string, line: string) => lab.submit(id, line);
  const hints: Hint[] = steps.map((task) => {
    const hint: Hint = [];
    // Each task's hint starts from global config, not from wherever the last task left off.
    for (const id of lab.order) {
      const ios = lab.device(id).ios;
      if (!ios || lab.device(id).pending) continue;
      if (!["user", "priv", "config"].includes(ios.session.mode)) quiet(id, "exit");
      if (!["user", "priv", "config"].includes(ios.session.mode)) quiet(id, "end");
      // Start every task logged in at privileged EXEC, like a student who has been working all along.
      if (ios.session.mode === "user") {
        quiet(id, "enable");
        if (lab.device(id).pending?.secret) quiet(id, SECRET);
      }
    }
    for (const step of task as Step[]) {
      if (typeof step === "string") {
        hint.push(["", `— ${step} —`]);
        continue;
      }
      const [id, raw] = step;
      // {ipv6:pc} stands for a PC's SLAAC address, known only once the network is up.
      const line = raw
        .replace(/\{ipv6:([a-z0-9]+)\}/g, (_, target: string) => {
          const address = pcIpv6(lab, lab.device(target)).address;
          return address ? format6(address.value) : "::";
        })
        .replace(/\{mac:([a-z0-9]+)\}/g, (_, target: string) => lab.device(target).pc!.mac);
      const dev = lab.device(id);
      if (!dev) {
        problems.push(`unknown device ${id}`);
        continue;
      }
      if (dev.ios && !dev.pending) {
        const exec = EXEC.test(line);
        const mode = dev.ios.session.mode;
        if (exec && line !== "end" && mode !== "user" && mode !== "priv") quiet(id, "end");
        if (dev.ios.session.mode === "user" && line !== "enable") {
          quiet(id, "enable");
          if (lab.device(id).pending?.secret) quiet(id, SECRET);
        }
        if (!exec && dev.ios.session.mode === "priv") quiet(id, "configure terminal");
      }
      const prompt = lab.prompt(id).trim();
      const start = dev.screen.length;
      lab.submit(id, line);
      // Accept the defaults of confirm prompts ("Destination filename [startup-config]?").
      let guard = 0;
      // (A yes/no question that defaults to no is left for the next step to answer.)
      while (dev.pending && !dev.pending.secret && !/\[no\]/i.test(dev.pending.prompt) && guard++ < 3) lab.submit(id, "");
      const output = dev.screen.slice(start).join("\n");
      if (ERROR.test(output)) problems.push(`${id} "${line}" -> ${output.split("\n").find((row) => ERROR.test(row))}`);
      hint.push([prompt, line]);
    }
    return hint;
  });

  const after = lab.progress();
  after.forEach((done, index) => !done && problems.push(`task ${index + 1} "${spec.tasks[index].title}" does not pass after the solution`));
  return { hints, problems };
}

export function runSuite(S: Suite, wanted: string[]) {
  const ids = wanted.length ? wanted : S.labs.map((lab) => lab.id);
  const hints: Record<string, Hint[]> = { ...S.hints };
  const presets: Record<string, Record<string, string[]>> = { ...S.presets };
  let failed = 0;
  for (const id of ids) {
    if (!S.labs.some((lab) => lab.id === id)) {
      failed++;
      console.log(`✗ ${id}\n    no such lab`);
      continue;
    }
    const { hints: labHints, problems } = solve(S, id, presets);
    if (problems.length) {
      failed++;
      console.log(`✗ ${id}`);
      for (const problem of problems) console.log(`    ${problem}`);
    } else {
      console.log(`✓ ${id}`);
      hints[id] = labHints;
    }
  }
  // Keep only labs that still exist, in catalogue order.
  const keep = <T>(record: Record<string, T>) => Object.fromEntries(S.labs.filter((lab) => record[lab.id]).map((lab) => [lab.id, record[lab.id]]));
  writeFileSync(
    S.dataFile,
    `// Generated by ${S.source}. Do not edit by hand.\n` +
      `export const ${S.hintsName}: Record<string, [string, string][][]> = ${JSON.stringify(keep(hints), null, 1)};\n` +
      `export const ${S.presetsName}: Record<string, Record<string, string[]>> = ${JSON.stringify(keep(presets), null, 1)};\n`
  );
  console.log(`${ids.length - failed}/${ids.length} labs pass. Hints written for ${Object.keys(keep(hints)).length}.`);
  return failed;
}

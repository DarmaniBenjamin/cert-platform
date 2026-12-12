import type { Device, Topology } from "./types";
import { findIface, physUp } from "./net";
import { logicalPort } from "./l2proto";

/**
 * What the lab's network diagram shows live: the state of every cable, and the path of the
 * last ping a student ran. None of this changes the simulation; it only watches it.
 */

/** One ping as the diagram draws it: the routers and hosts it passed through, in order. */
export type PingTrace = { hops: string[]; ok: boolean; blockedBy?: string };

let collecting: PingTrace[] | null = null;
let chain: string[] | null = null;

/** Runs `work` and returns every ping it sent (empty when it sent none). */
export function collectPings(work: () => void): PingTrace[] {
  const found: PingTrace[] = [];
  collecting = found;
  try {
    work();
  } finally {
    collecting = null;
    chain = null;
  }
  return found;
}

/** Called by ping: starts following the echo request when a command is being watched. */
export function traceStart() {
  if (collecting) chain = [];
}

/** Called by forward for each device the echo request reaches. */
export function traceHop(deviceId: string) {
  if (chain && chain[chain.length - 1] !== deviceId) chain.push(deviceId);
}

/** Called by ping once the echo request is done: stops following before the reply is sent. */
export function traceStop() {
  const hops = chain;
  chain = null;
  return hops;
}

/** Called by ping with its result. */
export function traceResult(hops: string[] | null, ok: boolean, blockedBy?: string) {
  if (collecting && hops) collecting.push({ hops, ok, blockedBy });
}

export type CableState = "up" | "blocked" | "down";

/** True when spanning tree has this switch port blocking in every VLAN it runs on it. */
function stpBlocked(dev: Device, ifaceName: string) {
  if (dev.kind !== "switch" || !dev.stp) return false;
  const port = findIface(dev, ifaceName);
  if (!port?.switchport) return false;
  const name = logicalPort(dev, port).name;
  const records = Object.values(dev.stp)
    .map((tree) => tree?.ports?.[name])
    .filter((record) => !!record);
  return records.length > 0 && records.every((record) => record!.state !== "FWD");
}

/** Each cable's state, in the order of the lab's links: up, blocked by spanning tree, or down. */
export function cableStates(t: Topology & { links: { a: { device: string; iface: string }; b: { device: string; iface: string } }[] }): CableState[] {
  return t.links.map((link) => {
    const ends = [link.a, link.b].map((end) => {
      const dev = t.devices[end.device];
      const ifc = dev?.ios ? findIface(dev, end.iface) : undefined;
      if (dev?.kind === "pc") return { up: true, blocked: false };
      if (!dev || !ifc) return { up: false, blocked: false };
      return { up: physUp(t, dev, ifc), blocked: stpBlocked(dev, end.iface) };
    });
    if (!ends[0].up || !ends[1].up) return "down";
    if (ends[0].blocked || ends[1].blocked) return "blocked";
    return "up";
  });
}

/**
 * The full path of a ping through the drawing: the routed hops from the trace, with the
 * switches between each pair filled in (the shortest way over cables that are up and not
 * blocked by spanning tree).
 */
export function expandPath(t: Topology & { links: { a: { device: string; iface: string }; b: { device: string; iface: string } }[] }, hops: string[]): string[] {
  if (hops.length < 2) return hops;
  const states = cableStates(t);
  const next = new Map<string, string[]>();
  t.links.forEach((link, index) => {
    if (states[index] !== "up") return;
    next.set(link.a.device, [...(next.get(link.a.device) ?? []), link.b.device]);
    next.set(link.b.device, [...(next.get(link.b.device) ?? []), link.a.device]);
  });
  const isSwitch = (id: string) => t.devices[id]?.kind === "switch" && t.devices[id]?.ios?.family === "l2switch";
  const path = [hops[0]];
  for (let index = 1; index < hops.length; index++) {
    const from = hops[index - 1];
    const to = hops[index];
    // Breadth-first search through Layer 2 switches only.
    const before = new Map<string, string>([[from, ""]]);
    const queue = [from];
    while (queue.length && !before.has(to)) {
      const here = queue.shift()!;
      for (const there of next.get(here) ?? []) {
        if (before.has(there)) continue;
        if (there !== to && !isSwitch(there)) continue;
        before.set(there, here);
        queue.push(there);
      }
    }
    if (!before.has(to)) {
      path.push(to);
      continue;
    }
    const leg: string[] = [];
    for (let step = to; step !== from; step = before.get(step)!) leg.unshift(step);
    path.push(...leg);
  }
  return path;
}

/** The device that owns an IP address (an interface or a host), if any. */
export function ownerName(t: Topology, ip: string): string | null {
  for (const dev of Object.values(t.devices)) {
    if (dev.pc?.ip === ip) return dev.id;
    if (dev.ios?.cfg.ifaces.some((ifc) => ifc.ip === ip)) return dev.id;
  }
  return null;
}

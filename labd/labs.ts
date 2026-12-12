import { randomBytes } from "node:crypto";
import { Lab } from "@/lib/netsim/lab";
import { LABS, type LabSpec } from "@/lib/netsim/labs";
import { AUTOMATION_LABS } from "@/lib/netsim/automation-labs";
import { l3Ifaces } from "@/lib/netsim/net";
import { config } from "./config";

/**
 * Remote labs: a private copy of a network per student, running on the server so the student's
 * own computer can reach it. A fixed number of slots keeps memory use predictable on a small
 * server; each slot owns a block of ports (SSH and HTTPS, one per device).
 */

export type Endpoint = { device: string; name: string; address: string; sshPort: number; httpsPort: number };

export type RemoteLab = {
  slot: number;
  studentId: string;
  labId: string;
  title: string;
  lab: Lab;
  username: string;
  password: string;
  devices: Endpoint[];
  startedAt: number;
  lastActive: number;
  expiresAt: number;
};

const running = new Map<number, RemoteLab>();
/** Times students were turned away because every slot was busy (for the upgrade alert). */
const turnedAway: number[] = [];

export function findSpec(id: string): LabSpec | undefined {
  return AUTOMATION_LABS.find((lab) => lab.id === id) ?? LABS.find((lab) => lab.id === id);
}

export const sshPort = (slot: number, index: number) => config.sshBase + slot * config.portsPerSlot + index;
export const httpsPort = (slot: number, index: number) => config.httpsBase + slot * config.portsPerSlot + index;

function newPassword() {
  // Easy to type, hard to guess: four groups of four letters and digits, no look-alikes.
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(16);
  const chars = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]);
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join("")).join("-");
}

export function labFor(studentId: string) {
  for (const remote of running.values()) if (remote.studentId === studentId) return remote;
  return null;
}

export function labInSlot(slot: number) {
  return running.get(slot) ?? null;
}

export function allLabs() {
  return [...running.values()];
}

export function turnedAwayInLastDay() {
  const since = Date.now() - 24 * 3600_000;
  while (turnedAway.length && turnedAway[0] < since) turnedAway.shift();
  return turnedAway.length;
}

export type StartResult = { ok: true; lab: RemoteLab } | { ok: false; reason: "busy" | "unknown-lab" | "too-many-devices" };

export function startLab(studentId: string, labId: string): StartResult {
  const existing = labFor(studentId);
  if (existing) stopLab(existing.slot);
  const spec = findSpec(labId);
  if (!spec) return { ok: false, reason: "unknown-lab" };
  const ios = spec.devices.filter((device) => device.model !== "pc");
  if (ios.length > config.portsPerSlot) return { ok: false, reason: "too-many-devices" };
  let slot = -1;
  for (let i = 0; i < config.maxLabs; i++) if (!running.has(i)) {
    slot = i;
    break;
  }
  if (slot < 0) {
    turnedAway.push(Date.now());
    return { ok: false, reason: "busy" };
  }

  const lab = new Lab(spec);
  const username = "netadmin";
  const password = newPassword();
  // Every device gets the session's own login, so nobody else can use a student's lab.
  for (const id of lab.order) {
    const dev = lab.devices[id];
    if (!dev.ios) continue;
    dev.ios.cfg.users = [...dev.ios.cfg.users.filter((user) => user.name !== username), { name: username, privilege: 15, secret: password }];
  }

  const devices: Endpoint[] = lab.order
    .filter((id) => lab.devices[id].ios)
    .map((id, index) => ({
      device: id,
      name: lab.displayName(id),
      address: l3Ifaces(lab, lab.devices[id]).map((ifc) => ifc.ip).find(Boolean) ?? "",
      sshPort: sshPort(slot, index),
      httpsPort: httpsPort(slot, index),
    }));
  const now = Date.now();
  const remote: RemoteLab = {
    slot,
    studentId,
    labId,
    title: spec.title,
    lab,
    username,
    password,
    devices,
    startedAt: now,
    lastActive: now,
    expiresAt: now + config.maxHours * 3600_000,
  };
  running.set(slot, remote);
  return { ok: true, lab: remote };
}

export function stopLab(slot: number) {
  const remote = running.get(slot);
  if (!remote) return;
  running.delete(slot);
  for (const listener of stopListeners) listener(remote);
}

const stopListeners = new Set<(lab: RemoteLab) => void>();
export function onStop(listener: (lab: RemoteLab) => void) {
  stopListeners.add(listener);
}

export function touch(slot: number) {
  const remote = running.get(slot);
  if (remote) remote.lastActive = Date.now();
}

/** Ends labs that have been idle too long or reached their time limit. */
export function sweep() {
  const now = Date.now();
  for (const remote of [...running.values()]) {
    if (now - remote.lastActive > config.idleMinutes * 60_000 || now > remote.expiresAt) stopLab(remote.slot);
  }
}

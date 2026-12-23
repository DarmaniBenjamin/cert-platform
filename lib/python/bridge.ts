import type { Lab } from "@/lib/netsim/lab";
import type { Device } from "@/lib/netsim/types";
import { findIface, l3Ifaces } from "@/lib/netsim/net";

/**
 * What Python scripts in the browser can do to a simulated network: the functions behind the
 * netmiko-style and requests-style modules (lib/python/shims.ts). Every call runs against a live
 * Lab, so a script's changes show up in the devices' consoles, show commands and diagram.
 */

export class DeviceError extends Error {
  constructor(
    message: string,
    readonly kind: "connect" | "auth" | "command" | "http"
  ) {
    super(message);
  }
}

/** A device by its name ("R1"), id ("r1") or any IPv4 address it owns. */
export function findDevice(lab: Lab, host: string): Device | null {
  const want = host.trim().toLowerCase();
  for (const id of lab.order) {
    const dev = lab.devices[id];
    if (!dev.ios) continue;
    if (id.toLowerCase() === want || lab.displayName(id).toLowerCase() === want || dev.ios.cfg.hostname.toLowerCase() === want) return dev;
    if (l3Ifaces(lab, dev).some((ifc) => ifc.ip === want)) return dev;
  }
  return null;
}

/** Log lines IOS prints on its own (%LINK-3-UPDOWN ...), which netmiko-style output leaves out. */
const LOG_LINE = /^\*?(?:[A-Z][a-z]{2} +\d+ [\d:.]+: )?%[A-Z0-9_]+-\d-[A-Z0-9_]+:/;

/**
 * Runs lines on a device the way an SSH session would, and returns what they printed. The
 * device's own console (screen, mode, pending prompts) is left exactly as it was.
 */
function runLines(lab: Lab, dev: Device, lines: string[], mode: "priv" | "config") {
  const ios = dev.ios!;
  const savedScreen = dev.screen;
  const savedSession = { ...ios.session, ifSel: [...ios.session.ifSel], history: [...ios.session.history] };
  const savedPending = dev.pending;
  dev.screen = [];
  dev.pending = null;
  ios.session.mode = "priv";
  ios.session.ifSel = [];
  try {
    const all = mode === "config" ? ["configure terminal", ...lines, "end"] : lines;
    for (const line of all) {
      lab.submit(dev.id, line);
      // Answer confirmation prompts ("Destination filename [startup-config]?") with Enter.
      for (let i = 0; i < 3 && dev.pending; i++) lab.submit(dev.id, "");
    }
    // Drop log lines and the bare prompts IOS reprints after them.
    const out = dev.screen.filter((line) => !LOG_LINE.test(line));
    return out.filter((line, index) => !(/^\S+[#>]$/.test(line) && index < out.length - 1 && out[index + 1].startsWith(line)));
  } finally {
    dev.screen = savedScreen;
    dev.pending = savedPending;
    Object.assign(ios.session, savedSession);
  }
}

export function connect(lab: Lab, host: string, username: string, password: string) {
  const dev = findDevice(lab, host);
  if (!dev || (lab.managementReach && !lab.managementReach(dev.id, host))) {
    throw new DeviceError(`TCP connection to device failed. Device: ${host}, port 22. Common causes: wrong address, device not reachable.`, "connect");
  }
  // Local accounts, when the device has any, must match; with none configured any login works.
  const users = dev.ios!.cfg.users ?? [];
  if (users.length && !users.some((user) => user.name === username && (user.secret === password || user.password === password))) {
    throw new DeviceError(`Authentication to device failed. Device: ${host}, username: ${username}`, "auth");
  }
  return dev.id;
}

export function sendCommand(lab: Lab, id: string, command: string) {
  const dev = lab.devices[id];
  const out = runLines(lab, dev, [command], "priv");
  // Drop the echoed "R1#command" line and the blank line IOS ends with.
  return out
    .slice(1)
    .join("\n")
    .replace(/\n+$/, "");
}

export function sendConfigSet(lab: Lab, id: string, commands: string[]) {
  const dev = lab.devices[id];
  return runLines(lab, dev, commands, "config").join("\n").replace(/\n+$/, "");
}

export function prompt(lab: Lab, id: string) {
  return `${lab.devices[id].ios!.cfg.hostname}#`;
}

/* ---------- RESTCONF-style API ---------- */

type Reply = { status: number; body: unknown };

const IF_PATH = /^\/restconf\/data\/ietf-interfaces:interfaces(?:\/interface(?:=([^/?]+))?)?\/?$/;
const HOST_PATH = /^\/restconf\/data\/Cisco-IOS-XE-native:native\/hostname\/?$/;
const ROUTES_PATH = /^\/restconf\/data\/ietf-routing:routing-state\/?$/;

function prefixLength(mask = "") {
  return mask.split(".").reduce((sum, part) => sum + (Number(part) >>> 0).toString(2).replace(/0/g, "").length, 0);
}

function interfaceJson(dev: Device, name: string) {
  const ifc = findIface(dev, name)!;
  return {
    name: ifc.name,
    description: ifc.description ?? "",
    type: ifc.kind === "loopback" ? "iana-if-type:softwareLoopback" : "iana-if-type:ethernetCsmacd",
    enabled: !ifc.shutdown,
    "ietf-ip:ipv4": ifc.ip ? { address: [{ ip: ifc.ip, netmask: ifc.mask }] } : {},
  };
}

/** Handles one HTTP request to https://<device>/restconf/... and returns the status and JSON body. */
export function restconf(lab: Lab, method: string, url: string, body: unknown, auth: [string, string] | null): Reply {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new DeviceError(`Invalid URL '${url}': No scheme supplied. Perhaps you meant https://${url}?`, "http");
  }
  const dev = findDevice(lab, parsed.hostname);
  if (!dev) throw new DeviceError(`HTTPSConnectionPool(host='${parsed.hostname}', port=443): Max retries exceeded (connection refused)`, "http");
  const users = dev.ios!.cfg.users ?? [];
  if (users.length && !(auth && users.some((user) => user.name === auth[0] && (user.secret === auth[1] || user.password === auth[1])))) {
    return { status: 401, body: { errors: { error: [{ "error-tag": "access-denied", "error-message": "access denied" }] } } };
  }
  // Match on the raw path: interface names are sent with "/" encoded as %2F.
  const path = parsed.pathname;
  const verb = method.toUpperCase();

  const ifMatch = path.match(IF_PATH);
  if (ifMatch) {
    const name = ifMatch[1] ? decodeURIComponent(ifMatch[1]) : undefined;
    const ifaces = dev.ios!.cfg.ifaces.filter((ifc) => ifc.kind !== "subif" || ifc.ip);
    if (!name) {
      if (verb !== "GET") return { status: 405, body: null };
      return { status: 200, body: { "ietf-interfaces:interfaces": { interface: ifaces.map((ifc) => interfaceJson(dev, ifc.name)) } } };
    }
    const ifc = findIface(dev, name);
    if (!ifc) return { status: 404, body: { errors: { error: [{ "error-tag": "invalid-value", "error-message": `uri keypath not found: ${name}` }] } } };
    if (verb === "GET") return { status: 200, body: { "ietf-interfaces:interface": interfaceJson(dev, ifc.name) } };
    if (verb === "PATCH" || verb === "PUT") {
      const data = (body as Record<string, Record<string, unknown>> | null)?.["ietf-interfaces:interface"] ?? (body as Record<string, unknown> | null);
      if (!data || typeof data !== "object") return { status: 400, body: { errors: { error: [{ "error-tag": "malformed-message", "error-message": "body must be an ietf-interfaces:interface object" }] } } };
      const lines = [`interface ${ifc.name}`];
      if (typeof data.description === "string") lines.push(data.description ? `description ${data.description}` : "no description");
      if (typeof data.enabled === "boolean") lines.push(data.enabled ? "no shutdown" : "shutdown");
      const v4 = (data["ietf-ip:ipv4"] as { address?: { ip?: string; netmask?: string }[] } | undefined)?.address?.[0];
      if (v4?.ip && v4.netmask) lines.push(`ip address ${v4.ip} ${v4.netmask}`);
      runLines(lab, dev, lines, "config");
      return { status: 204, body: null };
    }
    return { status: 405, body: null };
  }

  if (HOST_PATH.test(path)) {
    if (verb === "GET") return { status: 200, body: { "Cisco-IOS-XE-native:hostname": dev.ios!.cfg.hostname } };
    if (verb === "PATCH" || verb === "PUT") {
      const name = (body as Record<string, unknown> | null)?.["Cisco-IOS-XE-native:hostname"];
      if (typeof name !== "string" || !/^[A-Za-z][\w-]{0,62}$/.test(name)) return { status: 400, body: { errors: { error: [{ "error-tag": "invalid-value", "error-message": "invalid hostname" }] } } };
      runLines(lab, dev, [`hostname ${name}`], "config");
      return { status: 204, body: null };
    }
    return { status: 405, body: null };
  }

  if (ROUTES_PATH.test(path) && verb === "GET") {
    const table = runLines(lab, dev, ["show ip route"], "priv");
    const routes = table
      .map((line) => line.match(/^([A-Z*]+)\*?\s+(\d+\.\d+\.\d+\.\d+)\/(\d+)(?:\s+\[[\d/]+\])?(?:\s+via\s+(\d+\.\d+\.\d+\.\d+))?.*?(?:,\s*([A-Za-z][\w/.-]*\d))?\s*$/))
      .filter((m): m is RegExpMatchArray => !!m)
      .map((m) => ({ "destination-prefix": `${m[2]}/${m[3]}`, "source-protocol": m[1].trim(), "next-hop": m[4] ?? null, interface: m[5] ?? null }));
    return { status: 200, body: { "ietf-routing:routing-state": { "routing-instance": [{ name: "default", ribs: { rib: [{ name: "ipv4-default", routes: { route: routes } }] } }] } } };
  }

  return { status: 404, body: { errors: { error: [{ "error-tag": "invalid-value", "error-message": `uri keypath not found: ${path}` }] } } };
}

/** Each device's name and management addresses, for the lesson's device list. */
export function deviceList(lab: Lab) {
  return lab.order
    .filter((id) => lab.devices[id].ios)
    .map((id) => ({ name: lab.displayName(id), addresses: l3Ifaces(lab, lab.devices[id]).map((ifc) => ifc.ip).filter(Boolean) }));
}

export { prefixLength };

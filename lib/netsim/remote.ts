import type { Device, IosSession, Pending, Topology } from "./types";
import { iosComplete, iosHelp, iosPrompt, iosSubmit } from "./ios/engine";
import { ownerOf, ping } from "./net";
import { isIp } from "./util";

/*
 * SSH and Telnet from a PC to a router or switch. The PC's console becomes a
 * VTY session on the remote device: commands run on that device with their
 * own session (mode, pending prompts), separate from the device's console.
 */

export interface RemoteSession {
  device: string;
  address: string;
  proto: "ssh" | "telnet";
  session: IosSession;
  pending: Pending | null;
}

const sessions = new WeakMap<Device, RemoteSession>();

export const remoteOf = (pc: Device) => sessions.get(pc);

/** Run fn on the remote device with the PC's VTY session swapped in, and collect what it printed. */
function inSession<T>(t: Topology, pc: Device, fn: (target: Device) => T): { result: T; lines: string[]; closed: boolean } | null {
  const remote = sessions.get(pc);
  const target = remote ? t.devices[remote.device] : undefined;
  if (!remote || !target?.ios) {
    sessions.delete(pc);
    return null;
  }
  const ios = target.ios;
  const saved = { session: ios.session, pending: target.pending, length: target.screen.length, ran: target.ran?.length ?? 0 };
  ios.session = remote.session;
  target.pending = remote.pending;
  let result: T;
  let reloaded = false;
  try {
    result = fn(target);
  } finally {
    // A reload replaces the device's session object: the device reboots on its
    // own console and the connection drops.
    reloaded = ios.session !== remote.session;
    if (!reloaded) {
      remote.pending = target.pending;
      ios.session = saved.session;
      target.pending = saved.pending;
    }
  }
  // Commands run over the connection also count on the PC, so labs can check
  // that something was done remotely ("remote ssh r1 show users").
  for (const cmd of target.ran?.slice(saved.ran) ?? []) {
    pc.ran ??= [];
    pc.ran.push(`remote ${remote.proto} ${remote.device} ${cmd}`.slice(0, 200));
  }
  if (reloaded) return { result: result!, lines: [], closed: true };
  const lines = target.screen.splice(saved.length);
  // "exit" or "logout" ends a VTY session instead of returning to "Press RETURN".
  const end = lines.findIndex((line) => / con0 is now available$/.test(line));
  return { result: result!, lines: end >= 0 ? lines.slice(0, end) : lines, closed: end >= 0 };
}

export function remoteSubmit(t: Topology, pc: Device, line: string, now: number) {
  const remote = sessions.get(pc)!;
  const run = inSession(t, pc, (target) => iosSubmit(t, target, line, now));
  if (!run) return;
  pc.screen.push(...run.lines);
  if (run.closed) {
    sessions.delete(pc);
    pc.screen.push("", `[Connection to ${remote.address} closed by foreign host]`, "");
  }
}

export function remotePrompt(t: Topology, pc: Device) {
  return inSession(t, pc, (target) => iosPrompt(target))?.result ?? "";
}

export function remoteSecret(t: Topology, pc: Device) {
  return !!sessions.get(pc)?.pending?.secret;
}

export function remoteHelp(t: Topology, pc: Device, input: string) {
  const run = inSession(t, pc, (target) => {
    if (target.pending) return false;
    iosHelp(t, target, input);
    return true;
  });
  if (run) pc.screen.push(...run.lines);
  return !!run?.result;
}

export function remoteComplete(t: Topology, pc: Device, input: string) {
  return inSession(t, pc, (target) => iosComplete(target, input))?.result ?? input;
}

function open(pc: Device, target: Device, address: string, proto: "ssh" | "telnet", user?: string) {
  // A privilege 15 account lands straight in privileged EXEC (R1#), as on a real router.
  const privilege = user ? target.ios!.cfg.users.find((item) => item.name === user)?.privilege : undefined;
  sessions.set(pc, {
    device: target.id,
    address,
    proto,
    session: { mode: privilege === 15 ? "priv" : "user", ifSel: [], lineSel: "con", vlanSel: 1, ospfSel: 1, history: [], vty: true, vtyUser: user, vtyFrom: pc.pc!.ip },
    pending: null,
  });
  const banner = target.ios!.cfg.bannerMotd;
  return banner !== undefined ? ["", ...banner.split("\n"), ""] : [""];
}

/** Find and reach the device that owns address, or explain why the connection fails. */
function connect(t: Topology, pc: Device, address: string, port: number) {
  if (!isIp(address)) return { error: [`ssh: Could not resolve hostname ${address}: No such host is known.`] };
  const owner = ownerOf(t, address);
  if (!owner?.dev.ios || !ping(t, pc, address).ok) {
    return { error: port === 22 ? [`ssh: connect to host ${address} port 22: Connection timed out`] : ["Connecting To " + address + "...Could not open connection to the host, on port 23: Connect failed"] };
  }
  const vty = owner.dev.ios.cfg.vty;
  const allowed = vty.transportInput ?? "all";
  const refused = allowed === "none" || (port === 22 ? allowed === "telnet" : allowed === "ssh");
  if (refused || (port === 22 && !owner.dev.ios.cfg.rsaBits)) {
    return { error: port === 22 ? [`ssh: connect to host ${address} port 22: Connection refused`] : ["Connecting To " + address + "...Could not open connection to the host, on port 23: Connect failed"] };
  }
  return { target: owner.dev };
}

/** ssh -l user host, or ssh user@host */
export function pcSsh(t: Topology, pc: Device, args: string[]): string[] {
  let user = "";
  let host = "";
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "-l") user = args[++index] ?? "";
    else if (args[index].includes("@")) [user, host] = args[index].split("@");
    else if (!args[index].startsWith("-")) host = args[index];
  }
  if (!host) return ["usage: ssh [-l login_name] destination", "       ssh login_name@destination"];
  if (!user) user = pc.pc!.hostname.toLowerCase();

  const reached = connect(t, pc, host, 22);
  if (!reached.target) return reached.error!;
  const target = reached.target;
  const cfg = target.ios!.cfg;
  let attempts = 0;
  const ask = (): Pending => ({
    prompt: `${user}@${host}'s password: `,
    secret: true,
    handle: (password) => {
      const account = cfg.users.find((item) => item.name === user);
      const ok = cfg.vty.login === "local" && !!account && (account.secret ?? account.password) === password;
      if (ok) return open(pc, target, host, "ssh", user);
      attempts++;
      if (attempts >= 3) return [`${user}@${host}: Permission denied (password).`];
      pc.pending = ask();
      return ["Permission denied, please try again."];
    },
  });
  pc.pending = ask();
  return [];
}

/** telnet host */
export function pcTelnet(t: Topology, pc: Device, args: string[]): string[] {
  const host = args.find((arg) => !arg.startsWith("-"));
  if (!host) return ["Usage: telnet [host [port]]"];
  const reached = connect(t, pc, host, 23);
  if (!reached.target) return reached.error!;
  const target = reached.target;
  const cfg = target.ios!.cfg;
  const head = [`Trying ${host} ...Open`, ""];

  if (cfg.vty.login === "none") return [...head, ...open(pc, target, host, "telnet")];
  if (cfg.vty.login === "password" && !cfg.vty.password) {
    return [...head, "", "Password required, but none set", "", `[Connection to ${host} closed by foreign host]`];
  }

  let attempts = 0;
  const fail = (): string[] => {
    attempts++;
    if (attempts >= 3) return ["% Bad passwords", "", `[Connection to ${host} closed by foreign host]`];
    pc.pending = cfg.vty.login === "local" ? askUser() : askPassword();
    return ["% Login invalid", ""];
  };
  const askPassword = (): Pending => ({
    prompt: "Password: ",
    secret: true,
    handle: (password) => (password === cfg.vty.password ? open(pc, target, host, "telnet") : fail()),
  });
  const askUser = (): Pending => ({
    prompt: "Username: ",
    handle: (name) => {
      pc.pending = {
        prompt: "Password: ",
        secret: true,
        handle: (password) => {
          const account = cfg.users.find((item) => item.name === name);
          return account && (account.secret ?? account.password) === password ? open(pc, target, host, "telnet", name) : fail();
        },
      };
      return [];
    },
  });
  pc.pending = cfg.vty.login === "local" ? askUser() : askPassword();
  return head.concat(["", "User Access Verification", ""]);
}

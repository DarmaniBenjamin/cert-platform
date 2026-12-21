import type { Device, IosSession, Pending, Topology } from "./types";
import { iosComplete, iosHelp, iosPrompt, iosSubmit } from "./ios/engine";
import { connect as tcpConnect } from "./net";
import { isIp, noteProof } from "./util";
import { lookupName, resolve } from "./dns";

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

/** Open a TCP session to address (through ACLs, NAT and access-class), or explain why it fails. */
function connect(t: Topology, pc: Device, name: string, port: number) {
  const found = resolve(t, pc, name);
  if (!found.ok) return { error: port === 22 ? [`ssh: Could not resolve hostname ${name}: No such host is known.`] : [`Connecting To ${name}...Could not open connection to the host, on port ${port}: Connect failed`] };
  const address = found.ip;
  const failed = port === 22 ? `ssh: connect to host ${address} port 22: ` : `Connecting To ${address}...Could not open connection to the host, on port ${port}: Connect failed`;
  const result = tcpConnect(t, pc, address, "tcp", port);
  if (result.ok) noteProof(pc, `tcp:${address}:${port}`);
  if (!result.ok || !result.target?.dev.ios) {
    if (result.reason === "refused") return { error: [port === 22 ? `${failed}Connection refused` : failed] };
    return { error: [port === 22 ? `${failed}Connection timed out` : failed] };
  }
  return { target: result.target.dev };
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
  const [host, portArg] = args.filter((arg) => !arg.startsWith("-"));
  if (!host) return ["Usage: telnet [host [port]]"];
  // telnet host port: the classic way to test whether a TCP port is reachable.
  if (portArg !== undefined && portArg !== "23") {
    const port = Number(portArg);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return [`Connecting To ${host}...Could not open connection to the host, on port ${portArg}: Connect failed`];
    const found = resolve(t, pc, host);
    if (!found.ok) return [`Connecting To ${host}...Could not open connection to the host, on port ${port}: Connect failed`];
    const result = tcpConnect(t, pc, found.ip, "tcp", port);
    if (result.ok) noteProof(pc, `tcp:${found.ip}:${port}`);
    if (!result.ok) return [`Connecting To ${host}...Could not open connection to the host, on port ${port}: Connect failed`];
    return [`Connecting To ${host}...`, `Connected to ${host} on port ${port}. (Press Enter to close the connection.)`, ""];
  }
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

/** curl http(s)://host[:port]/ : fetch a web page (TCP 80 or 443). */
export function pcCurl(t: Topology, pc: Device, args: string[]): string[] {
  const url = args.find((arg) => !arg.startsWith("-"));
  if (!url) return ["curl: try 'curl --help' for more information"];
  const match = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/i.exec(url);
  if (!match) return [`curl: (3) URL rejected: Malformed input to a URL function`];
  const scheme = (match[1] ?? "http").toLowerCase();
  const host = match[2];
  const port = match[3] ? Number(match[3]) : scheme === "https" ? 443 : 80;
  const found = resolve(t, pc, host);
  if (!found.ok) return [`curl: (6) Could not resolve host: ${host}`];
  const result = tcpConnect(t, pc, found.ip, "tcp", port);
  if (result.ok) {
    noteProof(pc, `tcp:${found.ip}:${port}`);
    const name = result.target?.dev.label ?? host;
    return [`<html><head><title>${name}</title></head><body><h1>It works!</h1><p>${name} answered on ${scheme.toUpperCase()} port ${port}.</p></body></html>`];
  }
  if (result.reason === "refused") return [`curl: (7) Failed to connect to ${host} port ${port} after 2 ms: Connection refused`];
  return [`curl: (28) Failed to connect to ${host} port ${port} after 21036 ms: Timed out`];
}

/** nslookup name [server] : a DNS query (UDP 53) to the given server, or the PC's own DNS server. */
export function pcNslookup(t: Topology, pc: Device, args: string[]): string[] {
  const [name, server = pc.pc!.dns] = args;
  if (!name) return ["Usage: nslookup name [server]"];
  if (!server || !isIp(server)) return ["*** Default servers are not available", `*** Can't find ${name}: No response from server`];
  const result = tcpConnect(t, pc, server, "udp", 53);
  if (!result.ok || !result.target) return ["DNS request timed out.", "    timeout was 2 seconds.", `Server:  UnKnown`, `Address:  ${server}`, "", `*** Request to UnKnown timed-out`];
  noteProof(pc, `udp:${server}:53`);
  const target = result.target.dev;
  // A router answers from its ip host table; a DNS server PC knows the internet's names.
  const ip = lookupName(target, name) ?? (target.pc ? "93.184.216.34" : undefined);
  const head = [`Server:  ${target.label.toLowerCase()}`, `Address:  ${server}`, ""];
  if (!ip) return [...head, `*** ${target.label.toLowerCase()} can't find ${name}: Non-existent domain`];
  if (!isIp(name)) noteProof(pc, `dns:${name.toLowerCase()}`);
  return [...head, ...(target.pc ? ["Non-authoritative answer:"] : []), `Name:    ${name}`, `Address:  ${ip}`];
}

/** ftp host : log in and list the files in passive mode (control on TCP 21, data on a high port the server picks). */
export function pcFtp(t: Topology, pc: Device, args: string[]): string[] {
  const host = args.find((arg) => !arg.startsWith("-"));
  if (!host) return ["Usage: ftp host (logs in anonymously and lists the files in passive mode)"];
  const found = resolve(t, pc, host);
  if (!found.ok) return [`Unknown host ${host}.`];
  const control = tcpConnect(t, pc, found.ip, "tcp", 21);
  if (!control.ok) return [control.reason === "refused" ? "> ftp: connect :Connection refused" : "> ftp: connect :Connection timed out"];
  const out = [`Connected to ${host}.`, "220 FTP server ready.", `User (${host}:(none)): anonymous`, "331 Please specify the password.", "Password:", "230 Login successful.", "ftp> quote PASV", "227 Entering Passive Mode (data port 50001)."];
  const data = tcpConnect(t, pc, found.ip, "tcp", 50001);
  if (!data.ok) return [...out, "ftp> ls", "425 Can't open data connection.", "ftp> bye", "221 Goodbye."];
  noteProof(pc, `ftp:${found.ip}`);
  return [...out, "ftp> ls", "150 Here comes the directory listing.", "drawings", "price-list.pdf", "readme.txt", "226 Directory send OK.", "ftp> bye", "221 Goodbye."];
}

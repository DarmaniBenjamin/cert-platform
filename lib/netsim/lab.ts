import type { Device, IosConfig, Link, ModelId, PcConfig, Topology } from "./types";
import { MODELS } from "./catalog";
import { iosBoot, iosComplete, iosCtrlZ, iosHelp, iosPrompt, iosSubmit } from "./ios/engine";
import { LABS, type LabSpec } from "./labs";
import { proofDone, proofsOf, sandbox } from "./checks";
import { ownerOf, shortName } from "./net";
import { dnsRecords } from "./dns";
import { converge } from "./converge";
import { PC_PROMPT, applyIpSettings, pcSubmit, type IpSettings } from "./pc";
import { apPrompt } from "./ap";
import { remoteComplete, remoteHelp, remoteOf, remotePrompt, remoteSecret } from "./remote";
import { clone } from "./util";
import { collectPings, expandPath, ownerName } from "./trace";

/** One ping echo on the live topology, in performance.now() time: sent at start, answered (or timed out) at end. */
export type Echo = { start: number; end: number; ok: boolean };

const SERIALS: Record<ModelId, string> = {
  "2911": "FTX1524",
  "4331": "FLM2141",
  "2960": "FOC1033",
  "3560": "FDO1129",
  "3650": "FDO2031",
  "9800": "FCL2436",
};

function iosDevice(id: string, label: string, model: ModelId, seed: number, now: number): Device {
  const info = MODELS[model];
  const cfg = info.config(seed);
  return {
    id,
    label,
    kind: info.kind,
    ios: {
      kind: info.kind,
      family: info.family,
      modelId: model,
      model: info.pid,
      serial: `${SERIALS[model]}${String(seed).padStart(2, "0")}KS`,
      cfg,
      factory: clone(cfg),
      startup: null,
      session: { mode: "user", ifSel: [], lineSel: "con", vlanSel: 1, ospfSel: 1, history: [] },
    },
    arp: {},
    macTable: [],
    screen: [],
    pending: null,
    bootedAt: now,
  };
}

function pcDevice(id: string, hostname: string, ip: string, mask: string, gateway: string, seed: number, now: number, dhcp = false): Device {
  const mac = `0060.2f${(0x80 + seed).toString(16)}.4a${(0xb0 + seed).toString(16)}`;
  return {
    id,
    label: hostname,
    kind: "pc",
    pc: { hostname, ip, mask, gateway, dns: "", mac, ifaceName: "FastEthernet0", dhcp },
    arp: {},
    macTable: [],
    screen: ["Microsoft Windows [Version 10.0.19045.4529]", "(c) Microsoft Corporation. All rights reserved.", ""],
    pending: null,
    bootedAt: now,
  };
}

export type LabSnapshot = Record<string, { cfg?: IosConfig; startup?: IosConfig | null; pc?: PcConfig; dhcpBindings?: undefined; ran?: string[]; proved?: string[] }>;

export class Lab implements Topology {
  spec: LabSpec;
  devices: Record<string, Device>;
  links: Link[];
  order: string[];

  constructor(spec: LabSpec = LABS[0], now = typeof performance === "undefined" ? 0 : performance.now()) {
    this.spec = spec;
    const devices = spec.devices.map((item, index) => {
      if (item.model === "pc") {
        const dev = pcDevice(item.id, item.label, item.ip, item.mask, item.gateway, index + 1, now, item.dhcp);
        if (item.services?.length) dev.pc!.services = [...item.services];
        if (item.dns) dev.pc!.dns = item.dns;
        return dev;
      }
      if (item.model === "ap") {
        const ap = pcDevice(item.id, item.label, "", "", "", index + 1, now, true);
        Object.assign(ap.pc!, { role: "ap", ifaceName: "GigabitEthernet0" });
        ap.screen = [];
        return ap;
      }
      if (item.model === "laptop" || item.model === "phone") {
        const client = pcDevice(item.id, item.label, "", "", "", index + 1, now, true);
        Object.assign(client.pc!, { role: "wifi", ifaceName: "Wireless0", near: item.near, wifi: { ...item.wifi } });
        return client;
      }
      return iosDevice(item.id, item.label, item.model, index + 1, now);
    });
    this.devices = Object.fromEntries(devices.map((dev) => [dev.id, dev]));
    this.order = devices.map((dev) => dev.id);
    this.links = spec.links.map(([deviceA, ifaceA, deviceB, ifaceB]) => ({
      a: { device: deviceA, iface: ifaceA },
      b: { device: deviceB, iface: ifaceB },
    }));

    converge(this, false);
    for (const dev of devices) if (dev.ios) iosBoot(this, dev, now);

    // Devices the student does not configure (an ISP, a server) start preconfigured and saved.
    for (const item of spec.devices) {
      if (!("preset" in item) || !item.preset?.length) continue;
      for (const line of ["no", "", "enable", "configure terminal", ...item.preset, "end"]) this.submit(item.id, line);
      const dev = this.devices[item.id];
      dev.ios!.startup = clone(dev.ios!.cfg);
      dev.ios!.session.history = [];
      dev.ran = [];
      dev.screen = ["", `${dev.ios!.cfg.hostname} has been preconfigured for this lab.`, ""];
    }
    // PCs that were already running when the lab "starts" have asked for an address.
    if (spec.bootDhcp) {
      for (const dev of devices) {
        if (!dev.pc?.dhcp) continue;
        const screen = [...dev.screen];
        pcSubmit(this, dev, "ipconfig /renew", now);
        dev.screen = screen;
        dev.ran = [];
      }
    }
        // CDP repeats a native VLAN mismatch every minute on a real switch (and OSPF and BGP keep
    // logging area and AS mismatches): forget the ones found while presetting so they are
    // logged again once the student starts working.
    for (const dev of devices) {
      for (const key of Object.keys(dev.proto ?? {})) if (/^(native|ospfmm|ospf6mm|bgpwrong):/.test(key)) delete dev.proto![key];
    }
  }

  get startDevice() {
    return this.spec.start && this.devices[this.spec.start] ? this.spec.start : this.order[0];
  }

  device(id: string) {
    return this.devices[id];
  }

  prompt(id: string) {
    const dev = this.devices[id];
    if (dev.kind !== "pc") return iosPrompt(dev);
    if (dev.pending) return dev.pending.prompt;
    if (dev.pc?.role === "ap") return apPrompt(dev);
    return remoteOf(dev) ? remotePrompt(this, dev) : PC_PROMPT;
  }

  isSecret(id: string) {
    const dev = this.devices[id];
    return !!dev.pending?.secret || (dev.kind === "pc" && remoteSecret(this, dev));
  }

  /** The last ping a student ran, for the live diagram: the devices it crossed and how it ended. */
  lastPing: { path: string[]; ok: boolean; seq: number; echoes?: Echo[]; stoppedAt?: number } | null = null;
  /**
   * When set (the NOC shift), whether the management workstation can reach a device right now.
   * Python's ConnectHandler checks it, so a script can't log into a router that's cut off.
   */
  managementReach?: (deviceId: string, host: string) => boolean;
  /** Goes up after every command, so the diagram knows to redraw. */
  version = 0;
  private listeners = new Set<() => void>();

  /** For the diagram: called after every command. Returns the function that stops listening. */
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  submit(id: string, line: string) {
    const dev = this.devices[id];
    const pings = collectPings(() => {
      if (dev.kind === "pc") pcSubmit(this, dev, line, performance.now());
      else iosSubmit(this, dev, line, performance.now());
    });
    converge(this);
    const first = pings[0];
    if (first) {
      const hops = [...first.hops];
      // A packet stopped by an access list ends at the router that filtered it.
      const filter = !first.ok && first.blockedBy ? ownerName(this, first.blockedBy) : null;
      if (filter && hops[hops.length - 1] !== filter) hops.push(filter);
      this.lastPing = { path: expandPath(this, hops), ok: first.ok, seq: (this.lastPing?.seq ?? 0) + 1 };
    }
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /**
   * From the console (times in ms from now): when each echo of the last ping is printed, so the diagram moves its
   * packet in step with the terminal instead of on its own clock.
   */
  timePing(echoes: Echo[]) {
    if (!this.lastPing || !echoes.length) return;
    // The console gives times from now; keep them as clock times.
    const now = performance.now();
    this.lastPing = { ...this.lastPing, echoes: echoes.map((echo) => ({ ...echo, start: now + echo.start, end: now + echo.end })) };
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /** From the console: the output was cut short (Ctrl+C, or switching device), so stop the packet too. */
  stopPing() {
    const ping = this.lastPing;
    if (!ping?.echoes || ping.stoppedAt) return;
    const now = performance.now();
    if (ping.echoes[ping.echoes.length - 1].end <= now) return;
    this.lastPing = { ...ping, stoppedAt: now };
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /**
   * The WLC web GUI: runs configuration commands on a device behind the scenes, as the real
   * GUI does, without touching its console (screen, mode and history stay as they were).
   * Returns the error lines IOS printed, if any.
   */
  applyConfig(id: string, lines: string[]): string[] {
    const dev = this.devices[id];
    const ios = dev.ios;
    if (!ios) return ["Not a configurable device"];
    const screen = dev.screen;
    const session = clone(ios.session);
    const pending = dev.pending;
    const ran = dev.ran;
    dev.screen = [];
    dev.pending = null;
    ios.session.mode = "config";
    ios.session.ifSel = [];
    const errors: string[] = [];
    for (const line of lines) {
      const start = dev.screen.length;
      iosSubmit(this, dev, line, typeof performance === "undefined" ? 0 : performance.now());
      for (const row of dev.screen.slice(start)) if (/^%(?!\w+-\d-)/.test(row)) errors.push(row);
    }
    dev.screen = screen;
    dev.pending = pending;
    ios.session = session;
    dev.ran = ran;
    converge(this);
    this.version++;
    for (const listener of this.listeners) listener();
    return errors;
  }

  /** A cable or circuit fails (down) or comes back, as if it were cut or repaired. */
  /** The web GUI's "Save configuration": the same as copy running-config startup-config. */
  saveConfig(id: string) {
    const ios = this.devices[id]?.ios;
    if (!ios) return;
    ios.startup = clone(ios.cfg);
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /** A web GUI page was opened: recorded like a show command, so "look first" tasks count it. */
  noteGuiPage(id: string, page: string) {
    const dev = this.devices[id];
    if (!dev) return;
    dev.ran ??= [];
    if (dev.ran[dev.ran.length - 1] === `gui:${page}`) return;
    dev.ran.push(`gui:${page}`);
    this.version++;
    for (const listener of this.listeners) listener();
  }

  setLinkDown(device: string, iface: string, down: boolean) {
    const link = this.links.find((item) => (item.a.device === device && item.a.iface === iface) || (item.b.device === device && item.b.iface === iface));
    if (!link || !!link.down === down) return;
    link.down = down;
    converge(this);
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /** The PC's IP settings window. Returns an error to show, or null when saved. */
  setIpSettings(id: string, settings: IpSettings): string | null {
    const dev = this.devices[id];
    if (!dev?.pc) return "Not a PC";
    const error = applyIpSettings(this, dev, settings);
    if (error) return error;
    converge(this);
    this.version++;
    for (const listener of this.listeners) listener();
    return null;
  }

  /** IOS "?" help. Returns false for devices without context help. */
  help(id: string, input: string) {
    const dev = this.devices[id];
    if (dev.pending) return false;
    if (dev.kind === "pc") return !!remoteOf(dev) && remoteHelp(this, dev, input);
    iosHelp(this, dev, input);
    return true;
  }

  complete(id: string, input: string) {
    const dev = this.devices[id];
    if (dev.kind === "pc") return remoteOf(dev) ? remoteComplete(this, dev, input) : input;
    return iosComplete(dev, input);
  }

  ctrlZ(id: string) {
    const dev = this.devices[id];
    if (dev.ios) iosCtrlZ(dev);
    converge(this);
  }

  /**
   * Prints lines on a device's screen that come from the lesson rather than the device (the
   * "finish lab" command). With a command, it's echoed after the prompt first, as if typed.
   */
  print(id: string, lines: string[], command?: string) {
    const screen = this.devices[id].screen;
    if (command !== undefined) screen.push(`${this.prompt(id)}${command}`);
    screen.push(...lines);
    this.version++;
    for (const listener of this.listeners) listener();
  }

  clearScreen(id: string) {
    this.devices[id].screen.length = 0;
  }

  hostname(id: string) {
    const dev = this.devices[id];
    return dev.ios?.cfg.hostname ?? dev.pc!.hostname;
  }

  /**
   * The last task of a practice lab is the student's own verification: its pings only
   * count once the student has run them successfully. Exam labs are marked on the
   * configuration alone, as before.
   */
  private get lastNeedsProof() {
    return !("domain" in this.spec);
  }

  /** Which tasks are currently complete (graded on a private copy of the lab). */
  progress(): boolean[] {
    const last = this.spec.tasks.length - 1;
    return this.spec.tasks.map((task, index) => {
      try {
        // A fresh copy per task, so one task's test traffic can't satisfy another.
        if (!task.check(sandbox(this))) return false;
        return index !== last || !this.lastNeedsProof || proofsOf(task.check).every((proof) => proofDone(this, proof));
      } catch {
        return false;
      }
    });
  }

  /**
   * The tests still to run when the last task's network is ready but the student hasn't
   * run them yet, e.g. [{ from: "PC1", command: "ping 192.168.1.11" }]. Empty otherwise.
   */
  proofsToRun(): { from: string; command: string }[] {
    const task = this.spec.tasks[this.spec.tasks.length - 1];
    if (!task || !this.lastNeedsProof) return [];
    try {
      if (!task.check(sandbox(this))) return [];
      const seen = new Set<string>();
      return proofsOf(task.check)
        .filter((proof) => !proofDone(this, proof))
        .map((proof) => ({ from: this.displayName(proof.device), command: this.proofCommand(proof.target(this) ?? "") }))
        .filter((item) => !seen.has(item.from + item.command) && !!seen.add(item.from + item.command));
    } catch {
      return [];
    }
  }

  /**
   * The real command that proves a target, as a student would type it: proofs are stored as
   * "tcp:10.1.1.1:443" or "dns:www.lab.local", which no device understands.
   */
  private proofCommand(target: string): string {
    const tcp = target.match(/^tcp:([\d.]+):(\d+)$/);
    if (tcp) {
      const [, ip, port] = tcp;
      if (port === "80") return `curl http://${ip}`;
      if (port === "443") return `curl https://${ip}`;
      // SSH and Telnet need a login: use the lab's own command (with its username) when it has one.
      const own = this.hintCommand(new RegExp(`^(ssh|telnet)\\s.*\\b${ip.replace(/\./g, "\\.")}(\\s+${port})?$`, "i"));
      if ((port === "22" || port === "23") && own) return own;
      if (port === "22") return `ssh -l admin ${ip}`;
      if (port === "23") return `telnet ${ip}`;
      return `telnet ${ip} ${port}`;
    }
    const udp = target.match(/^udp:([\d.]+):53$/);
    if (udp) {
      // A name this lab's DNS server answers for: from the lab's own steps, else one it holds.
      const server = udp[1];
      const fromHint = this.hintCommand(new RegExp(`^nslookup\\s+\\S+\\s+${server.replace(/\./g, "\\.")}$`, "i"))?.split(/\s+/)[1];
      const owner = ownerOf(this, server)?.dev;
      const known = owner ? Object.keys(dnsRecords(owner))[0] : undefined;
      return `nslookup ${fromHint ?? known ?? "www.example.com"} ${server}`;
    }
    const dns = target.match(/^dns:(.+)$/);
    if (dns) return `nslookup ${dns[1]}`;
    const ftp = target.match(/^ftp:(.+)$/);
    if (ftp) return `ftp ${ftp[1]}`;
    return `ping ${target}`;
  }

  /** The first command in this lab's own steps that matches (to reuse its names and logins). */
  private hintCommand(pattern: RegExp) {
    return this.spec.tasks.flatMap((task) => task.hint ?? []).map(([, command]) => command).find((command) => pattern.test(command));
  }

  /** Device state the server needs to re-grade the lab. */
  snapshot(): LabSnapshot {
    return Object.fromEntries(
      this.order.map((id) => {
        const dev = this.devices[id];
        const ran = {
          ...(dev.ran?.length ? { ran: dev.ran } : {}),
          ...(dev.proved?.length ? { proved: dev.proved } : {}),
        };
        return [id, dev.ios ? { cfg: dev.ios.cfg, startup: dev.ios.startup, ...ran } : { pc: dev.pc, dhcpBindings: undefined, ...ran }];
      })
    );
  }

  /** Rebuild a lab from a submitted snapshot (used by the server to verify completion). */
  static fromSnapshot(spec: LabSpec, snapshot: LabSnapshot) {
    const lab = new Lab(spec, 0);
    for (const id of lab.order) {
      const dev = lab.devices[id];
      const item = snapshot[id];
      if (!item) continue;
      if (dev.ios && item.cfg && Array.isArray(item.cfg.ifaces)) {
        dev.ios.cfg = item.cfg;
        dev.ios.startup = item.startup ?? null;
      } else if (dev.pc && item.pc) {
        dev.pc = {
          ...dev.pc,
          ip: String(item.pc.ip ?? ""),
          mask: String(item.pc.mask ?? ""),
          gateway: String(item.pc.gateway ?? ""),
          dhcp: !!item.pc.dhcp,
          ...(typeof item.pc.dns === "string" ? { dns: item.pc.dns } : {}),
        };
      }
      if (Array.isArray(item.ran)) dev.ran = item.ran.filter((cmd): cmd is string => typeof cmd === "string").slice(-300).map((cmd) => cmd.slice(0, 200));
      if (Array.isArray(item.proved)) dev.proved = item.proved.filter((ip): ip is string => typeof ip === "string").slice(-100).map((ip) => ip.slice(0, 60).toLowerCase());
    }
    converge(lab, false);
    return lab;
  }

  /** Configured hostname, or the lab's name for the device while it still has the factory name. */
  displayName(id: string) {
    const dev = this.devices[id];
    const host = this.hostname(id);
    return dev.ios && (host === "Router" || host === "Switch") ? dev.label : host;
  }

  /** Cabling as readable parts, e.g. R1 Gi0/1 ── Gi0/0/1 R2. */
  cabling() {
    return this.links.map((link) => ({
      a: this.displayName(link.a.device),
      aIf: link.a.iface === "FastEthernet0" ? "Fa0" : shortName(link.a.iface),
      b: this.displayName(link.b.device),
      bIf: link.b.iface === "FastEthernet0" ? "Fa0" : shortName(link.b.iface),
    }));
  }
}

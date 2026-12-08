import type { Device, IosConfig, Link, ModelId, PcConfig, Topology } from "./types";
import { MODELS } from "./catalog";
import { iosBoot, iosComplete, iosCtrlZ, iosHelp, iosPrompt, iosSubmit } from "./ios/engine";
import { LABS, type LabSpec } from "./labs";
import { sandbox } from "./checks";
import { shortName } from "./net";
import { converge } from "./converge";
import { PC_PROMPT, pcSubmit } from "./pc";
import { remoteComplete, remoteHelp, remoteOf, remotePrompt, remoteSecret } from "./remote";
import { clone } from "./util";

const SERIALS: Record<ModelId, string> = {
  "2911": "FTX1524",
  "4331": "FLM2141",
  "2960": "FOC1033",
  "3650": "FDO2031",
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

export type LabSnapshot = Record<string, { cfg?: IosConfig; startup?: IosConfig | null; pc?: PcConfig; dhcpBindings?: undefined; ran?: string[] }>;

export class Lab implements Topology {
  spec: LabSpec;
  devices: Record<string, Device>;
  links: Link[];
  order: string[];

  constructor(spec: LabSpec = LABS[0], now = typeof performance === "undefined" ? 0 : performance.now()) {
    this.spec = spec;
    const devices = spec.devices.map((item, index) =>
      item.model === "pc"
        ? pcDevice(item.id, item.label, item.ip, item.mask, item.gateway, index + 1, now, item.dhcp)
        : iosDevice(item.id, item.label, item.model, index + 1, now)
    );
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
      if (item.model === "pc" || !item.preset?.length) continue;
      for (const line of ["no", "", "enable", "configure terminal", ...item.preset, "end"]) this.submit(item.id, line);
      const dev = this.devices[item.id];
      dev.ios!.startup = clone(dev.ios!.cfg);
      dev.ios!.session.history = [];
      dev.ran = [];
      dev.screen = ["", `${dev.ios!.cfg.hostname} has been preconfigured for this lab.`, ""];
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
    return remoteOf(dev) ? remotePrompt(this, dev) : PC_PROMPT;
  }

  isSecret(id: string) {
    const dev = this.devices[id];
    return !!dev.pending?.secret || (dev.kind === "pc" && remoteSecret(this, dev));
  }

  submit(id: string, line: string) {
    const dev = this.devices[id];
    if (dev.kind === "pc") pcSubmit(this, dev, line, performance.now());
    else iosSubmit(this, dev, line, performance.now());
    converge(this);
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

  clearScreen(id: string) {
    this.devices[id].screen.length = 0;
  }

  hostname(id: string) {
    const dev = this.devices[id];
    return dev.ios?.cfg.hostname ?? dev.pc!.hostname;
  }

  /** Which tasks are currently complete (graded on a private copy of the lab). */
  progress(): boolean[] {
    return this.spec.tasks.map((task) => {
      try {
        // A fresh copy per task, so one task's test traffic can't satisfy another.
        return task.check(sandbox(this));
      } catch {
        return false;
      }
    });
  }

  /** Device state the server needs to re-grade the lab. */
  snapshot(): LabSnapshot {
    return Object.fromEntries(
      this.order.map((id) => {
        const dev = this.devices[id];
        const ran = dev.ran?.length ? { ran: dev.ran } : {};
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
        dev.pc = { ...dev.pc, ip: String(item.pc.ip ?? ""), mask: String(item.pc.mask ?? ""), gateway: String(item.pc.gateway ?? ""), dhcp: !!item.pc.dhcp };
      }
      if (Array.isArray(item.ran)) dev.ran = item.ran.filter((cmd): cmd is string => typeof cmd === "string").slice(-300).map((cmd) => cmd.slice(0, 200));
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

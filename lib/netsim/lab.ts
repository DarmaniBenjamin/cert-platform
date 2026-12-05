import type { Device, Iface, IosConfig, LineConfig, Link, Topology } from "./types";
import { iosBoot, iosComplete, iosCtrlZ, iosHelp, iosPrompt, iosSubmit } from "./ios/engine";
import { PC_PROMPT, pcSubmit } from "./pc";
import { clone } from "./util";

const defaultLine = (login: LineConfig["login"]): LineConfig => ({ login, loggingSync: false });

function baseConfig(hostname: string, ifaces: Iface[], vlans: IosConfig["vlans"]): IosConfig {
  return {
    hostname,
    servicePasswordEncryption: false,
    domainLookup: true,
    users: [],
    ifaces,
    con: defaultLine("none"),
    vty: defaultLine("password"),
    vtyLast: 4,
    routes: [],
    vlans,
    ospf: [],
  };
}

function routerConfig(): IosConfig {
  const ifaces: Iface[] = [0, 1, 2].map((index) => ({
    name: `GigabitEthernet0/${index}`,
    kind: "ethernet",
    mac: `0001.6400.1a0${index + 1}`,
    hardware: "CN Gigabit Ethernet",
    bandwidth: 1000000,
    shutdown: true,
    method: "unset",
    duplex: "auto",
    speed: "auto",
  }));
  return baseConfig("Router", ifaces, []);
}

function switchConfig(): IosConfig {
  const ports: Iface[] = [];
  const port = (name: string, index: number, gig: boolean): Iface => ({
    name,
    kind: "ethernet",
    mac: `000a.415b.7c${(index + 2).toString(16).padStart(2, "0")}`,
    hardware: gig ? "Gigabit Ethernet" : "Fast Ethernet",
    bandwidth: gig ? 1000000 : 100000,
    shutdown: false,
    method: "unset",
    duplex: "auto",
    speed: "auto",
    switchport: { mode: "dynamic auto", accessVlan: 1, nativeVlan: 1, allowed: "all", nonegotiate: false, portfast: false },
  });

  for (let index = 1; index <= 24; index++) ports.push(port(`FastEthernet0/${index}`, index - 1, false));
  for (let index = 1; index <= 2; index++) ports.push(port(`GigabitEthernet0/${index}`, 23 + index, true));
  ports.push({
    name: "Vlan1",
    kind: "svi",
    mac: "000a.415b.7c01",
    hardware: "CPU Interface",
    bandwidth: 100000,
    shutdown: true,
    method: "unset",
    duplex: "auto",
    speed: "auto",
  });

  return baseConfig("Switch", ports, [
    { id: 1, name: "default" },
    { id: 1002, name: "fddi-default" },
    { id: 1003, name: "token-ring-default" },
    { id: 1004, name: "fddinet-default" },
    { id: 1005, name: "trnet-default" },
  ]);
}

function iosDevice(id: string, label: string, kind: "router" | "switch", now: number): Device {
  const cfg = kind === "router" ? routerConfig() : switchConfig();
  return {
    id,
    label,
    kind,
    ios: {
      kind,
      model: kind === "router" ? "CISCO2911/K9" : "WS-C2960-24TT-L",
      serial: kind === "router" ? "FTX152400KS" : "FOC1033Z1EY",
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

function pcDevice(id: string, hostname: string, ip: string, mac: string, now: number): Device {
  return {
    id,
    label: hostname,
    kind: "pc",
    pc: { hostname, ip, mask: "255.255.255.0", gateway: "192.168.1.1", dns: "", mac, ifaceName: "FastEthernet0" },
    arp: {},
    macTable: [],
    screen: ["Microsoft Windows [Version 10.0.19045.4529]", "(c) Microsoft Corporation. All rights reserved.", ""],
    pending: null,
    bootedAt: now,
  };
}

export class Lab implements Topology {
  devices: Record<string, Device>;
  links: Link[];
  order: string[];

  constructor(now = performance.now()) {
    const devices = [
      pcDevice("pc1", "PC1", "192.168.1.10", "0060.2f84.4ab6", now),
      pcDevice("pc2", "PC2", "192.168.1.11", "00d0.ba21.3c07", now),
      iosDevice("router", "Router", "router", now),
      iosDevice("switch", "Switch", "switch", now),
    ];
    this.devices = Object.fromEntries(devices.map((dev) => [dev.id, dev]));
    this.order = devices.map((dev) => dev.id);
    this.links = [
      { a: { device: "router", iface: "GigabitEthernet0/0" }, b: { device: "switch", iface: "GigabitEthernet0/1" } },
      { a: { device: "pc1", iface: "FastEthernet0" }, b: { device: "switch", iface: "FastEthernet0/1" } },
      { a: { device: "pc2", iface: "FastEthernet0" }, b: { device: "switch", iface: "FastEthernet0/2" } },
    ];

    for (const dev of devices) if (dev.ios) iosBoot(this, dev, now);
  }

  device(id: string) {
    return this.devices[id];
  }

  prompt(id: string) {
    const dev = this.devices[id];
    return dev.kind === "pc" ? PC_PROMPT : iosPrompt(dev);
  }

  isSecret(id: string) {
    return !!this.devices[id].pending?.secret;
  }

  submit(id: string, line: string) {
    const dev = this.devices[id];
    if (dev.kind === "pc") pcSubmit(this, dev, line);
    else iosSubmit(this, dev, line, performance.now());
  }

  /** IOS "?" help. Returns false for devices without context help. */
  help(id: string, input: string) {
    const dev = this.devices[id];
    if (dev.kind === "pc" || dev.pending) return false;
    iosHelp(this, dev, input);
    return true;
  }

  complete(id: string, input: string) {
    const dev = this.devices[id];
    if (dev.kind === "pc") return input;
    return iosComplete(dev, input);
  }

  ctrlZ(id: string) {
    const dev = this.devices[id];
    if (dev.ios) iosCtrlZ(dev);
  }

  clearScreen(id: string) {
    this.devices[id].screen.length = 0;
  }

  hostname(id: string) {
    const dev = this.devices[id];
    return dev.ios?.cfg.hostname ?? dev.pc!.hostname;
  }
}

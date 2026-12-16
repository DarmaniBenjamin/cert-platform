import type { Device, DeviceFamily, Iface, IosConfig, LineConfig, ModelId, Switchport } from "./types";
import { defaultWireless } from "./wireless";

/* ---------- interface builders ---------- */

export function defaultSwitchport(): Switchport {
  return { mode: "dynamic auto", accessVlan: 1, nativeVlan: 1, allowed: "all", nonegotiate: false, portfast: false };
}

function ethernet(name: string, mac: string, hardware: string, bandwidth: number, switchport: boolean): Iface {
  return {
    name,
    kind: "ethernet",
    mac,
    hardware,
    bandwidth,
    shutdown: !switchport,
    method: "unset",
    duplex: "auto",
    speed: "auto",
    ...(switchport ? { switchport: defaultSwitchport() } : {}),
  };
}

function svi(mac: string): Iface {
  return {
    name: "Vlan1",
    kind: "svi",
    mac,
    hardware: "CPU Interface",
    bandwidth: 100000,
    shutdown: true,
    method: "unset",
    duplex: "auto",
    speed: "auto",
  };
}

const hex = (value: number) => value.toString(16).padStart(2, "0");

const DEFAULT_VLANS = [
  { id: 1, name: "default" },
  { id: 1002, name: "fddi-default" },
  { id: 1003, name: "token-ring-default" },
  { id: 1004, name: "fddinet-default" },
  { id: 1005, name: "trnet-default" },
];

const line = (login: LineConfig["login"]): LineConfig => ({ login, loggingSync: false });

function baseConfig(hostname: string, ifaces: Iface[], vlans: IosConfig["vlans"], ipRouting: boolean): IosConfig {
  return {
    hostname,
    servicePasswordEncryption: false,
    domainLookup: true,
    users: [],
    ifaces,
    con: line("none"),
    vty: line("password"),
    vtyLast: 4,
    routes: [],
    vlans: vlans.map((vlan) => ({ ...vlan })),
    ospf: [],
    dhcpPools: [],
    acls: [],
    dhcpExcluded: [],
    ipRouting,
  };
}

/* ---------- model definitions ---------- */

export interface ModelInfo {
  id: ModelId;
  kind: "router" | "switch";
  family: DeviceFamily;
  pid: string;
  label: string;
  platform: string;
  iosVersion: string;
  ifaceTypes: { name: string; help: string }[];
  config: (macSeed: number) => IosConfig;
  version: (dev: Device, uptime: string) => string[];
  boot: (dev: Device) => string[];
}

const GIG = { name: "GigabitEthernet", help: "GigabitEthernet IEEE 802.3z" };
const FAST = { name: "FastEthernet", help: "FastEthernet IEEE 802.3" };
const LOOP = { name: "Loopback", help: "Loopback interface" };
const VLAN = { name: "Vlan", help: "Catalyst Vlans" };
const PO = { name: "Port-channel", help: "Ethernet Channel of interfaces" };
const TWOGIG = { name: "TwoGigabitEthernet", help: "Two GigabitEthernet " };

const XE_BOOT = (image: string) => [
  "Initializing Hardware ...",
  "",
  "System integrity status: 0x610",
  "Rom image verified correctly",
  "",
  `boot: attempting to boot from [${image}]`,
  `boot: reading file ${image}`,
  "##################################################################################",
  "",
  "Both links down, not waiting for other switches",
  "",
];

export const MODELS: Record<ModelId, ModelInfo> = {
  "2911": {
    id: "2911",
    kind: "router",
    family: "router",
    pid: "CISCO2911/K9",
    label: "Cisco 2911 · IOS 15.1",
    platform: "C2900",
    iosVersion: "15.1",
    ifaceTypes: [GIG, LOOP],
    config: (seed) =>
      baseConfig(
        "Router",
        [0, 1, 2].map((index) => ethernet(`GigabitEthernet0/${index}`, `0001.64${hex(seed)}.1a${hex(index + 1)}`, "CN Gigabit Ethernet", 1000000, false)),
        [],
        true
      ),
    version: (dev, uptime) => [
      "Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.1(4)M4, RELEASE SOFTWARE (fc2)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 1986-2012 by Cisco Systems, Inc.",
      "Compiled Thurs 5-Jan-12 15:41 by pt_team",
      "",
      "ROM: System Bootstrap, Version 15.1(4)M4, RELEASE SOFTWARE (fc1)",
      `${dev.ios!.cfg.hostname} uptime is ${uptime}`,
      "System returned to ROM by power-on",
      'System image file is "flash0:c2900-universalk9-mz.SPA.151-1.M4.bin"',
      "Last reload type: Normal Reload",
      "",
      `Cisco ${dev.ios!.model} (revision 1.0) with 491520K/32768K bytes of memory.`,
      `Processor board ID ${dev.ios!.serial}`,
      "3 Gigabit Ethernet interfaces",
      "DRAM configuration is 64 bits wide with parity disabled.",
      "255K bytes of non-volatile configuration memory.",
      "249856K bytes of ATA System CompactFlash 0 (Read/Write)",
      "",
      "License Info:",
      "",
      "License UDI:",
      "",
      "-------------------------------------------------",
      "Device#   PID                   SN",
      "-------------------------------------------------",
      `*0        ${dev.ios!.model.padEnd(22)}${dev.ios!.serial}`,
      "",
      "Technology Package License Information for Module:'c2900'",
      "",
      "----------------------------------------------------------------",
      "Technology    Technology-package          Technology-package",
      "              Current       Type          Next reboot",
      "-----------------------------------------------------------------",
      "ipbase        ipbasek9      Permanent     ipbasek9",
      "security      None          None          None",
      "uc            None          None          None",
      "data          None          None          None",
      "",
      "Configuration register is 0x2102",
    ],
    boot: (dev) => [
      "System Bootstrap, Version 15.1(4)M4, RELEASE SOFTWARE (fc1)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 2010 by cisco Systems, Inc.",
      "Total memory size = 512 MB - On-board = 512 MB, DIMM0 = 0 MB",
      "CISCO2911/K9 platform with 524288 Kbytes of main memory",
      "Main memory is configured to 72/-1(On-board/DIMM0) bit mode with ECC disabled",
      "",
      "Readonly ROMMON initialized",
      "program load complete, entry point: 0x80803000, size: 0x1b340",
      "",
      "Self decompressing the image :",
      "########################################################################## [OK]",
      "",
      "Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.1(4)M4, RELEASE SOFTWARE (fc2)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 1986-2012 by Cisco Systems, Inc.",
      "Compiled Thurs 5-Jan-12 15:41 by pt_team",
      "",
      "Cisco CISCO2911/K9 (revision 1.0) with 491520K/32768K bytes of memory.",
      `Processor board ID ${dev.ios!.serial}`,
      "3 Gigabit Ethernet interfaces",
      "DRAM configuration is 64 bits wide with parity disabled.",
      "255K bytes of non-volatile configuration memory.",
      "249856K bytes of ATA System CompactFlash 0 (Read/Write)",
      "",
    ],
  },

  "4331": {
    id: "4331",
    kind: "router",
    family: "router",
    pid: "ISR4331/K9",
    label: "Cisco ISR 4331 · IOS XE 16.9",
    platform: "ISR4331",
    iosVersion: "16.9",
    ifaceTypes: [GIG, LOOP],
    config: (seed) =>
      baseConfig(
        "Router",
        [0, 1, 2].map((index) => ethernet(`GigabitEthernet0/0/${index}`, `00e0.f7${hex(seed)}.4b${hex(index + 1)}`, "ISR4331-3x1GE", 1000000, false)),
        [],
        true
      ),
    version: (dev, uptime) => [
      "Cisco IOS XE Software, Version 16.09.04",
      "Cisco IOS Software [Fuji], ISR Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 16.9.4, RELEASE SOFTWARE (fc2)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 1986-2019 by Cisco Systems, Inc.",
      "Compiled Thu 22-Aug-19 18:09 by mcpre",
      "",
      "ROM: IOS-XE ROMMON",
      `${dev.ios!.cfg.hostname} uptime is ${uptime}`,
      `Uptime for this control processor is ${uptime}`,
      "System returned to ROM by PowerOn",
      'System image file is "bootflash:isr4300-universalk9.16.09.04.SPA.bin"',
      "Last reload reason: PowerOn",
      "",
      `cisco ${dev.ios!.model} (1RU) processor with 1795979K/6147K bytes of memory.`,
      `Processor board ID ${dev.ios!.serial}`,
      "3 Gigabit Ethernet interfaces",
      "32768K bytes of non-volatile configuration memory.",
      "4194304K bytes of physical memory.",
      "3207167K bytes of flash memory at bootflash:.",
      "",
      "Configuration register is 0x2102",
    ],
    boot: () => [
      ...XE_BOOT("bootflash:isr4300-universalk9.16.09.04.SPA.bin"),
      "Cisco IOS XE Software, Version 16.09.04",
      "Cisco IOS Software [Fuji], ISR Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 16.9.4, RELEASE SOFTWARE (fc2)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 1986-2019 by Cisco Systems, Inc.",
      "Compiled Thu 22-Aug-19 18:09 by mcpre",
      "",
      "cisco ISR4331/K9 (1RU) processor with 1795979K/6147K bytes of memory.",
      "3 Gigabit Ethernet interfaces",
      "32768K bytes of non-volatile configuration memory.",
      "",
    ],
  },

  "2960": {
    id: "2960",
    kind: "switch",
    family: "l2switch",
    pid: "WS-C2960-24TT-L",
    label: "Catalyst 2960 · IOS 15.0 (Layer 2)",
    platform: "2960",
    iosVersion: "15.0",
    ifaceTypes: [FAST, GIG, PO, VLAN],
    config: (seed) => {
      const base = `000a.41${hex(seed)}`;
      const ports: Iface[] = [];
      for (let index = 1; index <= 24; index++) ports.push(ethernet(`FastEthernet0/${index}`, `${base}.7c${hex(index + 1)}`, "Fast Ethernet", 100000, true));
      for (let index = 1; index <= 2; index++) ports.push(ethernet(`GigabitEthernet0/${index}`, `${base}.7c${hex(index + 25)}`, "Gigabit Ethernet", 1000000, true));
      ports.push(svi(`${base}.7c01`));
      return baseConfig("Switch", ports, DEFAULT_VLANS, false);
    },
    version: (dev, uptime) => {
      const ios = dev.ios!;
      const base = ios.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ?? "000a.415b.7c01";
      const baseMac = base.replace(/\./g, "").toUpperCase().match(/.{2}/g)!.join(":");
      return [
        "Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)",
        "Technical Support: http://www.cisco.com/techsupport",
        "Copyright (c) 1986-2013 by Cisco Systems, Inc.",
        "Compiled Wed 26-Jun-13 02:49 by mnguyen",
        "",
        "ROM: Bootstrap program is C2960 boot loader",
        "BOOTLDR: C2960 Boot Loader (C2960-HBOOT-M) Version 12.2(25r)FX, RELEASE SOFTWARE (fc4)",
        "",
        `${ios.cfg.hostname} uptime is ${uptime}`,
        "System returned to ROM by power-on",
        'System image file is "flash:c2960-lanbasek9-mz.150-2.SE4.bin"',
        "",
        `cisco ${ios.model} (PowerPC405) processor (revision B0) with 65536K bytes of memory.`,
        `Processor board ID ${ios.serial}`,
        "Last reset from power-on",
        "1 Virtual Ethernet interface",
        "24 FastEthernet interfaces",
        "2 Gigabit Ethernet interfaces",
        "The password-recovery mechanism is enabled.",
        "",
        "64K bytes of flash-simulated non-volatile configuration memory.",
        `Base ethernet MAC Address       : ${baseMac}`,
        "Motherboard assembly number     : 73-10390-03",
        "Power supply part number        : 341-0097-02",
        "Motherboard serial number       : FOC10093R12",
        "Power supply serial number      : AZS1007032H",
        "Model revision number           : B0",
        "Motherboard revision number     : B0",
        `Model number                    : ${ios.model}`,
        `System serial number            : ${ios.serial}`,
        "Top Assembly Part Number        : 800-27221-02",
        "Top Assembly Revision Number    : A0",
        "Version ID                      : V02",
        "CLEI Code Number                : COM3L00BRA",
        "Hardware Board Revision Number  : 0x01",
        "",
        "",
        "Switch Ports Model              SW Version            SW Image",
        "------ ----- -----              ----------            ----------",
        `*    1 26    ${ios.model.padEnd(19)}15.0(2)SE4            C2960-LANBASEK9-M`,
        "",
        "Configuration register is 0xF",
        "",
      ];
    },
    boot: (dev) => [
      "C2960 Boot Loader (C2960-HBOOT-M) Version 12.2(25r)FX, RELEASE SOFTWARE (fc4)",
      "Cisco WS-C2960-24TT (RC32300) processor (revision C0) with 21039K bytes of memory.",
      "2960-24TT starting...",
      `Base ethernet MAC Address: ${(dev.ios!.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ?? "").toUpperCase()}`,
      "Xmodem file system is available.",
      "Initializing Flash...",
      "flashfs[0]: 1 files, 0 directories",
      "flashfs[0]: 0 orphaned files, 0 orphaned directories",
      "flashfs[0]: Total bytes: 64016384",
      "flashfs[0]: Bytes used: 4414921",
      "flashfs[0]: Bytes available: 59601463",
      "flashfs[0]: flashfs fsck took 1 seconds.",
      "...done Initializing Flash.",
      "",
      'Loading "flash:/c2960-lanbasek9-mz.150-2.SE4.bin"...',
      "########################################################################## [OK]",
      "",
      "Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 1986-2013 by Cisco Systems, Inc.",
      "Compiled Wed 26-Jun-13 02:49 by mnguyen",
      "",
      `cisco ${dev.ios!.model} (PowerPC405) processor (revision B0) with 65536K bytes of memory.`,
      "24 FastEthernet interfaces",
      "2 Gigabit Ethernet interfaces",
      "",
    ],
  },

  "3560": {
    id: "3560",
    kind: "switch",
    family: "l3switch",
    pid: "WS-C3560-24PS",
    label: "Catalyst 3560 · IOS 15.0 (Layer 3, ISL and 802.1Q)",
    platform: "WS-C3560-24PS",
    iosVersion: "15.0",
    ifaceTypes: [FAST, GIG, LOOP, PO, VLAN],
    config: (seed) => {
      const base = `0019.e8${hex(seed)}`;
      const ports: Iface[] = [];
      for (let index = 1; index <= 24; index++) ports.push(ethernet(`FastEthernet0/${index}`, `${base}.3a${hex(index)}`, "Fast Ethernet", 100000, true));
      for (let index = 1; index <= 2; index++) ports.push(ethernet(`GigabitEthernet0/${index}`, `${base}.3a${hex(index + 24)}`, "Gigabit Ethernet", 1000000, true));
      ports.push(svi(`${base}.3a00`));
      return baseConfig("Switch", ports, DEFAULT_VLANS, false);
    },
    version: (dev, uptime) => {
      const ios = dev.ios!;
      const base = ios.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ?? "0019.e8a1.3a00";
      const baseMac = base.replace(/\./g, "").match(/.{2}/g)!.join(":").toUpperCase();
      return [
        "Cisco IOS Software, C3560 Software (C3560-IPSERVICESK9-M), Version 15.0(2)SE11, RELEASE SOFTWARE (fc3)",
        "Technical Support: http://www.cisco.com/techsupport",
        "Copyright (c) 1986-2017 by Cisco Systems, Inc.",
        "Compiled Sat 19-Aug-17 09:34 by prod_rel_team",
        "",
        "ROM: Bootstrap program is C3560 boot loader",
        "BOOTLDR: C3560 Boot Loader (C3560-HBOOT-M) Version 12.2(44)SE5, RELEASE SOFTWARE (fc1)",
        "",
        `${ios.cfg.hostname} uptime is ${uptime}`,
        "System returned to ROM by power-on",
        'System image file is "flash:/c3560-ipservicesk9-mz.150-2.SE11.bin"',
        "",
        `cisco ${ios.model} (PowerPC405) processor (revision G0) with 122880K/8184K bytes of memory.`,
        `Processor board ID ${ios.serial}`,
        "Last reset from power-on",
        "1 Virtual Ethernet interface",
        "24 FastEthernet interfaces",
        "2 Gigabit Ethernet interfaces",
        "The password-recovery mechanism is enabled.",
        "",
        "512K bytes of flash-simulated non-volatile configuration memory.",
        `Base ethernet MAC Address       : ${baseMac}`,
        "Motherboard assembly number     : 73-9897-06",
        "Power supply part number        : 341-0029-05",
        "Motherboard serial number       : CAT11290F3K",
        "Power supply serial number      : DCA1124H0RC",
        "Model revision number           : G0",
        "Motherboard revision number     : A0",
        `Model number                    : ${ios.model}`,
        `System serial number            : ${ios.serial}`,
        "Top Assembly Part Number        : 800-26160-02",
        "Top Assembly Revision Number    : C0",
        "Version ID                      : V03",
        "CLEI Code Number                : CNMV100CRE",
        "Hardware Board Revision Number  : 0x01",
        "",
        "",
        "Switch Ports Model              SW Version            SW Image",
        "------ ----- -----              ----------            ----------",
        `*    1 26    ${ios.model.padEnd(19)}15.0(2)SE11           C3560-IPSERVICESK9-M`,
        "",
        "Configuration register is 0xF",
        "",
      ];
    },
    boot: (dev) => [
      "C3560 Boot Loader (C3560-HBOOT-M) Version 12.2(44)SE5, RELEASE SOFTWARE (fc1)",
      "Cisco WS-C3560-24PS (PowerPC405) processor (revision G0) with 122880K/8184K bytes of memory.",
      `Base ethernet MAC Address: ${(dev.ios!.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ?? "").toUpperCase()}`,
      "Xmodem file system is available.",
      "Initializing Flash...",
      "...done Initializing Flash.",
      "",
      'Loading "flash:/c3560-ipservicesk9-mz.150-2.SE11.bin"...',
      "########################################################################## [OK]",
      "",
      "Cisco IOS Software, C3560 Software (C3560-IPSERVICESK9-M), Version 15.0(2)SE11, RELEASE SOFTWARE (fc3)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 1986-2017 by Cisco Systems, Inc.",
      "",
      `cisco ${dev.ios!.model} (PowerPC405) processor (revision G0) with 122880K/8184K bytes of memory.`,
      "24 FastEthernet interfaces",
      "2 Gigabit Ethernet interfaces",
      "",
    ],
  },

  "3650": {    id: "3650",
    kind: "switch",
    family: "l3switch",
    pid: "WS-C3650-24PS",
    label: "Catalyst 3650 · IOS XE 16.3 (Layer 3)",
    platform: "WS-C3650-24PS",
    iosVersion: "16.3",
    ifaceTypes: [GIG, LOOP, PO, VLAN],
    config: (seed) => {
      const base = `00d0.d3${hex(seed)}`;
      const ports: Iface[] = [];
      for (let index = 1; index <= 24; index++) ports.push(ethernet(`GigabitEthernet1/0/${index}`, `${base}.7f${hex(index)}`, "Gigabit Ethernet", 1000000, true));
      for (let index = 1; index <= 4; index++) ports.push(ethernet(`GigabitEthernet1/1/${index}`, `${base}.7f${hex(index + 24)}`, "Gigabit Ethernet", 1000000, true));
      ports.push(svi(`${base}.7f00`));
      return baseConfig("Switch", ports, DEFAULT_VLANS, false);
    },
    version: (dev, uptime) => {
      const ios = dev.ios!;
      const base = ios.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ?? "00d0.d3a1.7f00";
      const baseMac = base.replace(/\./g, "").match(/.{2}/g)!.join(":");
      return [
        "Cisco IOS XE Software, Version 16.03.02",
        "Cisco IOS Software [Denali], Catalyst L3 Switch Software (CAT3K_CAA-UNIVERSALK9-M), Version 16.3.2, RELEASE SOFTWARE (fc4)",
        "Technical Support: http://www.cisco.com/techsupport",
        "Copyright (c) 1986-2016 by Cisco Systems, Inc.",
        "Compiled Tue 08-Nov-16 17:31 by mcpre",
        "",
        "ROM: IOS-XE ROMMON",
        "BOOTLDR: CAT3K_CAA Boot Loader (CAT3K_CAA-HBOOT-M) Version 4.268, RELEASE SOFTWARE (P)",
        "",
        `${ios.cfg.hostname} uptime is ${uptime}`,
        `Uptime for this control processor is ${uptime}`,
        "System returned to ROM by power-on",
        'System image file is "flash:packages.conf"',
        "Last reload reason: Power Failure",
        "",
        `cisco ${ios.model} (MIPS) processor (revision H0) with 865815K/6147K bytes of memory.`,
        `Processor board ID ${ios.serial}`,
        "1 Virtual Ethernet interface",
        "28 Gigabit Ethernet interfaces",
        "2048K bytes of non-volatile configuration memory.",
        "4194304K bytes of physical memory.",
        "252000K bytes of Crash Files at crashinfo:.",
        "1609272K bytes of Flash at flash:.",
        "",
        `Base Ethernet MAC Address          : ${baseMac}`,
        "Motherboard Assembly Number        : 73-15899-06",
        "Motherboard Serial Number          : FDO20310NZK",
        "Model Revision Number              : H0",
        "Motherboard Revision Number        : A0",
        `Model Number                       : ${ios.model}`,
        `System Serial Number               : ${ios.serial}`,
        "",
        "",
        "Switch Ports Model              SW Version        SW Image              Mode   ",
        "------ ----- -----              ----------        ----------            ----   ",
        `*    1 28    ${ios.model.padEnd(19)}16.3.2            CAT3K_CAA-UNIVERSALK9 INSTALL`,
        "",
        "",
        "Configuration register is 0x102",
        "",
      ];
    },
    boot: () => [
      ...XE_BOOT("flash:packages.conf"),
      "Cisco IOS XE Software, Version 16.03.02",
      "Cisco IOS Software [Denali], Catalyst L3 Switch Software (CAT3K_CAA-UNIVERSALK9-M), Version 16.3.2, RELEASE SOFTWARE (fc4)",
      "Technical Support: http://www.cisco.com/techsupport",
      "Copyright (c) 1986-2016 by Cisco Systems, Inc.",
      "Compiled Tue 08-Nov-16 17:31 by mcpre",
      "",
      "cisco WS-C3650-24PS (MIPS) processor (revision H0) with 865815K/6147K bytes of memory.",
      "28 Gigabit Ethernet interfaces",
      "",
    ],
  },
  "9800": {
    id: "9800",
    kind: "switch",
    family: "l3switch",
    pid: "C9800-L-C-K9",
    label: "Catalyst 9800-L wireless controller · IOS XE 17.9",
    platform: "C9800-L-C-K9",
    iosVersion: "17.9",
    ifaceTypes: [TWOGIG, GIG, VLAN, PO],
    config: (seed) => {
      const base = `00a2.ee${hex(seed)}`;
      const ports: Iface[] = [];
      for (let index = 0; index <= 3; index++) ports.push(ethernet(`TwoGigabitEthernet0/0/${index}`, `${base}.6c${hex(index + 1)}`, "2.5GE", 2500000, true));
      const service = ethernet("GigabitEthernet0", `${base}.6c00`, "RP management port", 1000000, false);
      ports.push(service, svi(`${base}.6cff`));
      const cfg = baseConfig("WLC", ports, DEFAULT_VLANS, true);
      cfg.wireless = defaultWireless();
      return cfg;
    },
    version: (dev, uptime) => {
      const ios = dev.ios!;
      return [
        "Cisco IOS XE Software, Version 17.09.04a",
        "Cisco IOS Software [Cupertino], C9800 Software (C9800_IOSXE-K9), Version 17.9.4a, RELEASE SOFTWARE (fc3)",
        "Technical Support: http://www.cisco.com/techsupport",
        "Copyright (c) 1986-2023 by Cisco Systems, Inc.",
        "",
        `${ios.cfg.hostname} uptime is ${uptime}`,
        'System image file is "bootflash:packages.conf"',
        "Last reload reason: Power Failure",
        "",
        `cisco ${ios.model} (KATAR) processor (revision KATAR) with 3367156K/6147K bytes of memory.`,
        `Processor board ID ${ios.serial}`,
        "4 2.5 Gigabit Ethernet interfaces",
        "1 Gigabit Ethernet interface",
        "32768K bytes of non-volatile configuration memory.",
        "16777216K bytes of physical memory.",
        "",
        "AIR License Level: AIR DNA Advantage",
        "",
        "Configuration register is 0x2102",
        "",
      ];
    },
    boot: () => [
      ...XE_BOOT("bootflash:packages.conf"),
      "Cisco IOS XE Software, Version 17.09.04a",
      "Cisco IOS Software [Cupertino], C9800 Software (C9800_IOSXE-K9), Version 17.9.4a, RELEASE SOFTWARE (fc3)",
      "",
      "cisco C9800-L-C-K9 (KATAR) processor with 3367156K/6147K bytes of memory.",
      "4 2.5 Gigabit Ethernet interfaces",
      "",
    ],
  },
};

/** True for switches that support ISL as well as 802.1Q, so trunk encapsulation must be chosen. */
export function supportsIsl(dev: Device) {
  return dev.ios?.modelId === "3560";
}

/** The trunk encapsulation a port is set to: what `switchport trunk encapsulation` says, or the model's default. */
export function trunkEncap(dev: Device, sp: Switchport): "negotiate" | "isl" | "dot1q" {
  return supportsIsl(dev) ? sp.encap ?? "negotiate" : "dot1q";
}

export function modelOf(dev: Device) {
  return MODELS[dev.ios!.modelId];
}

/** Capability tags used by the command tree's `only` filter. */
export function capabilities(dev: Device): string[] {
  const family = dev.ios?.family;
  if (family === "router") return ["router", "routing"];
  if (dev.ios!.modelId === "9800") return ["switch", "l3switch", "routing", "wlc"];
  if (family === "l3switch") return dev.ios!.modelId === "3560" ? ["switch", "l3switch", "routing", "isl"] : ["switch", "l3switch", "routing"];
  if (family === "l2switch") return ["switch", "l2switch"];
  return [];
}

/** True when the device forwards packets between its own L3 interfaces. */
export function routesPackets(dev: Device) {
  return !!dev.ios && dev.ios.family !== "l2switch" && dev.ios.cfg.ipRouting;
}

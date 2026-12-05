import type { Device, IosConfig, IosMode, Pending, Topology } from "../types";
import { ifState } from "../net";
import { clone } from "../util";
import { execTree, globalTree, trees } from "./commands";
import { contextHelp, runnable, tabComplete, tokenize, walk, type Ctx, type Node } from "./parser";
import { renderConfig } from "./show";

const SUFFIX: Record<IosMode, string> = {
  user: ">",
  priv: "#",
  config: "(config)#",
  "config-if": "(config-if)#",
  "config-if-range": "(config-if-range)#",
  "config-line": "(config-line)#",
  "config-vlan": "(config-vlan)#",
  "config-router": "(config-router)#",
};

const SUBMODES: IosMode[] = ["config-if", "config-if-range", "config-line", "config-vlan", "config-router"];

export function iosPrompt(dev: Device) {
  if (dev.pending) return dev.pending.prompt;
  const ios = dev.ios!;
  return `${ios.cfg.hostname}${SUFFIX[ios.session.mode]}`;
}

function push(dev: Device, lines: string[]) {
  dev.screen.push(...lines);
  if (dev.screen.length > 3000) dev.screen.splice(0, dev.screen.length - 3000);
}

/* ---------- login / boot ---------- */

function loginPending(dev: Device): Pending {
  return {
    prompt: "",
    handle: () => {
      const cfg = dev.ios!.cfg;
      const lines = [""];
      if (cfg.bannerMotd !== undefined) lines.push(...cfg.bannerMotd.split("\n"));

      if (cfg.con.login === "password" && cfg.con.password) {
        lines.push("", "User Access Verification", "");
        askLinePassword(dev, 0);
      } else if (cfg.con.login === "local") {
        lines.push("", "User Access Verification", "");
        askUsername(dev, 0);
      }
      return lines;
    },
  };
}

function loggedOut(dev: Device) {
  const ios = dev.ios!;
  ios.session.mode = "user";
  ios.session.ifSel = [];
  dev.pending = loginPending(dev);
  return ["", `${ios.cfg.hostname} con0 is now available`, "", "", "", "", "", "Press RETURN to get started."];
}

function askLinePassword(dev: Device, attempts: number) {
  dev.pending = {
    prompt: "Password: ",
    secret: true,
    handle: (input) => {
      if (input === dev.ios!.cfg.con.password) return [];
      if (attempts + 1 >= 3) return ["% Bad passwords", ...loggedOut(dev)];
      askLinePassword(dev, attempts + 1);
      return [];
    },
  };
}

function askUsername(dev: Device, attempts: number) {
  dev.pending = {
    prompt: "Username: ",
    handle: (name) => {
      dev.pending = {
        prompt: "Password: ",
        secret: true,
        handle: (password) => {
          const user = dev.ios!.cfg.users.find((item) => item.name === name);
          const valid = user && (user.secret ?? user.password) === password;
          if (valid) return [];
          if (attempts + 1 >= 3) return ["% Login invalid", ...loggedOut(dev)];
          askUsername(dev, attempts + 1);
          return ["% Login invalid", ""];
        },
      };
      return [];
    },
  };
}

function bootLines(t: Topology, dev: Device) {
  const router = dev.kind === "router";
  const lines = router
    ? [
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
      ]
    : [
        "C2960 Boot Loader (C2960-HBOOT-M) Version 12.2(25r)FX, RELEASE SOFTWARE (fc4)",
        "Cisco WS-C2960-24TT (RC32300) processor (revision C0) with 21039K bytes of memory.",
        "2960-24TT starting...",
        "Base ethernet MAC Address: 000A.415B.7C01",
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
      ];

  const linkLines: string[] = [];
  for (const ifc of dev.ios!.cfg.ifaces) {
    const state = ifState(t, dev, ifc);
    if (state.status === "up") {
      linkLines.push(
        `%LINK-5-CHANGED: Interface ${ifc.name}, changed state to up`,
        `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${ifc.name}, changed state to up`
      );
    }
  }

  return { lines, linkLines };
}

export function iosBoot(t: Topology, dev: Device, now: number) {
  dev.bootedAt = now;
  const { lines, linkLines } = bootLines(t, dev);
  const startReady = () => {
    dev.pending = loginPending(dev);
    return ["", "", "Press RETURN to get started!", "", ...linkLines];
  };

  push(dev, lines);

  if (dev.ios!.startup) {
    push(dev, startReady());
    return;
  }

  const askDialog = () => {
    dev.pending = {
      prompt: "Would you like to enter the initial configuration dialog? [yes/no]: ",
      handle: (input) => {
        const answer = input.trim().toLowerCase();
        if (answer === "no" || answer === "n") return startReady();
        if (answer === "yes" || answer === "y") {
          return ["", "% The setup dialog is not part of this lab. Configure the device from the CLI instead.", ...startReady()];
        }
        askDialog();
        return ["% Please answer 'yes' or 'no'."];
      },
    };
  };

  push(dev, ["", "         --- System Configuration Dialog ---", ""]);
  askDialog();
}

/* ---------- running a command ---------- */

function sameConfig(dev: Device, a: IosConfig, b: IosConfig) {
  return renderConfig(dev, a).join("\n") === renderConfig(dev, b).join("\n");
}

function makeCtx(t: Topology, dev: Device, now: number, out: string[], raw: string, caretOffset: number): Ctx {
  const ios = dev.ios!;
  const ctx: Ctx = {
    t,
    dev,
    ios,
    get cfg() {
      return ios.cfg;
    },
    s: ios.session,
    args: [],
    neg: false,
    out,
    now,
    ask: (pending) => {
      dev.pending = pending;
    },
    runExec: (line) => {
      const start = raw.trimEnd().length - line.length;
      runLine(t, dev, now, line, execTree, out, caretOffset + start, { execAsPriv: true });
    },
    notify: (deviceId, lines) => push(t.devices[deviceId], lines),
    log: (lines) => out.push(iosPrompt(dev), ...lines),
    logout: () => out.push(...loggedOut(dev)),
    reload: () => {
      const fromStartup = !!ios.startup;
      ios.cfg = clone(ios.startup ?? ios.factory);
      if (fromStartup) {
        for (const ifc of ios.cfg.ifaces) if (ifc.method === "manual") ifc.method = "NVRAM";
      }
      ios.session = { mode: "user", ifSel: [], lineSel: "con", vlanSel: 1, ospfSel: 1, history: [] };
      dev.arp = {};
      dev.macTable = [];
      out.push("");
      push(dev, out.splice(0));
      iosBoot(t, dev, performance.now());
    },
    save: () => {
      ios.startup = clone(ios.cfg);
    },
    dirty: () => !sameConfig(dev, ios.cfg, ios.startup ?? ios.factory),
    loadStartup: () => {
      if (ios.startup) ios.cfg = clone(ios.startup);
    },
  };
  return ctx;
}

function runLine(
  t: Topology,
  dev: Device,
  now: number,
  line: string,
  roots: Node[],
  out: string[],
  caretOffset: number,
  options: { execAsPriv?: boolean; fallback?: boolean } = {}
) {
  const ios = dev.ios!;
  const tokens = tokenize(line);
  if (!tokens.length) return;

  const filterSession = options.execAsPriv ? { ...ios.session, mode: "priv" as IosMode } : ios.session;
  const result = walk(dev, filterSession, roots, tokens, line);
  const ctx = makeCtx(t, dev, now, out, line, caretOffset);

  if (result.ok) {
    const handler = runnable(result);
    if (!handler) {
      out.push("% Incomplete command.", "");
      return;
    }
    ctx.args = result.args;
    ctx.neg = result.neg;
    handler(ctx);
    return;
  }

  if (options.fallback && SUBMODES.includes(ios.session.mode)) {
    const global = walk(dev, { ...ios.session, mode: "config" }, globalTree, tokens, line);
    const handler = global.ok ? runnable(global) : null;
    if (global.ok && handler) {
      ios.session.mode = "config";
      ios.session.ifSel = [];
      ctx.args = global.args;
      ctx.neg = global.neg;
      handler(ctx);
      return;
    }
  }

  if (result.kind === "ambiguous") {
    out.push(`% Ambiguous command:  "${line.trim()}"`);
    return;
  }

  const execMode = ios.session.mode === "user" || ios.session.mode === "priv";
  if (result.kind === "unknown" && execMode && !options.execAsPriv && tokens.length === 1) {
    if (ios.cfg.domainLookup) out.push(`Translating "${tokens[0].text}"...domain server (255.255.255.255)`);
    out.push("% Unknown command or computer name, or unable to find computer address");
    return;
  }

  out.push(`${" ".repeat(caretOffset + result.pos)}^`, "% Invalid input detected at '^' marker.", "");
}

export function iosSubmit(t: Topology, dev: Device, line: string, now: number) {
  if (dev.pending) {
    const pending = dev.pending;
    dev.pending = null;
    push(dev, [pending.prompt + (pending.secret ? "" : line)]);
    const lines = pending.handle(line);
    if (lines) push(dev, lines);
    return;
  }

  const prompt = iosPrompt(dev);
  push(dev, [prompt + line]);

  const trimmed = line.trim();
  if (!trimmed) return;

  const session = dev.ios!.session;
  session.history.push(trimmed);
  if (session.history.length > 20) session.history.shift();

  const out: string[] = [];
  runLine(t, dev, now, line, trees[session.mode], out, prompt.length, { fallback: true });
  push(dev, out);
}

function doSplit(dev: Device, input: string) {
  const mode = dev.ios!.session.mode;
  if (mode === "user" || mode === "priv") return null;
  const match = input.match(/^(\s*do\s+)(.*)$/i);
  return match ? { prefix: match[1], rest: match[2] } : null;
}

export function iosHelp(t: Topology, dev: Device, input: string) {
  if (dev.pending) return;
  const prompt = iosPrompt(dev);
  const session = dev.ios!.session;
  push(dev, [`${prompt}${input}?`]);

  const viaDo = doSplit(dev, input);
  const lines = viaDo
    ? contextHelp(dev, { ...session, mode: "priv" }, execTree, viaDo.rest, prompt.length + viaDo.prefix.length)
    : contextHelp(dev, session, trees[session.mode], input, prompt.length);
  push(dev, lines);
}

export function iosComplete(dev: Device, input: string) {
  if (dev.pending) return input;
  const session = dev.ios!.session;
  const viaDo = doSplit(dev, input);
  if (viaDo) return viaDo.prefix + tabComplete(dev, { ...session, mode: "priv" }, execTree, viaDo.rest);
  return tabComplete(dev, session, trees[session.mode], input);
}

export function iosCtrlZ(dev: Device) {
  if (dev.pending) return;
  const session = dev.ios!.session;
  const prompt = iosPrompt(dev);
  if (session.mode === "user" || session.mode === "priv") {
    push(dev, [prompt]);
    return;
  }
  session.mode = "priv";
  session.ifSel = [];
  push(dev, [`${prompt}^Z`, iosPrompt(dev), "%SYS-5-CONFIG_I: Configured from console by console"]);
}

import type { Device, IosConfig, IosMode, Pending, Topology } from "../types";
import { MODELS } from "../catalog";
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
  "config-dhcp": "(dhcp-config)#",
  "config-std-nacl": "(config-std-nacl)#",
  "config-ext-nacl": "(config-ext-nacl)#",
  "config-mst": "(config-mst)#",
  "config-rtr6": "(config-rtr)#",
  "config-bgp": "(config-router)#",
  "config-route-map": "(config-route-map)#",
  "config-wlan": "(config-wlan)#",
  "config-wireless-policy": "(config-wireless-policy)#",
  "config-policy-tag": "(config-policy-tag)#",
  "config-ap-tag": "(config-ap-tag)#",
};

const SUBMODES: IosMode[] = ["config-if", "config-if-range", "config-line", "config-vlan", "config-router", "config-dhcp", "config-std-nacl", "config-ext-nacl", "config-mst", "config-rtr6", "config-bgp", "config-route-map", "config-wlan", "config-wireless-policy", "config-policy-tag", "config-ap-tag"];

export function iosPrompt(dev: Device) {
  if (dev.pending) return dev.pending.prompt;
  const ios = dev.ios!;
  const subif = ios.session.mode === "config-if" && ios.session.ifSel[0]?.includes(".");
  return `${ios.cfg.hostname}${subif ? "(config-subif)#" : SUFFIX[ios.session.mode]}`;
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
          // A privilege 15 account logs straight in to privileged EXEC (R1#).
          if (valid) {
            if (user.privilege === 15) dev.ios!.session.mode = "priv";
            return [];
          }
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
  const lines = MODELS[dev.ios!.modelId].boot(dev);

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
    line: raw,
    caret: caretOffset,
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

const MODIFIERS = ["begin", "exclude", "include", "section"] as const;

/** Split "show run | include ospf" into the command and an output filter. */
function splitPipe(line: string, caretOffset: number, out: string[]) {
  const bar = line.indexOf("|");
  if (bar < 0) return { command: line, filter: null as ((lines: string[]) => string[]) | null };

  const command = line.slice(0, bar);
  const rest = line.slice(bar + 1);
  const match = rest.match(/^\s*(\S+)\s*(.*)$/);
  const word = match?.[1].toLowerCase() ?? "";
  const kinds = MODIFIERS.filter((item) => item.startsWith(word));
  const pattern = match?.[2] ?? "";

  if (!word || kinds.length !== 1 || !pattern) {
    const pos = bar + 1 + (rest.length - rest.trimStart().length) + (word && kinds.length === 1 ? match![1].length + 1 : 0);
    out.push(`${" ".repeat(caretOffset + pos)}^`, word && kinds.length === 1 ? "% Incomplete command." : "% Invalid input detected at '^' marker.", "");
    return null;
  }

  let regex: RegExp;
  try {
    regex = new RegExp(pattern);
  } catch {
    regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  }

  const kind = kinds[0];
  const filter = (lines: string[]) => {
    if (kind === "include") return lines.filter((item) => regex.test(item));
    if (kind === "exclude") return lines.filter((item) => !regex.test(item));
    if (kind === "begin") {
      const start = lines.findIndex((item) => regex.test(item));
      return start < 0 ? [] : lines.slice(start);
    }
    const result: string[] = [];
    let keep = false;
    for (const item of lines) {
      if (!item.startsWith(" ")) keep = regex.test(item);
      if (keep) result.push(item);
    }
    return result;
  };
  return { command, filter };
}

const MAX_RAN = 300;

/**
 * Remember a command that ran, in its full spelled-out form. "do <command>" is
 * skipped here because the exec command it runs is recorded on its own.
 */
export function recordRan(dev: Device, path: string[]) {
  if (!path.length || path[0] === "do") return;
  dev.ran ??= [];
  dev.ran.push(path.join(" ").slice(0, 200));
  if (dev.ran.length > MAX_RAN) dev.ran.splice(0, dev.ran.length - MAX_RAN);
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
  const execRoots = roots === execTree;
  if (execRoots && line.includes("|")) {
    const piped = splitPipe(line, caretOffset, out);
    if (!piped) return;
    const buffer: string[] = [];
    runLine(t, dev, now, piped.command, roots, buffer, caretOffset, options);
    out.push(...(piped.filter ? piped.filter(buffer) : buffer));
    return;
  }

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
    recordRan(dev, result.path);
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
      recordRan(dev, global.path);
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

  // After "|": the output modifiers, then the expression.
  const bar = input.indexOf("|");
  if (bar >= 0) {
    const rest = input.slice(bar + 1);
    const words = rest.trim().split(/\s+/).filter(Boolean);
    const trailing = /\s$/.test(rest) || rest === "";
    const rows: Record<string, string> = { begin: "Begin with the line that matches", exclude: "Exclude lines that match", include: "Include lines that match", section: "Filter a section of output" };
    if (!words.length) push(dev, Object.entries(rows).map(([word, help]) => `  ${word.padEnd(8)}  ${help}`));
    else if (words.length === 1 && !trailing) {
      const matches = MODIFIERS.filter((item) => item.startsWith(words[0].toLowerCase()));
      push(dev, matches.length ? [matches.join("  ")] : ["% Unrecognized command"]);
    } else push(dev, ["  LINE  Regular Expression"]);
    return;
  }
  const viaDo = doSplit(dev, input);
  let lines = viaDo
    ? contextHelp(dev, { ...session, mode: "priv" }, execTree, viaDo.rest, prompt.length + viaDo.prefix.length)
    : contextHelp(dev, session, trees[session.mode], input, prompt.length);
  // Like IOS, a global command typed in a sub-mode ("interface g0/2" from config-if) still gets its help.
  const failed = (rows: string[]) => rows.some((row) => /^% (Invalid|Unrecognized)/.test(row));
  if (!viaDo && input.trim() && SUBMODES.includes(session.mode) && failed(lines)) {
    const global = contextHelp(dev, { ...session, mode: "config" }, trees.config, input, prompt.length);
    if (!failed(global)) lines = global;
  }
  // A complete show command can be piped: IOS lists "|" just before <cr>.
  const command = viaDo ? viaDo.rest : input;
  if (/^\s*sh\w*\s/i.test(command) && /\s$/.test(command) && lines[lines.length - 1]?.trim() === "<cr>") {
    const width = Math.max(1, ...lines.map((row) => row.match(/^  (\S+)\s{2,}/)?.[1].length ?? 0));
    lines = [...lines.slice(0, -1), `  ${"|".padEnd(width)}  Output modifiers`, lines[lines.length - 1]];
  }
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

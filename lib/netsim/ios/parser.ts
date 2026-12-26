import type { Device, IosConfig, IosDevice, IosSession, Pending, Topology } from "../types";
import { MODELS, capabilities } from "../catalog";
import { isIp } from "../util";
import { isIpv6, parsePrefix6 } from "../ipv6";
import type { LineHelp } from "./acl-help";

export interface Ctx {
  t: Topology;
  dev: Device;
  ios: IosDevice;
  cfg: IosConfig;
  s: IosSession;
  /** The command line as typed and the column where it starts (for ^ markers). */
  line: string;
  caret: number;
  args: string[];
  neg: boolean;
  out: string[];
  now: number;
  ask: (pending: Pending) => void;
  runExec: (line: string) => void;
  notify: (deviceId: string, lines: string[]) => void;
  /** Print asynchronous console messages after a fresh prompt line, like real IOS. */
  log: (lines: string[]) => void;
  logout: () => void;
  reload: () => void;
  save: () => void;
  dirty: () => boolean;
  loadStartup: () => void;
}

export type Handler = (ctx: Ctx) => void;

export type Param =
  | { type: "word" }
  | { type: "line" }
  | { type: "ip" }
  | { type: "ipv6" }
  | { type: "ipv6prefix" }
  | { type: "num"; min: number; max: number }
  | { type: "iface"; create?: boolean };

export interface Node {
  kw?: string;
  param?: Param;
  help: string;
  children?: Node[];
  run?: Handler;
  runNo?: Handler;
  /** Capability required: router, switch, routing (router or L3 switch), l3switch, l2switch. */
  only?: "router" | "switch" | "routing" | "l3switch" | "l2switch" | "isl" | "wlc";
  priv?: boolean;
  avail?: (dev: Device, s: IosSession) => boolean;
  /** Capability required for the "no" form of this command. */
  noOnly?: "router" | "switch" | "routing" | "l3switch" | "l2switch";
  /** A LINE parameter that still has structure (an ACL entry): "?" and Tab inside it, from the words typed so far. */
  lineHelp?: (dev: Device, s: IosSession, args: string[], words: string[]) => LineHelp;
  /** "?" rows to show for this parameter instead of its one generic label (e.g. the ACL number ranges). */
  helpRows?: [string, string][];
}

export interface Token {
  text: string;
  start: number;
}

export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(input))) tokens.push({ text: match[0], start: match.index });
  return tokens;
}

/* ---------- interface names ---------- */

export function ifaceTypes(dev: Device) {
  return MODELS[dev.ios!.modelId].ifaceTypes;
}

/** Resolve "g0/0", "gig 0/0", "vlan1", "lo 0" into a canonical interface name. */
export function parseIfaceName(dev: Device, first: string, second?: string, create = false) {
  const match = first.match(/^([a-z-]+)([\d/.]*)$/i);
  if (!match) return null;

  const types = ifaceTypes(dev).filter((type) => type.name.toLowerCase().startsWith(match[1].toLowerCase()));
  if (types.length !== 1) return null;
  const type = types[0].name;

  let number = match[2];
  let consumed = 1;
  if (!number) {
    if (!second || !/^[\d/.]+$/.test(second)) return null;
    number = second;
    consumed = 2;
  }

  const name = `${type}${number}`;
  const existing = dev.ios!.cfg.ifaces.find((ifc) => ifc.name.toLowerCase() === name.toLowerCase());
  if (existing) return { name: existing.name, consumed };

  const sub = number.match(/^(.+)\.(\d+)$/);
  if (create && sub && dev.ios!.family === "router" && Number(sub[2]) >= 1 && Number(sub[2]) <= 4294967295) {
    const parent = dev.ios!.cfg.ifaces.find((ifc) => ifc.kind === "ethernet" && ifc.name.toLowerCase() === `${type}${sub[1]}`.toLowerCase());
    if (parent) return { name: `${parent.name}.${sub[2]}`, consumed };
  }

  if (create && (type === "Loopback" || type === "Vlan" || type === "Port-channel") && /^\d+$/.test(number)) {
    const value = Number(number);
    if (type === "Port-channel") return value >= 1 && value <= 48 ? { name, consumed } : null;
    if (type === "Loopback" && value <= 2147483647) return { name, consumed };
    if (type === "Vlan" && value >= 1 && value <= 4094) return { name, consumed };
  }

  return null;
}

function paramLabel(param: Param) {
  switch (param.type) {
    case "word":
      return "WORD";
    case "line":
      return "LINE";
    case "ip":
      return "A.B.C.D";
    case "ipv6":
      return "X:X:X:X::X";
    case "ipv6prefix":
      return "X:X:X:X::X/<0-128>";
    case "num":
      return `<${param.min}-${param.max}>`;
    case "iface":
      return "IFACE";
  }
}

function matchParam(dev: Device, param: Param, tokens: Token[], index: number, raw: string) {
  const token = tokens[index].text;
  switch (param.type) {
    case "word":
      return { value: token, consumed: 1 };
    case "line":
      return { value: raw.slice(tokens[index].start).trimEnd(), consumed: tokens.length - index };
    case "ip":
      return isIp(token) ? { value: token, consumed: 1 } : null;
    case "ipv6":
      return isIpv6(token) ? { value: token.toLowerCase(), consumed: 1 } : null;
    case "ipv6prefix":
      return parsePrefix6(token) ? { value: token.toLowerCase(), consumed: 1 } : null;
    case "num": {
      if (!/^\d+$/.test(token)) return null;
      const value = Number(token);
      return value >= param.min && value <= param.max ? { value: token, consumed: 1 } : null;
    }
    case "iface": {
      const result = parseIfaceName(dev, token, tokens[index + 1]?.text, param.create);
      return result ? { value: result.name, consumed: result.consumed } : null;
    }
  }
}

/* ---------- tree walking ---------- */

export type WalkResult =
  | { ok: true; node: Node | null; args: string[]; neg: boolean; path: string[] }
  | { ok: false; kind: "invalid" | "ambiguous" | "unknown" | "incomplete"; pos: number };

function usable(node: Node, dev: Device, s: IosSession) {
  if (node.only && !capabilities(dev).includes(node.only)) return false;
  if (node.priv && s.mode === "user") return false;
  if (node.avail && !node.avail(dev, s)) return false;
  return true;
}

export function walk(dev: Device, s: IosSession, roots: Node[], tokens: Token[], raw: string, forHelp = false): WalkResult {
  let candidates = roots;
  let node: Node | null = null;
  let neg = false;
  let lastPos = 0;
  const args: string[] = [];
  const path: string[] = [];

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    const lower = token.text.toLowerCase();
    const options = candidates.filter((item) => usable(item, dev, s));
    const keywords = options.filter((item) => item.kw && item.kw.toLowerCase().startsWith(lower));
    let chosen = keywords.find((item) => item.kw!.toLowerCase() === lower);

    if (!chosen && keywords.length === 1) chosen = keywords[0];
    if (!chosen && keywords.length > 1) return { ok: false, kind: "ambiguous", pos: token.start };

    if (!chosen) {
      for (const item of options.filter((option) => option.param)) {
        const matched = matchParam(dev, item.param!, tokens, index, raw);
        if (matched) {
          chosen = item;
          args.push(matched.value);
          path.push(matched.value);
          index += matched.consumed - 1;
          break;
        }
      }
    }

    if (!chosen) return { ok: false, kind: node ? "invalid" : "unknown", pos: token.start };
    if (chosen.kw) path.push(chosen.kw);
    if (!node && chosen.kw === "no") neg = true;
    node = chosen;
    lastPos = token.start;
    candidates = chosen.children ?? [];
  }

  // "noOnly": the negated form of this exact command only exists on some platforms
  // (e.g. "no switchport" on a 2960), while its longer children still work.
  if (!forHelp && neg && node?.noOnly && !capabilities(dev).includes(node.noOnly)) return { ok: false, kind: "invalid", pos: lastPos };

  return { ok: true, node, args, neg, path };
}

export function runnable(result: Extract<WalkResult, { ok: true }>) {
  const node = result.node;
  if (!node) return null;
  if (result.neg) return node.runNo ?? node.run ?? null;
  return node.run ?? null;
}

/* ---------- ? help ---------- */

/** The number range for an interface type ("<1-4094>  Vlan interface number"), as IOS shows it. */
export function ifaceNumberRows(dev: Device, typeWord: string): [string, string][] | null {
  if (!/^[a-z-]+$/i.test(typeWord)) return null;
  const types = ifaceTypes(dev).filter((type) => type.name.toLowerCase().startsWith(typeWord.toLowerCase()));
  if (types.length !== 1) return null;
  const type = types[0].name;
  const fixed: Record<string, string> = { Vlan: "<1-4094>", Loopback: "<0-2147483647>", "Port-channel": "<1-48>", Tunnel: "<0-2147483647>" };
  if (fixed[type]) return [[fixed[type], `${type} interface number`]];
  const firsts = dev.ios!.cfg.ifaces.filter((ifc) => ifc.name.startsWith(type) && /^\d/.test(ifc.name.slice(type.length))).map((ifc) => Number(ifc.name.slice(type.length).split("/")[0]));
  if (!firsts.length) return null;
  return [[`<${Math.min(...firsts)}-${Math.max(...firsts)}>`, `${type} interface number`]];
}

function ifaceNumberHelp(dev: Device, s: IosSession, roots: Node[], complete: Token[], input: string) {
  const last = complete[complete.length - 1];
  if (!last) return null;
  const before = walk(dev, s, roots, complete.slice(0, -1), input, true);
  if (!before.ok) return null;
  const options = (before.node ? before.node.children ?? [] : roots).filter((item) => usable(item, dev, s));
  if (!options.some((item) => item.param?.type === "iface")) return null;
  return ifaceNumberRows(dev, last.text);
}

/** When the cursor is inside (or right before) a LINE parameter with its own help: that help, and the words so far. */
function lineInside(dev: Device, s: IosSession, result: Extract<WalkResult, { ok: true }>, options: Node[], partial: boolean) {
  const node = result.node;
  if (node?.param?.type === "line") {
    if (!node.lineHelp) return null;
    // The LINE soaks up the rest of the input, so a half-typed last word is in it: leave that out.
    const words = (result.args[result.args.length - 1] ?? "").split(/\s+/).filter(Boolean);
    if (partial) words.pop();
    return { help: node.lineHelp(dev, s, result.args.slice(0, -1), words), words };
  }
  const child = options.length === 1 && options[0].param?.type === "line" ? options[0] : null;
  if (!child?.lineHelp) return null;
  return { help: child.lineHelp(dev, s, result.args, []), words: [] as string[] };
}

function format(rows: [string, string][]) {
  const width = Math.max(...rows.map(([label]) => label.length));
  return rows.map(([label, help]) => `  ${label.padEnd(width)}  ${help}`.trimEnd());
}

export function contextHelp(dev: Device, s: IosSession, roots: Node[], input: string, offset = 0): string[] {
  const trailingSpace = input === "" || /\s$/.test(input);
  const tokens = tokenize(input);
  const complete = trailingSpace ? tokens : tokens.slice(0, -1);
  const partial = trailingSpace ? null : tokens[tokens.length - 1].text.toLowerCase();

  const result = walk(dev, s, roots, complete, input, true);
  if (!result.ok) {
    // "interface vlan ?", "interface gigabitethernet ?": the type is typed, its number isn't yet.
    const numbers = trailingSpace ? ifaceNumberHelp(dev, s, roots, complete, input) : null;
    if (numbers) return format(numbers);
    if (result.kind === "ambiguous") return [`% Ambiguous command: "${input.trim()}"`];
    if (result.kind === "unknown") return ["% Unrecognized command"];
    return [`${" ".repeat(offset + result.pos)}^`, "% Invalid input detected at '^' marker.", ""];
  }

  const node = result.node;
  const options = (node ? node.children ?? [] : roots).filter((item) => usable(item, dev, s));

  // Inside a structured LINE (an ACL entry): help for the next word, like real IOS.
  const structured = lineInside(dev, s, result, options, partial !== null);
  if (structured) {
    const { help, words } = structured;
    if ("bad" in help) {
      const token = complete[complete.length - words.length + help.bad];
      return [`${" ".repeat(offset + (token?.start ?? 0))}^`, "% Invalid input detected at '^' marker.", ""];
    }
    if (partial !== null) {
      const matches = help.rows
        .map(([label]) => label)
        .filter((label) => (/^[a-z][\w-]*$/.test(label) ? label.toLowerCase().startsWith(partial) : /^[\d.]+$/.test(partial) && /A\.B\.C\.D|<\d/.test(label)));
      return matches.length ? [matches.join("  ")] : ["% Unrecognized command"];
    }
    const rows = [...help.rows];
    if (help.cr) rows.push(["<cr>", ""]);
    return rows.length ? format(rows) : ["  <cr>"];
  }
  if (node?.param?.type === "line") return ["  LINE    <cr>"];

  if (partial !== null) {
    const words: string[] = [];
    for (const item of options) {
      if (item.kw && item.kw.toLowerCase().startsWith(partial)) words.push(item.kw);
      if (item.param?.type === "iface") {
        for (const type of ifaceTypes(dev)) {
          if (type.name.toLowerCase().startsWith(partial)) words.push(type.name);
        }
      }
    }
    if (!words.length) return ["% Unrecognized command"];
    return [[...new Set(words)].sort().join("  ")];
  }

  const rows: [string, string][] = [];
  for (const item of options) {
    if (item.helpRows) rows.push(...item.helpRows);
    else if (item.kw) rows.push([item.kw, item.help]);
    else if (item.param?.type === "iface") {
      for (const type of ifaceTypes(dev)) rows.push([type.name, type.help]);
    } else if (item.param) rows.push([paramLabel(item.param), item.help]);
  }
  rows.sort((a, b) => {
    const aParam = /^[A-Z<]/.test(a[0]) && !/[a-z]/.test(a[0]);
    const bParam = /^[A-Z<]/.test(b[0]) && !/[a-z]/.test(b[0]);
    if (aParam !== bParam) return aParam ? -1 : 1;
    return a[0].localeCompare(b[0]);
  });
  if (node && runnable(result)) rows.push(["<cr>", ""]);
  if (!rows.length) return ["  <cr>"];
  return format(rows);
}

/* ---------- Tab completion ---------- */

export function tabComplete(dev: Device, s: IosSession, roots: Node[], input: string): string {
  if (!input || /\s$/.test(input)) return input;
  const tokens = tokenize(input);
  const last = tokens[tokens.length - 1];
  const result = walk(dev, s, roots, tokens.slice(0, -1), input, true);
  if (!result.ok) return input;

  const options = (result.node ? result.node.children ?? [] : roots).filter((item) => usable(item, dev, s));
  const lower = last.text.toLowerCase();

  // Inside an ACL entry: complete its keywords (any, host, eq, established, log …).
  const structured = lineInside(dev, s, result, options, true);
  if (structured) {
    if ("bad" in structured.help) return input;
    const words = structured.help.rows.map(([label]) => label).filter((label) => /^[a-z][\w-]*$/.test(label) && label.toLowerCase().startsWith(lower));
    const exactWord = words.find((word) => word.toLowerCase() === lower);
    return words.length === 1 || exactWord ? input.slice(0, last.start) + (exactWord ?? words[0]) + " " : input;
  }

  const keywords = options.filter((item) => item.kw?.toLowerCase().startsWith(lower)).map((item) => item.kw!);
  const exact = keywords.find((word) => word.toLowerCase() === lower);

  if (keywords.length === 1 || exact) {
    return input.slice(0, last.start) + (exact ?? keywords[0]) + " ";
  }

  if (!keywords.length && options.some((item) => item.param?.type === "iface")) {
    const letters = last.text.match(/^([a-z-]+)([\d/.]*)$/i);
    if (letters) {
      const types = ifaceTypes(dev).filter((type) => type.name.toLowerCase().startsWith(letters[1].toLowerCase()));
      if (types.length === 1) return input.slice(0, last.start) + types[0].name + letters[2];
    }
  }

  return input;
}

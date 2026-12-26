import { isIp } from "../util";

/**
 * "?" help inside an access-list entry ("access-list 10 deny ?", "deny tcp host 10.1.1.1 ?" …),
 * worded like real IOS. The entry itself is still parsed by parseEntry (lib/netsim/acl.ts); this
 * only answers what may come next after the words typed so far.
 */
export type HelpRow = [label: string, help: string];
export type LineHelp = { rows: HelpRow[]; cr: boolean } | { bad: number };

const LOG: HelpRow = ["log", "Log matches against this entry"];

const PORT_HELP: Record<string, { help: string; tcp?: true; udp?: true }> = {
  bootpc: { help: "Bootstrap Protocol (BOOTP) client (68)", udp: true },
  bootps: { help: "Bootstrap Protocol (BOOTP) server (67)", udp: true },
  domain: { help: "Domain Name Service (53)", tcp: true, udp: true },
  ftp: { help: "File Transfer Protocol (21)", tcp: true },
  https: { help: "Secure Hypertext Transfer Protocol (443)", tcp: true },
  ntp: { help: "Network Time Protocol (123)", udp: true },
  pop3: { help: "Post Office Protocol v3 (110)", tcp: true },
  smtp: { help: "Simple Mail Transport Protocol (25)", tcp: true },
  snmp: { help: "Simple Network Management Protocol (161)", udp: true },
  ssh: { help: "Secure Shell (22)", tcp: true },
  syslog: { help: "Syslog (514)", udp: true },
  telnet: { help: "Telnet (23)", tcp: true },
  tftp: { help: "Trivial File Transfer Protocol (69)", udp: true },
  www: { help: "World Wide Web (HTTP, 80)", tcp: true },
};

const PORT_OPS: HelpRow[] = [
  ["eq", "Match only packets on a given port number"],
  ["gt", "Match only packets with a greater port number"],
  ["lt", "Match only packets with a lower port number"],
  ["neq", "Match only packets not on a given port number"],
  ["range", "Match only packets in the range of port numbers"],
];

const isPort = (word: string) => (/^\d+$/.test(word) ? Number(word) <= 65535 : word.toLowerCase() in PORT_HELP);

function portRows(proto: string, label: string): HelpRow[] {
  const names = Object.entries(PORT_HELP)
    .filter(([, port]) => (proto === "tcp" ? port.tcp : port.udp))
    .map(([name, port]): HelpRow => [name, port.help]);
  return [["<0-65535>", label], ...names];
}

/** Help for a standard (1-99, 1300-1999) or extended (100-199, 2000-2699) entry. */
export function aclHelp(kind: "standard" | "extended", typed: string[]): LineHelp {
  const words = typed.map((word) => word.toLowerCase());
  return kind === "standard" ? standard(words) : extended(words);
}

function standard(words: string[]): LineHelp {
  // [address] [wildcard] [log]
  let i = 0;
  const at = () => words[i];
  if (at() === undefined)
    return {
      rows: [
        ["Hostname or A.B.C.D", "Address to match"],
        ["any", "Any source host"],
        ["host", "A single host address"],
      ],
      cr: false,
    };
  if (at() === "any") i++;
  else if (at() === "host") {
    i++;
    if (at() === undefined) return { rows: [["Hostname or A.B.C.D", "Host address"]], cr: false };
    if (!isIp(at())) return { bad: i };
    i++;
  } else if (isIp(at())) {
    i++;
    if (at() === undefined) return { rows: [["A.B.C.D", "Wildcard bits"], LOG], cr: true };
    if (isIp(at())) i++;
  } else return { bad: i };
  if (at() === undefined) return { rows: [LOG], cr: true };
  if (at() !== "log") return { bad: i };
  i++;
  return at() === undefined ? { rows: [], cr: true } : { bad: i };
}

/** An address: "any" | "host A.B.C.D" | "A.B.C.D wildcard". Returns help rows while it's incomplete. */
function address(words: string[], i: number, role: "Source" | "Destination"): { next: number } | LineHelp {
  const word = words[i];
  if (word === undefined)
    return {
      rows: [
        ["A.B.C.D", `${role} address`],
        ["any", `Any ${role.toLowerCase()} host`],
        ["host", `A single ${role.toLowerCase()} host`],
      ],
      cr: false,
    };
  if (word === "any") return { next: i + 1 };
  if (word === "host") {
    if (words[i + 1] === undefined) return { rows: [["A.B.C.D", `${role} address`]], cr: false };
    return isIp(words[i + 1]) ? { next: i + 2 } : { bad: i + 1 };
  }
  if (!isIp(word)) return { bad: i };
  if (words[i + 1] === undefined) return { rows: [["A.B.C.D", `${role} wildcard bits`]], cr: false };
  return isIp(words[i + 1]) ? { next: i + 2 } : { bad: i + 1 };
}

/** An optional port test (eq/gt/lt/neq N, range A B). */
function port(words: string[], i: number, proto: string): { next: number } | LineHelp | null {
  const op = words[i];
  if (!op || !["eq", "gt", "lt", "neq", "range"].includes(op)) return null;
  if (proto !== "tcp" && proto !== "udp") return { bad: i };
  if (words[i + 1] === undefined) return { rows: portRows(proto, "Port number"), cr: false };
  if (!isPort(words[i + 1])) return { bad: i + 1 };
  if (op !== "range") return { next: i + 2 };
  if (words[i + 2] === undefined) return { rows: portRows(proto, "Port number"), cr: false };
  return isPort(words[i + 2]) ? { next: i + 3 } : { bad: i + 2 };
}

const done = (step: unknown): step is LineHelp => typeof step === "object" && step !== null && ("rows" in step || "bad" in step);

function extended(words: string[]): LineHelp {
  const proto = words[0];
  if (proto === undefined)
    return {
      rows: [
        ["icmp", "Internet Control Message Protocol"],
        ["ip", "Any Internet Protocol"],
        ["tcp", "Transmission Control Protocol"],
        ["udp", "User Datagram Protocol"],
      ],
      cr: false,
    };
  if (!["icmp", "ip", "tcp", "udp"].includes(proto)) return { bad: 0 };
  const ports = proto === "tcp" || proto === "udp";

  const src = address(words, 1, "Source");
  if (done(src)) return src;
  let i = src.next;

  if (ports) {
    if (words[i] === undefined) {
      const dstRows = address(words, i, "Destination") as { rows: HelpRow[] };
      return { rows: [...dstRows.rows, ...PORT_OPS].sort(byLabel), cr: false };
    }
    const srcPort = port(words, i, proto);
    if (done(srcPort)) return srcPort;
    if (srcPort) i = srcPort.next;
  }

  const dst = address(words, i, "Destination");
  if (done(dst)) return dst;
  i = dst.next;

  const tail: HelpRow[] = [];
  if (ports) {
    const dstPort = port(words, i, proto);
    if (done(dstPort)) return dstPort;
    if (dstPort) i = dstPort.next;
    else tail.push(...PORT_OPS);
  }
  if (proto === "tcp") {
    if (words[i] === "established") i++;
    else tail.push(["established", "Match established connections"]);
  }
  if (proto === "icmp") {
    if (["echo", "echo-reply", "unreachable"].includes(words[i])) i++;
    else tail.push(["echo", "Echo (ping)"], ["echo-reply", "Echo reply"], ["unreachable", "All unreachables"]);
  }
  if (words[i] === undefined) return { rows: [...tail, LOG].sort(byLabel), cr: true };
  if (words[i] !== "log") return { bad: i };
  i++;
  return words[i] === undefined ? { rows: [], cr: true } : { bad: i };
}

const byLabel = (a: HelpRow, b: HelpRow) => a[0].localeCompare(b[0]);

import { domainQuestionData, type DomainDiagram } from "./domains";

export type FieldKind = "ipv4" | "int" | "prefix" | "ipv6" | "ipv6exact" | "hex" | "choice";

export interface Field {
  label: string;
  kind: FieldKind;
  answer: string;
  choices?: string[];
  placeholder?: string;
  /** Show the label as a prominent monospace value (the thing being classified, such as an address). */
  mono?: boolean;
}

export interface Question {
  topic: "subnetting" | "ipv6" | "domains";
  title: string;
  prompt: string;
  /** A topology to read the answer from (collision and broadcast domain questions). */
  diagram?: DomainDiagram;
  /** Command output to read the answer from, shown as a terminal exhibit. */
  exhibit?: string;
  fields: Field[];
  explanation: string[];
}

/* ---------- helpers ---------- */

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = <T,>(items: T[]) => items[rand(0, items.length - 1)];

const toInt = (ip: string) => ip.split(".").reduce((total, octet) => total * 256 + Number(octet), 0) >>> 0;
const toIp = (value: number) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join(".");
const maskOf = (prefix: number) => (prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0);
const binary = (value: number) => (value >>> 0).toString(2).padStart(8, "0");

function randomHost(prefix: number) {
  const first = pick([10, 172, 192]);
  const second = first === 10 ? rand(0, 255) : first === 172 ? rand(16, 31) : 168;
  let value = toInt(`${first}.${second}.${rand(0, 255)}.${rand(0, 255)}`);
  const mask = maskOf(prefix);
  const network = (value & mask) >>> 0;
  const size = 2 ** (32 - prefix);
  if (size > 2) value = network + rand(1, size - 2);
  return toIp(value >>> 0);
}

/** The octet where the mask stops being 255 and its block size, for explanations. */
function interesting(prefix: number) {
  const octet = Math.min(3, Math.floor(prefix / 8));
  const maskOctet = (maskOf(prefix) >>> (24 - octet * 8)) & 255;
  return { octet: octet + 1, block: 256 - maskOctet, maskOctet };
}

/* ---------- IPv4 questions ---------- */

function subnetFacts(): Question {
  const prefix = rand(17, 30);
  const ip = randomHost(prefix);
  const mask = maskOf(prefix);
  const network = (toInt(ip) & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const hosts = 2 ** (32 - prefix) - 2;
  const { octet, block, maskOctet } = interesting(prefix);
  return {
    topic: "subnetting",
    title: "Subnet facts",
    prompt: `For the host ${ip}/${prefix}, find the subnet details.`,
    fields: [
      { label: "Network address", kind: "ipv4", answer: toIp(network) },
      { label: "Broadcast address", kind: "ipv4", answer: toIp(broadcast) },
      { label: "First usable host", kind: "ipv4", answer: toIp(network + 1) },
      { label: "Last usable host", kind: "ipv4", answer: toIp(broadcast - 1) },
      { label: "Usable hosts", kind: "int", answer: String(hosts) },
    ],
    explanation: [
      `/${prefix} = ${toIp(mask)}. The interesting octet is octet ${octet} (mask ${maskOctet}), so the block size is 256 − ${maskOctet} = ${block}.`,
      `Subnets in octet ${octet} start at multiples of ${block}; ${ip} falls in the one starting at ${toIp(network)}.`,
      `Broadcast is one less than the next subnet: ${toIp(broadcast)}. Usable hosts = 2^${32 - prefix} − 2 = ${hosts}.`,
    ],
  };
}

function maskConversion(): Question {
  const prefix = rand(8, 30);
  const mask = maskOf(prefix);
  const wildcard = ~mask >>> 0;
  return {
    topic: "subnetting",
    title: "Prefix, mask and wildcard",
    prompt: `Convert /${prefix} to a dotted-decimal subnet mask and an ACL/OSPF wildcard mask.`,
    fields: [
      { label: "Subnet mask", kind: "ipv4", answer: toIp(mask) },
      { label: "Wildcard mask", kind: "ipv4", answer: toIp(wildcard) },
    ],
    explanation: [
      `/${prefix} means ${prefix} ones followed by ${32 - prefix} zeros: ${[24, 16, 8, 0].map((shift) => binary((mask >>> shift) & 255)).join(".")}.`,
      `Mask = ${toIp(mask)}. The wildcard is 255.255.255.255 − mask = ${toIp(wildcard)}.`,
    ],
  };
}

function hostsNeeded(): Question {
  const needed = rand(3, 2000);
  let bits = 2;
  while (2 ** bits - 2 < needed) bits++;
  const prefix = 32 - bits;
  return {
    topic: "subnetting",
    title: "Size a subnet",
    prompt: `A LAN needs ${needed} usable host addresses. What is the smallest subnet that fits?`,
    fields: [
      { label: "Prefix length", kind: "prefix", answer: String(prefix), placeholder: "/24" },
      { label: "Subnet mask", kind: "ipv4", answer: toIp(maskOf(prefix)) },
      { label: "Usable hosts it provides", kind: "int", answer: String(2 ** bits - 2) },
    ],
    explanation: [
      `Find the smallest h where 2^h − 2 ≥ ${needed}: 2^${bits - 1} − 2 = ${2 ** (bits - 1) - 2} is too small, 2^${bits} − 2 = ${2 ** bits - 2} fits.`,
      `${bits} host bits leaves a /${32 - bits} prefix = ${toIp(maskOf(prefix))}.`,
    ],
  };
}

function sameSubnet(): Question {
  const prefix = rand(18, 29);
  const a = randomHost(prefix);
  const mask = maskOf(prefix);
  const network = (toInt(a) & mask) >>> 0;
  const size = 2 ** (32 - prefix);
  const same = Math.random() < 0.5;
  const offset = same ? rand(1, size - 2) : pick([size + rand(1, size - 2), -size + rand(1, size - 2)]);
  const b = toIp((network + offset) >>> 0);
  const answer = ((toInt(b) & mask) >>> 0) === network ? "Yes" : "No";
  return {
    topic: "subnetting",
    title: "Same subnet?",
    prompt: `With a /${prefix} mask, are ${a} and ${b} in the same subnet?`,
    fields: [{ label: "Same subnet", kind: "choice", answer, choices: ["Yes", "No"] }],
    explanation: [
      `${a}/${prefix} is in ${toIp(network)}/${prefix}; ${b}/${prefix} is in ${toIp((toInt(b) & mask) >>> 0)}/${prefix}.`,
      answer === "Yes" ? "Both share the same network address, so they are in the same subnet." : "The network addresses differ, so a router is needed between them.",
    ],
  };
}

function borrowBits(): Question {
  const base = pick([8, 16, 24]);
  const prefix = rand(base + 1, Math.min(base + 8, 30));
  const network = base === 8 ? "10.0.0.0" : base === 16 ? `172.${rand(16, 31)}.0.0` : `192.168.${rand(0, 255)}.0`;
  const borrowed = prefix - base;
  return {
    topic: "subnetting",
    title: "Borrowing bits",
    prompt: `You split ${network}/${base} into /${prefix} subnets. How many subnets do you get, and how many usable hosts does each have?`,
    fields: [
      { label: "Number of subnets", kind: "int", answer: String(2 ** borrowed) },
      { label: "Usable hosts per subnet", kind: "int", answer: String(2 ** (32 - prefix) - 2) },
    ],
    explanation: [
      `Going from /${base} to /${prefix} borrows ${borrowed} bits: 2^${borrowed} = ${2 ** borrowed} subnets.`,
      `${32 - prefix} host bits remain: 2^${32 - prefix} − 2 = ${2 ** (32 - prefix) - 2} usable hosts each.`,
    ],
  };
}

/** The Nth subnet when a network is split into equal subnets: the exam's "which is the 5th subnet?" */
function nthSubnet(): Question {
  const base = pick([16, 24]);
  const prefix = base === 16 ? rand(18, 24) : rand(26, 29);
  const network = base === 16 ? toInt(`172.${rand(16, 31)}.0.0`) : toInt(`192.168.${rand(0, 255)}.0`);
  const size = 2 ** (32 - prefix);
  const count = 2 ** (prefix - base);
  const n = rand(2, Math.min(count, 12));
  const start = network + (n - 1) * size;
  const { octet, block } = interesting(prefix);
  return {
    topic: "subnetting",
    title: "Find the Nth subnet",
    prompt: `${toIp(network)}/${base} is split into /${prefix} subnets. Counting the first subnet as number 1, what is subnet number ${n}?`,
    fields: [
      { label: "Network address", kind: "ipv4", answer: toIp(start) },
      { label: "Broadcast address", kind: "ipv4", answer: toIp(start + size - 1) },
    ],
    explanation: [
      `/${prefix} gives a block size of ${block} in octet ${octet}, so the subnets go up in steps of ${block}.`,
      `Subnet 1 starts at ${toIp(network)}; subnet ${n} starts ${n - 1} × ${block} = ${(n - 1) * block} further on: ${toIp(start)}.`,
      `Its broadcast is one less than the next subnet: ${toIp(start + size - 1)}.`,
    ],
  };
}

/** The smallest summary route that covers a run of consecutive networks. */
function summaryRoute(): Question {
  const small = pick([24, 24, 26]);
  // /26s are summarized inside one /24, so at most four of them.
  const count = small === 26 ? pick([2, 4]) : pick([2, 4, 8]);
  const smallSize = 2 ** (32 - small);
  const prefix = small - Math.log2(count);
  const block = 2 ** (32 - prefix);
  const base = small === 24 ? toInt(`10.${rand(0, 255)}.0.0`) + rand(0, 256 / count - 1) * block : toInt(`172.${rand(16, 31)}.${rand(0, 255)}.0`) + rand(0, 4 / count - 1) * block;
  const networks = Array.from({ length: count }, (_, index) => `${toIp(base + index * smallSize)}/${small}`);
  return {
    topic: "subnetting",
    title: "Summarize routes",
    prompt: `Which single summary route exactly covers ${networks.join(", ")}?`,
    fields: [
      { label: "Summary network", kind: "ipv4", answer: toIp(base) },
      { label: "Prefix length", kind: "prefix", answer: String(prefix), placeholder: "/22" },
    ],
    explanation: [
      `${count} networks of /${small} make a block ${Math.log2(count)} bit${count === 2 ? "" : "s"} shorter: /${small} − ${Math.log2(count)} = /${prefix}.`,
      `The first network, ${toIp(base)}, is a multiple of the /${prefix} block size, so it is the summary's network address.`,
      `${toIp(base)}/${prefix} runs to ${toIp(base + block - 1)}, exactly covering ${count === 2 ? "both networks" : `all ${count} networks`}.`,
    ],
  };
}

/** VLSM: fit three LANs into one /24, largest first, each in the smallest subnet that fits. */
function vlsm(): Question {
  const prefixes = [rand(25, 26), rand(26, 27), rand(27, 30)].sort((a, b) => a - b);
  const names = ["Sales", "Office", "Servers", "Lab", "Guests", "Voice"].sort(() => Math.random() - 0.5).slice(0, 3);
  // Host counts that need exactly these prefixes, largest LAN first.
  const hosts = prefixes
    .map((prefix) => {
      const most = 2 ** (32 - prefix) - 2;
      const least = prefix === 30 ? 2 : 2 ** (31 - prefix) - 1;
      return rand(least, most);
    })
    .sort((a, b) => b - a);
  const base = toInt(`192.168.${rand(0, 255)}.0`);
  let next = base;
  const plan = prefixes.map((prefix) => {
    const network = next;
    next += 2 ** (32 - prefix);
    return { network, prefix };
  });
  return {
    topic: "subnetting",
    title: "VLSM",
    prompt: `Using ${toIp(base)}/24, give each LAN the smallest subnet that fits, assigning the largest LAN first from the start of the block: ${names[0]} needs ${hosts[0]} hosts, ${names[1]} ${hosts[1]} hosts and ${names[2]} ${hosts[2]} hosts.`,
    fields: plan.flatMap(({ network, prefix }, index) => [
      { label: `${names[index]} network address`, kind: "ipv4" as const, answer: toIp(network) },
      { label: `${names[index]} prefix length`, kind: "prefix" as const, answer: String(prefix), placeholder: "/26" },
    ]),
    explanation: plan.map(
      ({ network, prefix }, index) =>
        `${names[index]}: ${hosts[index]} hosts need ${32 - prefix} host bits (2^${32 - prefix} − 2 = ${2 ** (32 - prefix) - 2}), so /${prefix}, starting at ${toIp(network)}${index < 2 ? `; the next free address is ${toIp(network + 2 ** (32 - prefix))}` : ""}.`
    ),
  };
}

/* ---------- IPv6 ---------- */

export function expand6(address: string): string[] | null {
  const value = address.trim().toLowerCase().replace(/^\[|\]$/g, "").split("/")[0];
  if (!/^[0-9a-f:]+$/.test(value) || (value.match(/::/g) ?? []).length > 1) return null;
  const [head, tail] = value.includes("::") ? value.split("::") : [value, undefined];
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  if (tail === undefined && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (missing < (tail === undefined ? 0 : 1)) return null;
  const groups = [...left, ...Array(tail === undefined ? 0 : missing).fill("0"), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => group.padStart(4, "0"));
}

/** RFC 5952 canonical form: lowercase, no leading zeros, longest zero run (2+) replaced by ::. */
export function compress6(groups: string[]): string {
  const short = groups.map((group) => group.replace(/^0+(?=.)/, ""));
  let bestStart = -1;
  let bestLength = 0;
  for (let index = 0; index < 8; ) {
    if (short[index] !== "0") {
      index++;
      continue;
    }
    let end = index;
    while (end < 8 && short[end] === "0") end++;
    if (end - index > bestLength) {
      bestStart = index;
      bestLength = end - index;
    }
    index = end;
  }
  if (bestLength < 2) return short.join(":");
  return `${short.slice(0, bestStart).join(":")}::${short.slice(bestStart + bestLength).join(":")}`;
}

const hex = (bits: number) => rand(0, 2 ** bits - 1).toString(16).padStart(bits / 4, "0");

function randomMac() {
  const first = (rand(0, 63) * 4).toString(16).padStart(2, "0");
  return [first, hex(8), hex(8), hex(8), hex(8), hex(8)];
}

function eui64(mac: string[]) {
  const flipped = (parseInt(mac[0], 16) ^ 0x02).toString(16).padStart(2, "0");
  const bytes = [flipped, mac[1], mac[2], "ff", "fe", mac[3], mac[4], mac[5]];
  return [bytes[0] + bytes[1], bytes[2] + bytes[3], bytes[4] + bytes[5], bytes[6] + bytes[7]];
}

const macText = (mac: string[]) => pick([mac.join(":"), mac.join("-").toUpperCase(), `${mac[0]}${mac[1]}.${mac[2]}${mac[3]}.${mac[4]}${mac[5]}`]);

function slaac(): Question {
  const mac = randomMac();
  const id = eui64(mac);
  const prefix = ["2001", "0db8", hex(16), hex(16)];
  const full = [...prefix, ...id];
  const firstByte = parseInt(mac[0], 16);
  return {
    topic: "ipv6",
    title: "EUI-64 / SLAAC",
    prompt: `A router advertises the prefix ${compress6([...prefix, "0", "0", "0", "0"])}/64. The interface MAC is ${macText(mac)}. Using EUI-64, what is the interface ID and the SLAAC address?`,
    fields: [
      { label: "Interface ID (last 64 bits)", kind: "hex", answer: id.map((group) => group.replace(/^0+(?=.)/, "")).join(":"), placeholder: "xxxx:xxff:fexx:xxxx" },
      { label: "Full SLAAC address", kind: "ipv6", answer: compress6(full) },
    ],
    explanation: [
      `Split the MAC in half and insert FFFE: ${mac.slice(0, 3).join("")} | fffe | ${mac.slice(3).join("")}.`,
      `Flip the 7th bit (U/L) of the first byte: ${mac[0]} = ${binary(firstByte)} → ${binary(firstByte ^ 2)} = ${(firstByte ^ 2).toString(16).padStart(2, "0")}.`,
      `Interface ID = ${id.join(":")}; with the /64 prefix: ${compress6(full)}.`,
    ],
  };
}

function linkLocal(): Question {
  const mac = randomMac();
  const id = eui64(mac);
  const full = ["fe80", "0000", "0000", "0000", ...id];
  return {
    topic: "ipv6",
    title: "Link-local address",
    prompt: `A Cisco interface with MAC ${macText(mac)} builds its link-local address with EUI-64. What is it?`,
    fields: [{ label: "Link-local address", kind: "ipv6", answer: compress6(full) }],
    explanation: [
      "Link-local addresses use the prefix FE80::/64.",
      `EUI-64: insert FFFE in the middle of the MAC and flip the 7th bit → ${id.join(":")}.`,
      `Result: ${compress6(full)}.`,
    ],
  };
}

function randomGroups() {
  const groups = Array.from({ length: 8 }, () => (Math.random() < 0.4 ? "0000" : hex(16)));
  const run = rand(2, 4);
  const start = rand(1, 8 - run);
  for (let index = start; index < start + run; index++) groups[index] = "0000";
  groups[0] = pick(["2001", "2001", "fe80", "fd00", "2a02"]);
  if (groups[0] === "2001") groups[1] = "0db8";
  return groups;
}

function compressQ(): Question {
  const groups = randomGroups();
  return {
    topic: "ipv6",
    title: "Compress an IPv6 address",
    prompt: `Write ${groups.join(":")} in its shortest valid form.`,
    fields: [{ label: "Compressed address", kind: "ipv6exact", answer: compress6(groups) }],
    explanation: [
      "Drop the leading zeros in every group (0db8 → db8, 0000 → 0).",
      "Replace the single longest run of all-zero groups with :: (only once; if runs tie, use the first).",
      `Answer: ${compress6(groups)}.`,
    ],
  };
}

function expandQ(): Question {
  const groups = randomGroups();
  return {
    topic: "ipv6",
    title: "Expand an IPv6 address",
    prompt: `Write ${compress6(groups)} in full (all 8 groups, 4 hex digits each).`,
    fields: [{ label: "Full address", kind: "ipv6exact", answer: groups.join(":") }],
    explanation: [
      `Count the groups that are present, and :: stands for enough 0000 groups to make 8.`,
      "Pad every group back to 4 digits with leading zeros.",
      `Answer: ${groups.join(":")}.`,
    ],
  };
}

function typeQ(): Question {
  const kinds: [string, () => string, string][] = [
    ["Global unicast", () => `${pick(["2001", "2a02", "2600", "3fff"])}:${hex(16)}:${hex(16)}::${hex(16)}`, "Global unicast addresses fall in 2000::/3 (first hex digit 2 or 3)."],
    ["Link-local", () => `fe80::${hex(16)}:${hex(16)}`, "Link-local addresses are FE80::/10 and never leave the local link."],
    ["Unique local", () => `fd${hex(8)}:${hex(16)}:${hex(16)}::${hex(16)}`, "Unique local addresses are FC00::/7 (in practice FD00::/8), the IPv6 equivalent of private IPv4."],
    ["Multicast", () => pick(["ff02::1", "ff02::2", "ff02::5", "ff02::1:ff" + hex(8) + ":" + hex(16), "ff05::2"]), "Multicast addresses start with FF00::/8."],
    ["Loopback", () => "::1", "::1/128 is the IPv6 loopback address."],
  ];
  const [answer, make, why] = pick(kinds);
  return {
    topic: "ipv6",
    title: "Identify the address type",
    prompt: `What type of IPv6 address is ${make()}?`,
    fields: [{ label: "Address type", kind: "choice", answer, choices: kinds.map(([name]) => name) }],
    explanation: [why],
  };
}

/**
 * Read a routing table with overlapping routes from different protocols and pick the next hop
 * for a destination: the longest matching prefix wins, whatever the administrative distance.
 * Destinations often sit just outside the most specific route, the classic trap.
 */
function longestMatch(): Question {
  const first = pick([10, 172, 192]);
  const base = first === 10 ? `10.${rand(1, 250)}.0.0` : first === 172 ? `172.${rand(16, 31)}.0.0` : `192.168.${rand(0, 15) * 16}.0`;
  const baseInt = toInt(base);
  const prefixes = (first === 192 ? pick([[20, 24, 26, 28], [21, 24, 27, 29], [22, 25, 28, 30]]) : pick([[16, 20, 24, 28], [16, 22, 24, 27], [12, 16, 24, 26], [16, 19, 23, 28]])).filter(
    (p) => p >= (first === 192 ? 20 : first === 172 ? 16 : 8)
  );
  const protocols = [
    { code: "S", ad: 1, metric: () => 0, timer: false },
    { code: "D", ad: 90, metric: () => rand(28000, 3000000), timer: true },
    { code: "R", ad: 120, metric: () => rand(1, 15), timer: true },
    { code: "O", ad: 110, metric: () => rand(2, 200), timer: true },
  ].sort(() => Math.random() - 0.5);
  const transit = `192.168.${rand(100, 250)}.`;
  const routes = prefixes.map((prefix, index) => {
    const proto = protocols[index % protocols.length];
    const network = (baseInt & maskOf(prefix)) >>> 0;
    const hop = `${transit}${index + 1 + rand(0, 1) * 4}`;
    const iface = `Serial0/${index + 1}`;
    const timer = `00:${String(rand(0, 59)).padStart(2, "0")}:${String(rand(0, 59)).padStart(2, "0")}`;
    return { prefix, network, hop, line: `${proto.code} ${toIp(network)}/${prefix} [${proto.ad}/${proto.metric()}] via ${hop}${proto.timer ? `, ${timer}, ${iface}` : ""}`, code: proto.code };
  });
  // Pick the route that should win (often not the most specific), then a destination inside it
  // but outside every longer route.
  const sorted = [...routes].sort((a, b) => b.prefix - a.prefix);
  const winnerIndex = Math.random() < 0.3 ? 0 : rand(1, sorted.length - 1);
  const winner = sorted[winnerIndex];
  const longer = sorted.slice(0, winnerIndex);
  let destination = 0;
  for (let attempt = 0; attempt < 200; attempt++) {
    const size = 2 ** (32 - winner.prefix);
    // Prefer addresses just past the end of a longer route, where the trap is.
    const near = longer.length && Math.random() < 0.7 ? longer[rand(0, longer.length - 1)] : null;
    const candidate = near ? (near.network + 2 ** (32 - near.prefix) + rand(0, 20)) >>> 0 : (winner.network + rand(1, size - 2)) >>> 0;
    const inWinner = ((candidate & maskOf(winner.prefix)) >>> 0) === winner.network;
    const inLonger = longer.some((route) => ((candidate & maskOf(route.prefix)) >>> 0) === route.network);
    const host = (candidate & 255) !== 0 && (candidate & 255) !== 255;
    if (inWinner && !inLonger && host) {
      destination = candidate;
      break;
    }
  }
  if (!destination) return longestMatch();
  const range = (route: (typeof routes)[number]) => `${toIp(route.network)} to ${toIp((route.network + 2 ** (32 - route.prefix) - 1) >>> 0)}`;
  const hops = [...new Set(routes.map((route) => route.hop))];
  return {
    topic: "subnetting",
    title: "Longest prefix match",
    prompt: `You run show ip route on RouterA and see this partial output. RouterA receives a packet for ${toIp(destination)}. Which next hop does it use?`,
    exhibit: routes.map((route) => route.line).join("\n"),
    fields: [{ label: "Next-hop address", kind: "choice", answer: winner.hop, choices: hops.sort() }],
    explanation: [
      ...sorted.map((route) => {
        const matches = ((destination & maskOf(route.prefix)) >>> 0) === route.network;
        return `${toIp(route.network)}/${route.prefix} covers ${range(route)}: ${matches ? "matches" : "does not match"} ${toIp(destination)}.`;
      }),
      `The longest matching prefix is /${winner.prefix}, so the packet goes via ${winner.hop}. Administrative distance only matters between routes for the same prefix, so the [AD/metric] values don't change the answer.`,
    ],
  };
}

const ADDRESS_TYPES = ["Subnet address", "Host address", "Broadcast address"];

/**
 * Sort addresses (with prefixes) into subnet, host and broadcast addresses, as in the exam's
 * drag-and-drop questions. Hosts include the classic traps: .255 and .0 addresses that are
 * ordinary hosts because the prefix is shorter than /24.
 */
function addressType(): Question {
  const items: { text: string; type: string; why: string }[] = [];
  const seen = new Set<string>();
  const want = [0, 1, 2, rand(0, 2), rand(0, 2), 1].sort(() => Math.random() - 0.5);
  for (const type of want) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const prefix = pick([rand(19, 23), rand(24, 30), rand(21, 27)]);
      const base = toInt(randomHost(prefix));
      const mask = maskOf(prefix);
      const network = (base & mask) >>> 0;
      const broadcast = (network | (~mask >>> 0)) >>> 0;
      let value: number;
      if (type === 0) value = network;
      else if (type === 2) value = broadcast;
      else {
        // Half the hosts are the tricky kind: ending in .0 or .255 inside a bigger subnet.
        const tricks = prefix < 24 ? [network + 255, network + 256].filter((v) => v > network && v < broadcast) : [];
        value = tricks.length && Math.random() < 0.5 ? pick(tricks) : network + rand(1, Math.max(1, broadcast - network - 1));
        if (value <= network || value >= broadcast) continue;
      }
      const text = `${toIp(value >>> 0)}/${prefix}`;
      if (seen.has(text)) continue;
      seen.add(text);
      const { octet, block } = interesting(prefix);
      items.push({
        text,
        type: ADDRESS_TYPES[type],
        why: `${text}: block size ${block} in octet ${octet}, so the subnet is ${toIp(network)} to ${toIp(broadcast)}. ${
          type === 0 ? "It is the first address: the subnet address." : type === 2 ? "It is the last address: the broadcast address." : "It is neither the first nor the last: a host address."
        }`,
      });
      break;
    }
  }
  return {
    topic: "subnetting",
    title: "Subnet, host or broadcast?",
    prompt: "Place each address into the right category: subnet address, host address or broadcast address.",
    fields: items.map((item) => ({ label: item.text, kind: "choice", answer: item.type, choices: ADDRESS_TYPES, mono: true })),
    explanation: items.map((item) => item.why),
  };
}

/** Count the collision and broadcast domains in a generated topology. */
function domainsQuestion(withVlans: boolean): Question {
  const { diagram, answer } = domainQuestionData(withVlans);
  return {
    topic: "domains",
    title: "Count the domains",
    prompt: "How many collision domains and how many broadcast domains are in this network?",
    diagram,
    fields: [
      { label: "Collision domains", kind: "int", answer: String(answer.collision) },
      { label: "Broadcast domains", kind: "int", answer: String(answer.broadcast) },
    ],
    explanation: answer.explanation,
  };
}

const GENERATORS = {
  subnetting: [subnetFacts, subnetFacts, maskConversion, hostsNeeded, sameSubnet, borrowBits, nthSubnet, summaryRoute, vlsm, addressType, longestMatch],
  ipv6: [slaac, slaac, linkLocal, compressQ, expandQ, typeQ],
  domains: [() => domainsQuestion(true)],
};

/** Decimal to binary (8 bits) or binary to decimal for one octet. */
function binaryOctet(): Question {
  const value = pick([rand(1, 255), pick([128, 192, 224, 240, 248, 252, 254, 255]), rand(0, 63)]);
  const bits = binary(value);
  const places = [128, 64, 32, 16, 8, 4, 2, 1];
  const used = places.filter((_, index) => bits[index] === "1");
  const working = used.length ? `${used.join(" + ")} = ${value}` : "0";
  if (Math.random() < 0.5) {
    return {
      topic: "subnetting",
      title: "Decimal to binary",
      prompt: `Convert ${value} to an 8-bit binary number.`,
      fields: [{ label: "8-bit binary", kind: "int", answer: bits, placeholder: "e.g. 10101100" }],
      explanation: [`Place values: 128 64 32 16 8 4 2 1.`, `${working}, so the bits are ${bits}.`],
    };
  }
  return {
    topic: "subnetting",
    title: "Binary to decimal",
    prompt: `Convert ${bits} to decimal.`,
    fields: [{ label: "Decimal value", kind: "int", answer: String(value) }],
    explanation: [`Place values: 128 64 32 16 8 4 2 1.`, `Add the place values where the bit is 1: ${working}.`],
  };
}

/**
 * Named question types, so a lesson can embed a drill on one skill:
 * "[drill mask, subnet-facts 5]" in lesson content.
 */
export const DRILL_KINDS = {
  binary: binaryOctet,
  "subnet-facts": subnetFacts,
  mask: maskConversion,
  "hosts-needed": hostsNeeded,
  "same-subnet": sameSubnet,
  "borrow-bits": borrowBits,
  "nth-subnet": nthSubnet,
  summary: summaryRoute,
  vlsm,
  eui64: slaac,
  "link-local": linkLocal,
  compress: compressQ,
  expand: expandQ,
  "ipv6-type": typeQ,
  "address-type": addressType,
  "longest-match": longestMatch,
  /** Routers, switches and hubs only (before VLANs are taught). */
  "domains-basic": () => domainsQuestion(false),
  domains: () => domainsQuestion(true),
} as const;

export type DrillKind = keyof typeof DRILL_KINDS;

/** Groups usable in "[drill ...]" as shorthand for several kinds. */
const DRILL_GROUPS: Record<string, DrillKind[]> = {
  subnetting: ["subnet-facts", "subnet-facts", "mask", "hosts-needed", "same-subnet", "borrow-bits", "nth-subnet", "summary", "vlsm", "address-type", "longest-match"],
  ipv6: ["eui64", "eui64", "link-local", "compress", "expand", "ipv6-type"],
};

export const isDrillName = (name: string) => name in DRILL_KINDS || name in DRILL_GROUPS;

/** A random question from the given kinds or groups (unknown names are ignored). */
export function drillQuestion(names: string[]): Question {
  const pool = names.flatMap((name) => (name in DRILL_GROUPS ? DRILL_GROUPS[name] : name in DRILL_KINDS ? [name as DrillKind] : []));
  return DRILL_KINDS[pick(pool.length ? pool : (["subnet-facts"] as DrillKind[]))]();
}

export type DrillMode = "subnetting" | "ipv6" | "domains" | "mixed";

export function nextQuestion(mode: DrillMode): Question {
  const pool = mode === "mixed" ? [...GENERATORS.subnetting, ...GENERATORS.ipv6, ...GENERATORS.domains] : GENERATORS[mode];
  return pick(pool)();
}

/* ---------- answer checking ---------- */

export function isCorrect(field: Field, value: string) {
  const input = value.trim();
  switch (field.kind) {
    case "ipv4":
      return input.replace(/\s+/g, "") === field.answer;
    case "int":
      return input.replace(/[,\s]/g, "") === field.answer;
    case "prefix":
      return input.replace(/^\//, "") === field.answer;
    case "hex":
      return input.toLowerCase().split(":").map((group) => group.replace(/^0+(?=.)/, "")).join(":") === field.answer;
    case "ipv6": {
      const given = expand6(input);
      const expected = expand6(field.answer);
      return !!given && !!expected && given.join(":") === expected.join(":");
    }
    case "ipv6exact":
      return input.toLowerCase() === field.answer;
    case "choice":
      return input === field.answer;
  }
}

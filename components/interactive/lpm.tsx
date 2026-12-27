"use client";

import { useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { Feedback, MONO, PrimaryButton, SmallButton, Tip, ToolCard } from "./shell";

/**
 * "[interactive lpm]": longest prefix match at exam speed. A routing table full of
 * look-alike routes (often the same network number with different masks) and one
 * destination. Find the route the router uses with the whiteboard block sizes.
 */

type Route = { code: "S" | "O" | "D" | "C"; network: number; prefix: number; via: string; iface: string; ad: string };
type Puzzle = { destination: number; routes: Route[]; answer: number; style: "same" | "mixed" };

const ip = (n: number) => [24, 16, 8, 0].map((shift) => (n >>> shift) & 255).join(".");
const maskOf = (prefix: number) => (prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0);
const netOf = (address: number, prefix: number) => (address & maskOf(prefix)) >>> 0;
const contains = (route: Route, address: number) => netOf(address, route.prefix) === route.network;
/** The octet a prefix counts in (1–4) and its block size there. */
function boardFacts(prefix: number) {
  if (prefix === 0) return { octet: 0, block: 0 };
  const octet = Math.ceil(prefix / 8);
  return { octet, block: 2 ** (octet * 8 - prefix) };
}
const octetValue = (address: number, octet: number) => (address >>> ((4 - octet) * 8)) & 255;

/** Randomness only ever runs from button clicks, never during render. */
/** Clock for the per-question timer, read from click handlers only. */
const clock = () => performance.now();
const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const pick = <T,>(items: T[]) => items[rand(0, items.length - 1)];
function sample(from: number[], count: number) {
  const pool = [...from];
  const out: number[] = [];
  while (out.length < count && pool.length) out.push(pool.splice(rand(0, pool.length - 1), 1)[0]);
  return out;
}

const IFACES = ["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2", "Serial0/0/0", "Serial0/0/1", "GigabitEthernet0/3"];
const HOPS = ["10.0.12.2", "10.0.13.3", "10.0.14.4", "10.0.15.5", "10.0.16.6", "10.0.17.7"];

function dress(network: number, prefix: number, index: number): Route {
  const code = pick<Route["code"]>(["S", "O", "D", "O", "S"]);
  const ad = code === "S" ? "[1/0]" : code === "O" ? `[110/${rand(2, 40)}]` : `[90/${rand(28000, 160000)}]`;
  return { code, network, prefix, via: HOPS[index % HOPS.length], iface: IFACES[index % IFACES.length], ad };
}

/** Same network number, different masks: 172.16.32.0/19, /20, /24, /27 … */
function samePuzzle(): Puzzle {
  const first = pick([10, 172, 192]);
  const low = first === 192 ? rand(24, 25) : first === 10 ? rand(12, 20) : rand(16, 20);
  const edge = first === 192 ? rand(low + 1, 28) : rand(low + 1, 25); // routes up to /edge hold the destination, longer ones don't
  const base = first === 10 ? (10 << 24) | (rand(0, 255) << 16) : first === 172 ? (172 << 24) | ((16 + rand(0, 15)) << 16) : (192 << 24) | (168 << 16);
  const network = netOf(((base >>> 0) | (rand(0, 255) << 8)) >>> 0, low);
  const lowBits = 32 - (edge + 1);
  let destination = (network | (1 << lowBits) | rand(1, Math.max(1, 2 ** lowBits - 2))) >>> 0;
  // Keep the host part looking like a host (no .0 or .255 in the last octet).
  if (lowBits >= 8) destination = ((destination & ~255) | rand(1, 254)) >>> 0;
  const holding = [low, ...sample(range(low + 1, edge), rand(1, 2))];
  const missing = sample(range(edge + 1, 30), rand(1, 2));
  const prefixes = [...new Set([...holding, ...missing])];
  const routes = shuffle(prefixes.map((prefix, i) => dress(network, prefix, i)));
  return finish({ destination, routes, style: "same" });
}

/** Look-alike networks: routes that hold the destination plus near misses next door. */
function mixedPuzzle(): Puzzle {
  const first = pick([10, 172, 192]);
  const destination = (first === 10 ? (10 << 24) | (rand(0, 255) << 16) | (rand(0, 255) << 8) | rand(1, 254) : first === 172 ? (172 << 24) | ((16 + rand(0, 15)) << 16) | (rand(0, 255) << 8) | rand(1, 254) : (192 << 24) | (168 << 16) | (rand(0, 255) << 8) | rand(1, 254)) >>> 0;
  const classful = first === 10 ? 8 : first === 172 ? 16 : 24;
  const answer = first === 192 ? rand(25, 29) : rand(19, 28);
  const holding = [answer, ...sample(range(Math.max(classful, answer - 12), answer - 1), rand(1, 2))];
  const longer = sample(range(answer + 1, 30), rand(1, 2));
  const routes: Route[] = holding.map((prefix, i) => dress(netOf(destination, prefix), prefix, i));
  // A near miss: the block right next door, one prefix longer than the answer or more.
  longer.forEach((prefix, i) => {
    const block = 2 ** (32 - prefix);
    const own = netOf(destination, prefix);
    const up = (own + block) >>> 0;
    const down = (own - block) >>> 0;
    const inside = (address: number) => netOf(address, classful) === netOf(destination, classful);
    const neighbour = inside(up) && (rand(0, 1) || !inside(down)) ? up : down;
    routes.push(dress(neighbour, prefix, holding.length + i));
  });
  if (rand(0, 1)) routes.push({ code: "S", network: 0, prefix: 0, via: "203.0.113.1", iface: "GigabitEthernet0/3", ad: "[1/0]" });
  return finish({ destination, routes: shuffle(routes), style: "mixed" });
}

function finish(puzzle: Omit<Puzzle, "answer">): Puzzle {
  let answer = -1;
  puzzle.routes.forEach((route, index) => {
    if (contains(route, puzzle.destination) && (answer < 0 || route.prefix > puzzle.routes[answer].prefix)) answer = index;
  });
  return { ...puzzle, answer };
}

function range(from: number, to: number) {
  const out: number[] = [];
  for (let n = from; n <= to; n++) out.push(n);
  return out;
}

function shuffle<T>(items: T[]) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rand(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The fixed worked example the tool opens on (no randomness on the server). */
const EXAMPLE: Puzzle = finish({
  destination: (172 << 24) | (16 << 16) | (47 << 8) | 9,
  style: "same",
  routes: [
    { code: "O", network: ((172 << 24) | (16 << 16) | (32 << 8)) >>> 0, prefix: 19, via: "10.0.12.2", iface: "GigabitEthernet0/0", ad: "[110/3]" },
    { code: "S", network: ((172 << 24) | (16 << 16) | (32 << 8)) >>> 0, prefix: 24, via: "10.0.13.3", iface: "GigabitEthernet0/1", ad: "[1/0]" },
    { code: "D", network: ((172 << 24) | (16 << 16) | (32 << 8)) >>> 0, prefix: 20, via: "10.0.14.4", iface: "Serial0/0/0", ad: "[90/30720]" },
    { code: "O", network: ((172 << 24) | (16 << 16)) >>> 0, prefix: 16, via: "10.0.15.5", iface: "Serial0/0/1", ad: "[110/20]" },
    { code: "S", network: ((172 << 24) | (16 << 16) | (32 << 8)) >>> 0, prefix: 27, via: "10.0.16.6", iface: "GigabitEthernet0/2", ad: "[1/0]" },
  ],
});

const CODE_NAMES: Record<Route["code"], string> = { S: "S", O: "O", D: "D", C: "C" };

/** One line of the walkthrough: what the board says about this route. */
function reasoning(route: Route, destination: number) {
  if (route.prefix === 0) return { text: "/0 fits every address, but it's only used if nothing else fits", hit: true };
  const { octet, block } = boardFacts(route.prefix);
  const start = octetValue(route.network, octet);
  const value = octetValue(destination, octet);
  const end = start + block - 1;
  // Earlier octets must match too.
  const earlierMatch = octet <= 1 || netOf(destination, (octet - 1) * 8) === netOf(route.network, (octet - 1) * 8);
  const hit = contains(route, destination);
  const nth = ["", "1st", "2nd", "3rd", "4th"][octet];
  const text = earlierMatch
    ? `jump ${block} in the ${nth} octet → covers ${start} to ${end} → ${value} ${hit ? "fits ✓" : "doesn't fit ✗"}`
    : `covers only ${ip(route.network).split(".").slice(0, octet - 1).join(".")}.x → the address doesn't start like that ✗`;
  return { text, hit };
}

export function LpmTool() {
  const [puzzle, setPuzzle] = useState<Puzzle>(EXAMPLE);
  const [mode, setMode] = useState<"show" | "try">("show");
  const [revealed, setRevealed] = useState(0); // walkthrough lines shown in "show" mode
  const [choice, setChoice] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [took, setTook] = useState<number | null>(null);
  const [tally, setTally] = useState({ right: 0, done: 0 });

  const ordered = puzzle.routes.map((route, index) => ({ route, index })).sort((a, b) => b.route.prefix - a.route.prefix);
  const answered = choice !== null;
  const showWalk = mode === "show" || answered;
  const walkCount = mode === "show" ? revealed : ordered.length;
  const firstOctet = (puzzle.destination >>> 24) & 255;
  const major = firstOctet < 128 ? `${firstOctet}.0.0.0/8` : firstOctet < 192 ? `${firstOctet}.${(puzzle.destination >>> 16) & 255}.0.0/16` : `${ip(netOf(puzzle.destination, 24))}/24`;
  const nonDefault = puzzle.routes.filter((route) => route.prefix > 0);
  const masks = new Set(nonDefault.map((route) => route.prefix)).size;

  function next() {
    setPuzzle(rand(0, 1) ? samePuzzle() : mixedPuzzle());
    setMode("try");
    setChoice(null);
    setTook(null);
    setStartedAt(clock());
  }

  function answer(index: number) {
    if (answered || mode !== "try") return;
    setChoice(index);
    if (startedAt !== null) setTook((clock() - startedAt) / 1000);
    const right = index === puzzle.answer;
    setTally((previous) => ({ right: previous.right + (right ? 1 : 0), done: previous.done + 1 }));
    playSound(right ? "correct" : "wrong");
  }

  return (
    <ToolCard
      label="Interactive"
      title="Longest prefix match at exam speed"
      intro={
        mode === "show"
          ? "The router uses the route with the biggest /number that still fits the address. Press Next step to check the routes one at a time, biggest /number first."
          : "Click the route the router uses. Start at the biggest /number; the first one that fits the address is the answer."
      }
      actions={
        <>
          <SmallButton
            active={mode === "show"}
            onClick={() => {
              setPuzzle(EXAMPLE);
              setMode("show");
              setRevealed(0);
              setChoice(null);
            }}
          >
            Show me
          </SmallButton>
          <SmallButton active={mode === "try"} onClick={next}>
            Try it yourself
          </SmallButton>
        </>
      }
    >
      <p className="mb-2 text-sm">
        A packet arrives for <span style={MONO} className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">{ip(puzzle.destination)}</span>.
        Which route does the router use?
      </p>

      {/* The routing table, laid out like "show ip route". */}
      <div className="overflow-x-auto rounded-xl border border-border bg-[#0d1117] p-3 text-[0.8rem] leading-6 text-slate-200" style={MONO}>
        <div className="whitespace-pre text-slate-400">R1# show ip route</div>
        {puzzle.routes.some((route) => route.prefix === 0) && <div className="whitespace-pre text-slate-400">Gateway of last resort is 203.0.113.1 to network 0.0.0.0</div>}
        <div className="whitespace-pre text-slate-400">{`      ${major} is variably subnetted, ${nonDefault.length} subnets, ${masks} masks`}</div>
        {puzzle.routes.map((route, index) => {
          const isAnswer = index === puzzle.answer;
          const chosen = choice === index;
          const tone = answered ? (isAnswer ? "bg-emerald-500/20 text-emerald-200" : chosen ? "bg-red-500/20 text-red-200" : "") : mode === "try" ? "hover:bg-white/10 cursor-pointer" : "";
          const line =
            route.prefix === 0
              ? `S*    0.0.0.0/0 ${route.ad} via ${route.via}`
              : `${CODE_NAMES[route.code].padEnd(9)}${`${ip(route.network)}/${route.prefix}`.padEnd(19)}${route.ad} via ${route.via}, ${route.code === "S" ? "" : "00:12:41, "}${route.iface}`;
          return (
            <button
              key={index}
              type="button"
              onClick={() => answer(index)}
              disabled={mode !== "try" || answered}
              className={`block w-full whitespace-pre rounded px-1 text-left disabled:cursor-default ${tone}`}
            >
              {line}
            </button>
          );
        })}
      </div>

      {mode === "try" && !answered && <p className="mt-2 text-xs text-muted">Tip: find the biggest /number in the table and work down. Don&apos;t read the table top to bottom.</p>}

      {answered && (
        <div className="mt-3">
          <Feedback ok={choice === puzzle.answer}>
            <span className="font-semibold">{choice === puzzle.answer ? "Right. " : "Not that one. "}</span>
            The router uses {ip(puzzle.routes[puzzle.answer].network)}/{puzzle.routes[puzzle.answer].prefix} via {puzzle.routes[puzzle.answer].via}: it&apos;s the biggest /number that still fits {ip(puzzle.destination)}.
            {took !== null && <span className="text-muted"> ({took.toFixed(1)}s{took <= 30 ? ", exam speed" : ", aim for under 30s"})</span>}
          </Feedback>
        </div>
      )}

      {showWalk && (
        <div className="mt-3 rounded-xl border border-border bg-background p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">The fast way: biggest /number first, first one that fits wins</p>
          <ol className="mt-2 space-y-1.5">
            {ordered.slice(0, walkCount).map(({ route, index }, position) => {
              const { text, hit } = reasoning(route, puzzle.destination);
              const winner = index === puzzle.answer;
              const afterWinner = ordered.findIndex((item) => item.index === puzzle.answer) < position;
              return (
                <li key={index} style={MONO} className={`rounded-lg px-2.5 py-1.5 text-[0.8rem] ${winner ? "bg-emerald-500/15 font-semibold text-emerald-800 dark:text-emerald-300" : afterWinner ? "text-muted" : hit ? "" : "text-foreground/80"}`}>
                  {route.prefix === 0 ? "0.0.0.0/0" : `${ip(route.network)}/${route.prefix}`}: {text}
                  {winner && "  → ANSWER, stop here"}
                  {afterWinner && "  (skip: smaller /number, can't win)"}
                </li>
              );
            })}
          </ol>
          {mode === "show" && revealed < ordered.length && (
            <div className="mt-2">
              <PrimaryButton onClick={() => setRevealed(revealed + 1)}>Next step</PrimaryButton>
            </div>
          )}
          {mode === "show" && revealed >= ordered.length && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="text-sm">
                Answer: <span className="font-semibold">172.16.32.0/20</span>. The /27 and /24 start at the same number, but they stop before 47.
              </span>
              <PrimaryButton onClick={next}>Now try one yourself →</PrimaryButton>
            </div>
          )}
        </div>
      )}

      {mode === "try" && answered && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <PrimaryButton onClick={next}>Next table →</PrimaryButton>
          <span className="text-sm text-muted">
            {tally.right}/{tally.done} right this session
          </span>
        </div>
      )}

      <div className="mt-4">
        <Tip>
          Routes that start with the same numbers aren&apos;t the same route. A bigger /number covers less. Always work out where each one stops.
        </Tip>
      </div>
    </ToolCard>
  );
}

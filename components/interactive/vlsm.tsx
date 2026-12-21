"use client";

import { useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { Feedback, MONO, SmallButton, Tip, ToolCard } from "./shell";
import { rand, toInt, toIp } from "@/lib/subnet/ipv4";

type Need = { name: string; hosts: number; size: number; prefix: number };
type Plan = { base: string; needs: Need[] };

const COLORS = ["bg-violet-500/70", "bg-sky-500/70", "bg-emerald-500/70", "bg-amber-500/70", "bg-rose-500/70", "bg-teal-500/70"];

const sizeFor = (hosts: number) => {
  let size = 4;
  while (size - 2 < hosts) size *= 2;
  return size;
};

function makePlan(): Plan {
  // Keep trying until the subnets fit in the /24 with a little room to spare.
  for (;;) {
    const lans = rand(3, 4);
    const names = ["SALES", "STAFF", "GUEST", "ADMIN", "LAB"].sort(() => Math.random() - 0.5).slice(0, lans);
    const needs: Need[] = names.map((name) => {
      const hosts = rand(5, 110);
      const size = sizeFor(hosts);
      return { name, hosts, size, prefix: 32 - Math.log2(size) };
    });
    const links = rand(1, 2);
    for (let index = 1; index <= links; index++) needs.push({ name: `WAN ${index}`, hosts: 2, size: 4, prefix: 30 });
    const total = needs.reduce((sum, need) => sum + need.size, 0);
    if (total <= 240 && total >= 120) return { base: `192.168.${rand(1, 254)}.0`, needs: needs.sort(() => Math.random() - 0.5) };
  }
}

/** Largest first, each one starting where the last ended: the order VLSM must be done in. */
function solve(plan: Plan, picked: string[]) {
  // Equal sizes can go in any order, so follow the order the student picked them in.
  const rank = (name: string) => (picked.includes(name) ? picked.indexOf(name) : picked.length);
  const ordered = [...plan.needs].sort((a, b) => b.size - a.size || rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
  let next = toInt(plan.base);
  return ordered.map((need) => {
    const network = next;
    next += need.size;
    return { ...need, network, broadcast: network + need.size - 1 };
  });
}

/** Plan VLSM subnets one at a time and watch them fill a map of the /24. */
export function VlsmTool() {
  const [plan, setPlan] = useState<Plan>(() => ({
    base: "192.168.50.0",
    needs: [
      { name: "STAFF", hosts: 50, size: 64, prefix: 26 },
      { name: "WAN 1", hosts: 2, size: 4, prefix: 30 },
      { name: "SALES", hosts: 100, size: 128, prefix: 25 },
      { name: "GUEST", hosts: 20, size: 32, prefix: 27 },
    ],
  }));
  const [order, setOrder] = useState<string[]>([]);
  const [orderMiss, setOrderMiss] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [prefix, setPrefix] = useState("");
  const [network, setNetwork] = useState("");
  const [tries, setTries] = useState(0);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const solution = solve(plan, order);
  const sorted = order.length === plan.needs.length;
  const done = sorted && index >= solution.length;
  const current = solution[index];
  const baseInt = toInt(plan.base);
  const placed = solution.slice(0, index);

  function reset(next = makePlan()) {
    setPlan(next);
    setOrder([]);
    setOrderMiss(null);
    setIndex(0);
    setPrefix("");
    setNetwork("");
    setTries(0);
    setNote(null);
  }

  function pickNext(name: string) {
    const chosen = plan.needs.find((need) => need.name === name)!;
    const biggest = Math.max(...plan.needs.filter((need) => !order.includes(need.name)).map((need) => need.size));
    if (chosen.size === biggest) {
      setOrder((previous) => [...previous, name]);
      setOrderMiss(null);
      playSound("correct");
    } else {
      playSound("wrong");
      setOrderMiss(`${name} (${chosen.hosts} hosts) needs a block of ${chosen.size}, but a network needing a bigger block is still left. Always place the biggest subnets first, so every block lands on a boundary of its own size.`);
    }
  }

  function check() {
    if (!current) return;
    const prefixOk = prefix.trim().replace(/^\//, "") === String(current.prefix);
    const networkOk = network.replace(/\s+/g, "") === toIp(current.network);
    if (prefixOk && networkOk) {
      playSound(index === solution.length - 1 ? "task" : "correct");
      setNote({ ok: true, text: `${current.name}: ${toIp(current.network)}/${current.prefix}, up to ${toIp(current.broadcast)}. Next subnet starts at ${toIp(current.broadcast + 1)}.` });
    } else {
      playSound("wrong");
      const attempt = tries + 1;
      setTries(attempt);
      const why = `${current.hosts} hosts + 2 = ${current.hosts + 2} → the next power of 2 is ${current.size} (/${current.prefix}). It starts where the last subnet ended: ${toIp(current.network)}.`;
      setNote({
        ok: false,
        text:
          attempt === 1
            ? `${!prefixOk ? `Prefix: find the smallest block that holds ${current.hosts} hosts plus the network and broadcast. ` : ""}${!networkOk ? "Network: it starts right after the previous subnet's broadcast." : ""}`
            : `Answer: ${toIp(current.network)}/${current.prefix}. ${why}`,
      });
    }
  }

  function next() {
    setIndex((value) => value + 1);
    setPrefix("");
    setNetwork("");
    setTries(0);
    setNote(null);
  }

  const show = note?.ok || (note && tries >= 2);

  return (
    <ToolCard
      label="Your turn"
      title={`VLSM: fit every network into ${plan.base}/24`}
      intro="Each network gets the smallest block that fits it. Pick them biggest first, then give each one its prefix and network address. The map fills as you go."
      actions={<SmallButton onClick={() => reset()}>New scenario</SmallButton>}
    >
      {/* The address map: 256 addresses, one coloured block per placed subnet. */}
      <div className="relative h-12 overflow-hidden rounded-lg border border-border bg-background">
        {placed.map((item, position) => (
          <div
            key={item.name}
            className={`absolute inset-y-0 flex items-center justify-center border-r border-background text-[0.625rem] font-semibold text-white ${COLORS[position % COLORS.length]}`}
            style={{ left: `${((item.network - baseInt) * 100) / 256}%`, width: `${(item.size * 100) / 256}%` }}
            title={`${item.name} ${toIp(item.network)}/${item.prefix}`}
          >
            <span className="truncate px-1">{item.size >= 16 ? `${item.name} /${item.prefix}` : ""}</span>
          </div>
        ))}
      </div>
      <div style={MONO} className="mt-1 flex justify-between text-[0.625rem] text-muted">
        <span>.0</span>
        <span>.64</span>
        <span>.128</span>
        <span>.192</span>
        <span>.255</span>
      </div>

      {!sorted ? (
        <div className="mt-4">
          <p className="text-sm font-semibold">
            Step 1: click the networks biggest first ({order.length}/{plan.needs.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {plan.needs.map((need) => {
              const at = order.indexOf(need.name);
              return (
                <button
                  key={need.name}
                  type="button"
                  disabled={at >= 0}
                  onClick={() => pickNext(need.name)}
                  className={`rounded-xl border px-3 py-2 text-left text-sm transition ${at >= 0 ? "border-emerald-500 bg-emerald-500/10" : "border-border bg-background hover:border-violet-500/60"}`}
                >
                  <span className="font-semibold">{at >= 0 ? `${at + 1}. ` : ""}{need.name}</span>
                  <span className="block text-xs text-muted">{need.hosts} hosts</span>
                </button>
              );
            })}
          </div>
          {orderMiss && (
            <div className="mt-3">
              <Feedback ok={false}>{orderMiss}</Feedback>
            </div>
          )}
        </div>
      ) : !done ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (show) next();
            else check();
          }}
        >
          <p className="text-sm font-semibold">
            Step 2: {current.name} needs {current.hosts} hosts ({index + 1} of {solution.length})
          </p>
          <div className="flex flex-wrap gap-3">
            <label className="text-xs text-muted">
              Prefix
              <input
                value={prefix}
                onChange={(event) => setPrefix(event.target.value)}
                readOnly={!!show}
                placeholder="/26"
                style={MONO}
                spellCheck={false}
                autoComplete="off"
                className="mt-1 block w-20 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-violet-500"
              />
            </label>
            <label className="text-xs text-muted">
              Network address
              <input
                value={network}
                onChange={(event) => setNetwork(event.target.value)}
                readOnly={!!show}
                placeholder={plan.base}
                style={MONO}
                spellCheck={false}
                autoComplete="off"
                className="mt-1 block w-44 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-violet-500"
              />
            </label>
          </div>
          {note && <Feedback ok={note.ok}>{note.text}</Feedback>}
          <SmallButton active onClick={() => (show ? next() : check())} disabled={!show && (!prefix.trim() || !network.trim())}>
            {show ? (index === solution.length - 1 ? "Finish →" : "Next network →") : note ? "Try again" : "Check"}
          </SmallButton>
        </form>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="overflow-x-auto rounded-xl border border-border bg-background">
            <table className="w-full min-w-[30rem] text-left text-xs">
              <thead className="bg-foreground/[0.04]">
                <tr>
                  {["Network", "Hosts", "Subnet", "Usable range", "Broadcast"].map((head) => (
                    <th key={head} className="px-3 py-2 font-semibold">
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody style={MONO}>
                {solution.map((item) => (
                  <tr key={item.name} className="border-t border-border">
                    <td className="px-3 py-1.5 font-semibold">{item.name}</td>
                    <td className="px-3 py-1.5">{item.hosts}</td>
                    <td className="px-3 py-1.5">
                      {toIp(item.network)}/{item.prefix}
                    </td>
                    <td className="px-3 py-1.5">
                      {toIp(item.network + 1)} – {toIp(item.broadcast - 1)}
                    </td>
                    <td className="px-3 py-1.5">{toIp(item.broadcast)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            Free for later: {toIp(solution[solution.length - 1].broadcast + 1)} to {toIp(baseInt + 255)} ({baseInt + 255 - solution[solution.length - 1].broadcast} addresses).
          </p>
          <SmallButton active onClick={() => reset()}>
            New scenario →
          </SmallButton>
        </div>
      )}
      <div className="mt-4">
        <Tip>Biggest first means every block starts on a multiple of its own size automatically, so you can just keep adding block sizes: .0 + 128 = .128, + 64 = .192 …</Tip>
      </div>
    </ToolCard>
  );
}

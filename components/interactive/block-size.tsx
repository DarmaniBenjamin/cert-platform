"use client";

import { useState, type ReactNode } from "react";
import { MONO, SmallButton, Tip, ToolCard } from "./shell";
import { NumberLine } from "./number-line";
import { isIpv4, octets, pick, rand, randomHost, subnetOf, toIp } from "@/lib/subnet/ipv4";

const ORDINAL = ["first", "second", "third", "fourth"];

/** The address with one octet picked out. */
function Dotted({ value, octet, tone = "violet" }: { value: number[]; octet: number; tone?: "violet" | "amber" }) {
  return (
    <span style={MONO}>
      {value.map((part, index) => (
        <span key={index}>
          {index > 0 && "."}
          <span className={index === octet ? `rounded px-0.5 font-bold ${tone === "violet" ? "bg-violet-500/20 text-violet-700 dark:text-violet-300" : "bg-amber-500/20 text-amber-700 dark:text-amber-300"}` : ""}>{part}</span>
        </span>
      ))}
    </span>
  );
}

/** "Show me" walkthrough of the block-size method, one step per click. */
export function BlockSizeTool() {
  const [ip, setIp] = useState("192.168.10.77");
  const [prefix, setPrefix] = useState(26);
  const [draft, setDraft] = useState("192.168.10.77/26");
  const [step, setStep] = useState(0);

  const facts = subnetOf(ip, prefix);
  const address = octets(subnetOf(ip, 32).network);
  const mask = octets(facts.mask);
  const net = octets(facts.network);
  const bc = octets(facts.broadcast);
  const i = facts.octet;
  const nextBlock = Math.floor(facts.value / facts.block) * facts.block + facts.block;
  const multiples = Array.from({ length: Math.min(256 / facts.block, 9) }, (_, index) => index * facts.block);

  function load(text: string) {
    const match = text.trim().match(/^(\d+\.\d+\.\d+\.\d+)\s*\/\s*(\d{1,2})$/);
    if (!match || !isIpv4(match[1]) || Number(match[2]) < 8 || Number(match[2]) > 30) return false;
    setIp(match[1]);
    setPrefix(Number(match[2]));
    setStep(0);
    return true;
  }

  function example() {
    const next = pick([rand(25, 30), rand(25, 30), rand(17, 23), rand(9, 15)]);
    const host = randomHost(next);
    setIp(host);
    setPrefix(next);
    setDraft(`${host}/${next}`);
    setStep(0);
  }

  const steps: { title: string; body: ReactNode }[] = [
    {
      title: "Write out the mask",
      body: (
        <>
          {prefix % 8 === 0 ? (
            <p>
              /{prefix} is exactly {prefix / 8} full octet{prefix > 8 ? "s" : ""} of ones, each worth <span style={MONO}>255</span>, so the {ORDINAL[i]} octet
              of the mask is <span style={MONO}>0</span>.
            </p>
          ) : (
            <p>
              /{prefix} means {prefix} ones. Every full 8 ones is <span style={MONO}>255</span>, and the leftover {prefix % 8} ones in the {ORDINAL[i]} octet
              are worth <span style={MONO}>{facts.maskOctet}</span> (a running total of 128, 64, 32, 16, 8, 4, 2, 1).
            </p>
          )}
          <p className="mt-2 text-base">
            /{prefix} = <Dotted value={mask} octet={i} />
          </p>
        </>
      ),
    },
    {
      title: "Find the interesting octet",
      body: (
        <>
          <p>
            {facts.maskOctet === 0
              ? <>The mask ends exactly on an octet boundary, so the interesting octet is the first one where the mask is 0: the <b>{ORDINAL[i]} octet</b>.</>
              : <>The interesting octet is the one where the mask is not 255 and not 0. Here it is the <b>{ORDINAL[i]} octet</b>.</>} All the work happens there:
            octets to its left copy straight from the address, octets to its right become 0 (network) or 255 (broadcast).
          </p>
          <p className="mt-2 text-base">
            <Dotted value={address} octet={i} tone="amber" />
          </p>
        </>
      ),
    },
    {
      title: "Work out the block size",
      body: (
        <>
          <p>
            Block size = 256 − the mask&apos;s interesting octet = 256 − {facts.maskOctet} = <b style={MONO}>{facts.block}</b>. Subnets start at every multiple
            of {facts.block} in that octet:
          </p>
          <p style={MONO} className="mt-2">
            {multiples.join(", ")}
            {256 / facts.block > multiples.length ? ", …" : ""}
          </p>
          <div className="mt-3">
            <NumberLine block={facts.block} value={facts.value} showValue={false} highlight={false} />
          </div>
        </>
      ),
    },
    {
      title: "Find the network address",
      body: (
        <>
          <p>
            The address has <b style={MONO}>{facts.value}</b> in the interesting octet. The network is the multiple of {facts.block} at or just below it:{" "}
            <b style={MONO}>{Math.floor(facts.value / facts.block) * facts.block}</b>.
          </p>
          <div className="mt-3">
            <NumberLine block={facts.block} value={facts.value} />
          </div>
          <p className="mt-2 text-base">
            Network = <Dotted value={net} octet={i} />
          </p>
        </>
      ),
    },
    {
      title: "Find the broadcast address",
      body: (
        <>
          <p>
            The next subnet starts at {nextBlock}, so this one ends one before it: {nextBlock} − 1 = <b style={MONO}>{nextBlock - 1}</b>. Octets after the
            interesting one become 255.
          </p>
          <p className="mt-2 text-base">
            Broadcast = <Dotted value={bc} octet={i} />
          </p>
        </>
      ),
    },
    {
      title: "First host, last host and how many",
      body: (
        <>
          <p>The usable hosts are everything between the network and the broadcast.</p>
          <div style={MONO} className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            <span>First host = network + 1 = <b>{toIp(facts.network + 1)}</b></span>
            <span>Last host = broadcast − 1 = <b>{toIp(facts.broadcast - 1)}</b></span>
          </div>
          <p className="mt-2">
            {facts.hostBits} host bits: 2<sup>{facts.hostBits}</sup> − 2 = <b style={MONO}>{facts.hosts.toLocaleString()}</b> usable hosts (minus 2 for the
            network and broadcast addresses).
          </p>
        </>
      ),
    },
  ];

  return (
    <ToolCard
      label="Show me"
      title="The block-size method, step by step"
      intro="Press Next to see each step on a real address. Try a few of your own, or press New example."
      actions={<SmallButton onClick={example}>New example</SmallButton>}
    >
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          load(draft);
        }}
      >
        <label className="text-xs text-muted">
          Address/prefix (/8 to /30)
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            style={MONO}
            className="mt-1 block w-52 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-violet-500"
          />
        </label>
        <SmallButton onClick={() => load(draft)}>Use this</SmallButton>
      </form>

      <p style={MONO} className="mt-4 text-lg font-bold">
        {ip}/{prefix}
      </p>

      <ol className="mt-3 space-y-2">
        {steps.slice(0, step + 1).map((item, index) => (
          <li key={item.title} className={`rounded-xl border p-3.5 text-sm leading-6 ${index === step ? "border-violet-500/50 bg-background" : "border-border bg-background/60 opacity-80"}`}>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400">
              Step {index + 1} · {item.title}
            </p>
            {item.body}
          </li>
        ))}
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <SmallButton onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0}>
          ← Back
        </SmallButton>
        {step < steps.length - 1 ? (
          <SmallButton active onClick={() => setStep((value) => value + 1)}>
            Next step →
          </SmallButton>
        ) : (
          <SmallButton active onClick={example}>
            Another example →
          </SmallButton>
        )}
        <span className="text-xs text-muted">
          Step {step + 1} of {steps.length}
        </span>
      </div>
      {step === steps.length - 1 && (
        <div className="mt-4">
          <Tip>The broadcast is always the next network minus one. Find the network, add the block size, subtract 1: no binary needed.</Tip>
        </div>
      )}
    </ToolCard>
  );
}

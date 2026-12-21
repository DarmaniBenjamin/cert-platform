"use client";

import { useState } from "react";
import { MONO, SmallButton, Tip, ToolCard } from "./shell";
import { bits32, isIpv4, rand, randomHost, subnetOf, toInt, toIp } from "@/lib/subnet/ipv4";

/** One 32-bit row, split into octets, with the network bits and host bits in different colours. */
function BitRow({ label, value, prefix, decimal, emphasis = false }: { label: string; value: number; prefix: number; decimal: string; emphasis?: boolean }) {
  const text = bits32(value);
  return (
    // Phones: label above, bits, value below. Wider screens: one line.
    <div className="flex flex-col gap-x-3 sm:flex-row sm:items-center">
      <span className="text-[0.6875rem] text-muted sm:w-24 sm:shrink-0 sm:text-right sm:text-xs">{label}</span>
      <span style={MONO} className="flex shrink-0 text-[11px] leading-6 sm:text-sm">
        {text.split("").map((bit, index) => (
          <span key={index} className={`${index > 0 && index % 8 === 0 ? "ml-1 sm:ml-2" : ""} ${index === prefix ? "border-l-2 border-foreground/50" : ""}`}>
            <span
              className={`inline-block w-[6.8px] text-center sm:w-[0.7rem] ${
                index < prefix ? "text-violet-700 dark:text-violet-300" : "text-amber-700 dark:text-amber-300"
              } ${emphasis ? "font-bold" : ""}`}
            >
              {bit}
            </span>
          </span>
        ))}
      </span>
      <span style={MONO} className={`shrink-0 text-xs sm:text-sm ${emphasis ? "font-bold" : "text-muted"}`}>
        {decimal}
      </span>
    </div>
  );
}

/** Type an address, move the prefix slider and watch the AND produce the network and broadcast. */
export function AndingTool() {
  const [ip, setIp] = useState("192.168.10.77");
  const [draft, setDraft] = useState("192.168.10.77");
  const [prefix, setPrefix] = useState(26);

  const facts = subnetOf(ip, prefix);
  const address = toInt(ip);

  return (
    <ToolCard
      label="Interactive"
      title="Watch the mask do its job"
      intro="A computer finds the network by lining the address up with the mask and doing an AND on every bit: 1 AND 1 = 1, anything AND 0 = 0. Move the slider and watch the line between network bits and host bits move."
      actions={
        <SmallButton
          onClick={() => {
            const next = rand(9, 30);
            const host = randomHost(next);
            setPrefix(next);
            setIp(host);
            setDraft(host);
          }}
        >
          Random address
        </SmallButton>
      }
    >
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-xs text-muted">
          Address
          <input
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (isIpv4(event.target.value)) setIp(event.target.value.trim());
            }}
            spellCheck={false}
            style={MONO}
            className={`mt-1 block w-44 rounded-lg border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-violet-500 ${isIpv4(draft) ? "border-border" : "border-red-400"}`}
          />
        </label>
        <label className="min-w-[12rem] flex-1 text-xs text-muted">
          Prefix <span style={MONO} className="font-semibold text-foreground">/{prefix}</span> = <span style={MONO}>{toIp(facts.mask)}</span>
          <input type="range" min={1} max={32} value={prefix} onChange={(event) => setPrefix(Number(event.target.value))} className="mt-2 block w-full accent-violet-600" />
        </label>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-background p-2.5 sm:p-3">
        <div className="space-y-2 sm:min-w-max sm:space-y-1">
          <BitRow label="Address" value={address} prefix={prefix} decimal={ip} />
          <BitRow label="Mask" value={facts.mask} prefix={prefix} decimal={toIp(facts.mask)} />
          <div className="border-t border-dashed border-border sm:ml-[6.75rem]" />
          <BitRow label="AND = network" value={facts.network} prefix={prefix} decimal={toIp(facts.network)} emphasis />
          <BitRow label="Broadcast" value={facts.broadcast} prefix={prefix} decimal={toIp(facts.broadcast)} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        <span>
          <span className="font-semibold text-violet-700 dark:text-violet-300">{prefix} network bits</span> copied from the address
        </span>
        <span>
          <span className="font-semibold text-amber-700 dark:text-amber-300">{32 - prefix} host bits</span>: all 0 = network, all 1 = broadcast
        </span>
        <span className="text-muted">
          Usable hosts: 2<sup>{32 - prefix}</sup> − 2 = <span style={MONO}>{prefix <= 30 ? facts.hosts.toLocaleString() : prefix === 31 ? "2 (point-to-point link)" : "1 (a single host)"}</span>
        </span>
      </div>
      <div className="mt-4">
        <Tip>
          You never need to write all 32 bits on the exam. Octets where the mask is 255 copy straight down, octets where it is 0 become 0. Only one octet, the
          &quot;interesting&quot; one, needs any thought. Here that is octet {facts.octet + 1}.
        </Tip>
      </div>
    </ToolCard>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { WalkStep } from "@/lib/lessons/content";
import { DeviceIcon, type DeviceKind } from "@/components/labs/topology-diagram";

/**
 * A packet walk-through: the devices in a row, and one step per click. Each step moves the
 * packet along (or holds it at a device while it's handled), shows the headers it carries
 * right then, and says what's happening. Header values that changed since the step before
 * light up, so a router rewriting the frame or NAT changing the source address stands out.
 */

const HEIGHT = 128;
const ROW_Y = 58;
const MOVE_MS = 750;

const MONO = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

function kindOf(name: string): DeviceKind {
  if (/INTERNET|ISP|CLOUD|WAN/i.test(name)) return "cloud";
  if (/SRV|SERVER|WEB|DNS|DHCP/i.test(name)) return "server";
  if (/^(R\d|RTR|ROUTER|GW|FW|EDGE|BR\d|HQ)/i.test(name)) return "router";
  if (/^(DLS|MLS|L3|CORE)/i.test(name)) return "l3switch";
  if (/^(S\d|SW|ALS|SWITCH|ACCESS)/i.test(name)) return "switch";
  return "pc";
}

/** Colour for a header row, by protocol. */
function tone(name: string) {
  const key = name.toLowerCase();
  if (/ethernet|frame|mac|802/.test(key)) return { tag: "bg-sky-500/15 text-sky-700 dark:text-sky-300", bar: "bg-sky-500" };
  if (/arp/.test(key)) return { tag: "bg-teal-500/15 text-teal-700 dark:text-teal-300", bar: "bg-teal-500" };
  if (/ip|icmp/.test(key)) return { tag: "bg-violet-500/15 text-violet-700 dark:text-violet-300", bar: "bg-violet-500" };
  if (/tcp|udp|port/.test(key)) return { tag: "bg-amber-500/15 text-amber-700 dark:text-amber-300", bar: "bg-amber-500" };
  if (/nat|translation/.test(key)) return { tag: "bg-rose-500/15 text-rose-700 dark:text-rose-300", bar: "bg-rose-500" };
  return { tag: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", bar: "bg-emerald-500" };
}

const arrows = (value: string) => value.replace(/\s>\s/g, " → ");

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function Packet({ fromX, toX, moving }: { fromX: number; toX: number; moving: boolean }) {
  const ref = useRef<SVGGElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const set = (x: number) => node.setAttribute("transform", `translate(${x} ${ROW_Y - 40})`);
    if (!moving || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(toX);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / MOVE_MS);
      set(fromX + (toX - fromX) * ease(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    set(fromX);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [fromX, toX, moving]);

  return (
    <g ref={ref} transform={`translate(${fromX} ${ROW_Y - 40})`}>
      {!moving && <circle r="15" fill="none" stroke="#f59e0b" strokeWidth="2" className="walk-hold" />}
      <rect x="-11" y="-8" width="22" height="16" rx="3" fill="#f59e0b" />
      <path d="M-11 -7 L0 1 L11 -7" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinejoin="round" />
    </g>
  );
}

export function PacketWalkthrough({ title, devices, steps }: { title: string; devices: string[]; steps: WalkStep[] }) {
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  if (!steps.length || devices.length < 2) return null;

  const step = steps[Math.min(index, steps.length - 1)];
  const previous = index > 0 ? steps[index - 1] : null;
  // About 125 units per device, so the drawing stays readable on a phone.
  const WIDTH = Math.max(380, devices.length * 125);
  const gap = WIDTH / devices.length;
  const xOf = (name: string) => {
    const at = devices.findIndex((device) => device.toLowerCase() === name.toLowerCase());
    return at < 0 ? null : gap * at + gap / 2;
  };
  const fromX = xOf(step.from) ?? gap / 2;
  const toX = step.to ? (xOf(step.to) ?? fromX) : fromX;
  const lo = Math.min(fromX, toX);
  const hi = Math.max(fromX, toX);
  const last = index === steps.length - 1;
  const go = (to: number) => {
    setStarted(true);
    setIndex(Math.max(0, Math.min(steps.length - 1, to)));
  };
  const changed = (name: string, value: string) => {
    if (!previous) return false;
    const before = previous.headers.find((header) => header.name.toLowerCase() === name.toLowerCase());
    return !before || before.value !== value;
  };

  return (
    <section
      className="overflow-hidden rounded-2xl border border-border bg-surface outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
      tabIndex={0}
      aria-label={`Packet walk-through: ${title}`}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(index + 1);
        if (event.key === "ArrowLeft") go(index - 1);
      }}
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <p className="min-w-0 text-sm font-semibold">
          <span className="mr-2 inline-block rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[0.625rem] font-bold tracking-widest text-amber-700 dark:text-amber-300">FOLLOW THE PACKET</span>
          {title}
        </p>
        <span className="shrink-0 text-xs tabular-nums text-muted">
          Step {index + 1} of {steps.length}
        </span>
      </header>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mx-auto block h-auto max-h-44 w-full bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.06),transparent_70%)] text-foreground [--icon-fill:var(--surface)] [--icon-stroke:#059669] dark:[--icon-stroke:#34d399]"
        role="img"
        aria-label={`${devices.join(", ")}. ${step.title}`}
      >
        <line x1={gap / 2} y1={ROW_Y} x2={WIDTH - gap / 2} y2={ROW_Y} stroke="currentColor" strokeOpacity="0.18" strokeWidth="2.5" />
        {step.to && <line x1={lo} y1={ROW_Y} x2={hi} y2={ROW_Y} stroke="#f59e0b" strokeWidth="3" strokeOpacity="0.55" strokeDasharray="6 6" className="walk-wire" />}
        {devices.map((name) => {
          const x = xOf(name)!;
          const active = name.toLowerCase() === step.from.toLowerCase() || name.toLowerCase() === step.to?.toLowerCase();
          return (
            <g key={name} transform={`translate(${x} ${ROW_Y})`} opacity={active ? 1 : 0.55} style={{ transition: "opacity 0.3s" }}>
              <DeviceIcon kind={kindOf(name)} />
              <text y="38" textAnchor="middle" className="fill-current text-[14px] font-semibold">
                {name}
              </text>
            </g>
          );
        })}
        <Packet key={index} fromX={fromX} toX={toX} moving={started && !!step.to} />
      </svg>

      <div className="space-y-3 border-t border-border px-4 py-4" aria-live="polite">
        <p className="text-[0.9375rem] font-semibold leading-6">{step.title}</p>
        {step.headers.length > 0 && (
          <div className="space-y-1.5">
            {step.headers.map((header) => {
              const colour = tone(header.name);
              const isNew = changed(header.name, header.value);
              return (
                <div key={header.name} className={`relative flex min-w-0 flex-col overflow-hidden rounded-lg border pl-1 sm:flex-row sm:items-stretch ${isNew ? "walk-changed border-amber-400/70" : "border-border"}`}>
                  <span className={`absolute inset-y-0 left-0 w-1 ${colour.bar}`} />
                  <span className={`flex items-center px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider sm:w-28 sm:shrink-0 sm:py-0 sm:text-[0.6875rem] ${colour.tag}`}>
                    {header.name}
                    {isNew && <span className="ml-auto text-amber-600 sm:hidden dark:text-amber-400">CHANGED</span>}
                  </span>
                  <span style={MONO} className="min-w-0 flex-1 px-3 py-1.5 text-[0.8125rem] leading-5 [overflow-wrap:anywhere]">
                    {arrows(header.value)}
                  </span>
                  {isNew && <span className="hidden shrink-0 items-center px-2 text-[0.625rem] font-bold tracking-widest text-amber-600 sm:flex dark:text-amber-400">CHANGED</span>}
                </div>
              );
            })}
          </div>
        )}
        {step.text && <p className="text-sm leading-6 text-foreground/80">{step.text}</p>}
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5">
        <button
          type="button"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-muted transition hover:bg-foreground/5 hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
        >
          ← Back
        </button>
        <div className="hidden min-w-0 flex-wrap justify-center gap-1.5 sm:flex">
          {steps.map((_, at) => (
            <button
              key={at}
              type="button"
              aria-label={`Step ${at + 1}`}
              onClick={() => go(at)}
              className={`h-2 rounded-full transition-all ${at === index ? "w-5 bg-amber-500" : at < index ? "w-2 bg-amber-500/45" : "w-2 bg-foreground/15"}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => (started ? go(last ? 0 : index + 1) : setStarted(true))}
          className="whitespace-nowrap rounded-lg bg-amber-500 px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-600"
        >
          {last ? "Watch again" : index === 0 && !started ? "Start →" : "Next →"}
        </button>
      </footer>
    </section>
  );
}

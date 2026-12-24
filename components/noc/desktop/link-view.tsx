"use client";

import { useEffect, useRef, useState } from "react";
import type { NocShift } from "@/lib/noc/engine";
import * as c from "@/lib/netsim/checks";
import { playSound } from "@/components/ui/sounds";
import { MONO } from "../noc-parts";

/**
 * A small live view of one link (on Monday: S1-SW1 ⇄ TILL-B2), shown beside the terminal so
 * the student sees the fix land without switching windows. Red and dashed while it's down;
 * when it comes back up the line fills in green, packets start flowing, and after the
 * animation has had a couple of seconds to land it tells the shift ("linkup-seen"), which is
 * when the Fix story card is allowed to appear.
 */
export function LinkView({ shift, stacked }: { shift: NocShift; stacked?: boolean }) {
  const watch = shift.scenario.linkWatch!;
  const up = watch.healthy ? watch.healthy(shift) : c.ifaceUp(watch.device, watch.port)(shift.lab);
  const reveal = watch.reveal(shift);
  const previous = useRef(up);
  const [celebrate, setCelebrate] = useState(false);

  useEffect(() => {
    const was = previous.current;
    previous.current = up;
    if (!up || was) return;
    // Down → up: play the moment, hold it, then let the story move on.
    playSound("task");
    setCelebrate(true);
    const settle = window.setTimeout(() => setCelebrate(false), 1600);
    const ready = window.setTimeout(() => shift.mark("linkup-seen"), 1600 + 2000);
    return () => {
      window.clearTimeout(settle);
      window.clearTimeout(ready);
    };
  }, [up, shift]);

  const name = (id: string) => shift.lab.displayName(id);
  const port = watch.port.replace("FastEthernet", "Fa").replace("GigabitEthernet", "Gi");
  const colour = up ? "#34d399" : "#f87171";

  const picture = (
    <svg viewBox="0 0 220 96" className={stacked ? "h-16 w-auto shrink-0" : "w-full"} role="img" aria-label={`${name(watch.device)} to ${name(watch.peer)}: link ${up ? "up" : "down"}`}>
      {/* The switch */}
      <rect x="6" y="30" width="64" height="36" rx="7" fill="#1f2937" stroke="#4b5563" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={14 + i * 10} y="52" width="6" height="6" rx="1" fill={i === 1 ? colour : "#34d399"} opacity={i === 1 ? 1 : 0.6} />
      ))}
      <text x="38" y="45" textAnchor="middle" fontSize="10" fill="#e5e7eb" style={MONO}>
        {name(watch.device)}
      </text>
      {/* The till */}
      <g style={{ transformOrigin: "182px 48px", animation: celebrate ? "noc-pop .6s ease-out" : undefined }}>
        <rect x="150" y="26" width="64" height="44" rx="7" fill="#1f2937" stroke={up ? "#34d399" : "#4b5563"} />
        <rect x="160" y="33" width="44" height="18" rx="3" fill={up ? "#064e3b" : "#450a0a"} style={{ animation: up ? undefined : "noc-pulse 1.2s ease-in-out infinite" }} />
        <text x="182" y="62" textAnchor="middle" fontSize="10" fill="#e5e7eb" style={MONO}>
          {name(watch.peer)}
        </text>
      </g>
      {/* The link */}
      <line
        x1="70"
        y1="48"
        x2="150"
        y2="48"
        stroke={colour}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={up ? "8 4" : "4 6"}
        style={{ transition: "stroke .6s", animation: up ? "noc-flow .8s linear infinite" : "noc-pulse 1.2s ease-in-out infinite" }}
      />
      {reveal && (
        <text x="110" y="40" textAnchor="middle" fontSize="9" fill="#9ca3af" style={MONO}>
          {watch.tag ? watch.tag(shift) : port}
        </text>
      )}
    </svg>
  );
  const status = (
    <p className={`text-xs font-semibold transition-colors ${stacked ? "" : "text-center"} ${up ? "text-emerald-300" : "text-red-300"}`} aria-live="polite">
      {watch.status ? watch.status(shift, up, reveal) : up ? (celebrate ? "Link up! Till reconnecting…" : "Link up") : "No link to the till"}
    </p>
  );

  return (
    <div
      data-guide="link"
      className={stacked ? "flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#111317] px-3 py-1.5" : "flex h-full flex-col justify-center gap-3 border-l border-white/10 bg-[#111317] p-4"}
    >
      <style>{`@keyframes noc-flow{to{stroke-dashoffset:-24}}@keyframes noc-pulse{50%{opacity:.35}}@keyframes noc-pop{0%{transform:scale(1)}40%{transform:scale(1.12)}100%{transform:scale(1)}}`}</style>
      {stacked ? (
        <>
          <div className="min-w-0">
            <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-white/45">Live · {watch.title ?? "Bayside link"}</p>
            {status}
          </div>
          {picture}
        </>
      ) : (
        <>
          <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-white/45">Live · {watch.title ?? "Bayside link"}</p>
          {picture}
          {status}
        </>
      )}
    </div>
  );
}

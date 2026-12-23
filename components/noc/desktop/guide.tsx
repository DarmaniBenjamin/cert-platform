"use client";

import { useState } from "react";
import type { NocShift } from "@/lib/noc/engine";
import { MONO } from "../noc-parts";

/**
 * Marcus's notes on a guided shift: the step you're on, what to do and why, and the exact
 * commands behind "Show me how". It sits at the top right, out of the way of the windows and
 * the notifications, and moves on only when you've really done the step.
 */
export function GuidePanel({ shift }: { shift: NocShift }) {
  const step = shift.guideStep();
  const [open, setOpen] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const steps = shift.scenario.guide ?? [];
  if (!steps.length || !step) return null;
  const index = shift.guideIndex(step);
  const marcus = shift.scenario.people.marcus;
  const showing = open === step.id;

  if (hidden)
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        className="absolute right-3 top-3 z-[9997] flex items-center gap-2 rounded-full border border-amber-300/40 bg-[#26221a]/95 px-3 py-2 text-xs text-amber-100 shadow-xl backdrop-blur"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-[0.6875rem] font-bold text-black">MJ</span>
        Step {index + 1} of {steps.length}: {step.title}
      </button>
    );

  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute right-3 top-3 z-[9997] w-[22rem] max-w-[calc(100vw-1.5rem)] rounded-xl border border-amber-300/40 bg-[#26221a]/95 p-4 text-white shadow-2xl backdrop-blur"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-black">MJ</span>
        <div className="min-w-0 flex-1 leading-4">
          <p className="truncate text-xs font-semibold">{marcus?.name ?? "Marcus"}</p>
          <p className="text-[0.625rem] text-white/50">
            Step {index + 1} of {steps.length}
          </p>
        </div>
        <button type="button" onClick={() => setHidden(true)} aria-label="Minimise the guide" className="rounded px-1.5 text-white/50 hover:bg-white/10 hover:text-white">
          –
        </button>
      </div>
      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${(index / steps.length) * 100}%` }} />
      </div>
      <p className="mt-3 text-sm font-semibold text-amber-100">{step.title}</p>
      <p className="mt-1 text-xs leading-5 text-white/80">{step.text}</p>
      {step.how && (
        <>
          <button type="button" onClick={() => setOpen(showing ? null : step.id)} className="mt-2.5 text-xs font-semibold text-amber-300 hover:underline">
            {showing ? "Hide how" : "Show me how"}
          </button>
          {showing && (
            <ul style={MONO} className="mt-2 select-text space-y-1 rounded-lg bg-black/40 p-2.5 text-[0.6875rem] leading-5 text-emerald-100">
              {step.how.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

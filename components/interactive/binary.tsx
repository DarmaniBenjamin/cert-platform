"use client";

import { useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { MONO, SmallButton, Tip, ToolCard } from "./shell";
import { rand } from "@/lib/subnet/ipv4";

const PLACES = [128, 64, 32, 16, 8, 4, 2, 1];

/** Eight switches with their place values: flip them to build a number, or to hit a target. */
export function BinaryTool() {
  const [bits, setBits] = useState<number[]>([1, 1, 0, 0, 0, 0, 0, 0]);
  const [mode, setMode] = useState<"explore" | "target">("explore");
  const [target, setTarget] = useState(0);
  const [hits, setHits] = useState(0);

  const value = bits.reduce((total, bit, index) => total + bit * PLACES[index], 0);
  const working = bits.flatMap((bit, index) => (bit ? [PLACES[index]] : []));
  const hit = mode === "target" && value === target;

  function flip(index: number) {
    const next = bits.map((bit, position) => (position === index ? 1 - bit : bit));
    setBits(next);
    const total = next.reduce((sum, bit, position) => sum + bit * PLACES[position], 0);
    if (mode === "target" && total === target) {
      playSound("correct");
      setHits((count) => count + 1);
    }
  }

  function newTarget() {
    setTarget(rand(1, 255));
    setBits([0, 0, 0, 0, 0, 0, 0, 0]);
  }

  return (
    <ToolCard
      label="Interactive"
      title="Binary switches: one octet, eight bits"
      intro={mode === "explore" ? "Click a bit to switch it on or off. The number is the sum of the place values that are on." : "Switch bits on until you make the target number. Start from the left: is the target at least 128?"}
      actions={
        <>
          <SmallButton active={mode === "explore"} onClick={() => setMode("explore")}>
            Explore
          </SmallButton>
          <SmallButton
            active={mode === "target"}
            onClick={() => {
              setMode("target");
              newTarget();
            }}
          >
            Hit the target
          </SmallButton>
        </>
      }
    >
      {mode === "target" && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p className="text-sm">
            Make <span style={MONO} className="rounded-md bg-violet-600 px-2 py-0.5 text-base font-bold text-white">{target}</span>
          </p>
          <p className="text-xs text-muted">{hits} hit this session</p>
        </div>
      )}
      <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
        {PLACES.map((place, index) => (
          <button
            key={place}
            type="button"
            onClick={() => flip(index)}
            aria-pressed={!!bits[index]}
            aria-label={`Bit worth ${place}, ${bits[index] ? "on" : "off"}`}
            className={`flex flex-col items-center rounded-xl border py-2 transition sm:py-3 ${
              bits[index] ? "border-violet-500 bg-violet-600 text-white shadow-sm" : "border-border bg-background hover:border-violet-500/60"
            }`}
          >
            <span style={MONO} className={`text-[0.625rem] sm:text-xs ${bits[index] ? "text-white/80" : "text-muted"}`}>
              {place}
            </span>
            <span style={MONO} className="mt-1 text-xl font-bold sm:text-2xl">
              {bits[index]}
            </span>
          </button>
        ))}
      </div>
      <div style={MONO} className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <span className="text-muted">binary</span>
        <span className="font-semibold">{bits.join("")}</span>
        <span className="text-muted">=</span>
        <span className="text-muted">{working.length ? working.join(" + ") : "0"}</span>
        <span className="text-muted">=</span>
        <span className={`text-lg font-bold ${hit ? "text-emerald-600 dark:text-emerald-400" : ""}`}>{value}</span>
        {hit && <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">✓ Got it</span>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {mode === "target" ? (
          <SmallButton onClick={newTarget}>{hit ? "Next target →" : "Skip"}</SmallButton>
        ) : (
          <>
            <SmallButton onClick={() => setBits([1, 1, 1, 1, 1, 1, 1, 1])}>All on (255)</SmallButton>
            <SmallButton onClick={() => setBits([0, 0, 0, 0, 0, 0, 0, 0])}>All off (0)</SmallButton>
          </>
        )}
      </div>
      <div className="mt-4">
        <Tip>
          {mode === "target"
            ? "Go left to right. If the target is at least the place value, switch that bit on and subtract it. 200: 200 − 128 = 72, 72 − 64 = 8, 8 − 8 = 0 → 11001000."
            : "Learn the row 128 64 32 16 8 4 2 1 by heart. Every value is half the one to its left, and all eight together add up to 255."}
        </Tip>
      </div>
    </ToolCard>
  );
}

"use client";

import { useSyncExternalStore } from "react";

/**
 * Short feedback sounds, generated with the Web Audio API (no audio files).
 *
 *   correct   knowledge check answered correctly
 *   wrong     a soft, low tone for a wrong answer
 *   task      a lab task just passed
 *   complete  a lab completed / flag accepted / assessment passed
 *
 * Students can turn sounds off; the choice is kept in this browser.
 */

export type SoundName = "correct" | "wrong" | "task" | "complete";

const STORAGE_KEY = "certpath-sound";
const listeners = new Set<() => void>();
let context: AudioContext | null = null;

function enabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Storage can be unavailable (private mode); the toggle still works for this page.
  }
  listeners.forEach((listener) => listener());
}

function audio() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  context ??= new Ctor();
  if (context.state === "suspended") void context.resume();
  return context;
}

/** One soft note: a sine tone with a quick attack and a gentle fade. */
function note(ctx: AudioContext, frequency: number, start: number, length: number, volume: number, type: OscillatorType = "sine") {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

// Frequencies in Hz (C major: C5 E5 G5 C6 E6).
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5;

export function playSound(name: SoundName) {
  if (!enabled()) return;
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime + 0.01;
  switch (name) {
    case "correct":
      note(ctx, E5, t, 0.18, 0.12);
      note(ctx, C6, t + 0.09, 0.32, 0.12);
      break;
    case "wrong":
      note(ctx, 220, t, 0.22, 0.07, "triangle");
      note(ctx, 196, t + 0.12, 0.3, 0.06, "triangle");
      break;
    case "task":
      note(ctx, G5, t, 0.14, 0.1);
      note(ctx, C6, t + 0.08, 0.14, 0.1);
      note(ctx, E6, t + 0.16, 0.34, 0.1);
      break;
    case "complete":
      [C5, E5, G5, C6].forEach((f, i) => note(ctx, f, t + i * 0.11, 0.3, 0.11));
      note(ctx, E6, t + 0.44, 0.7, 0.1);
      note(ctx, C6, t + 0.44, 0.7, 0.07);
      break;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useSoundEnabled() {
  return useSyncExternalStore(subscribe, enabled, () => true);
}

/** Small speaker button that turns feedback sounds on and off. */
export function SoundToggle({ className = "" }: { className?: string }) {
  const on = useSoundEnabled();
  return (
    <button
      type="button"
      onClick={() => {
        setSoundEnabled(!on);
        if (!on) playSound("correct");
      }}
      aria-pressed={on}
      aria-label={on ? "Turn sounds off" : "Turn sounds on"}
      title={on ? "Sounds on" : "Sounds off"}
      className={`inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-muted transition hover:border-emerald-500/50 hover:text-foreground ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5 6 9H3v6h3l5 4V5z" />
        {on ? (
          <>
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            <path d="M18.5 5.5a9 9 0 0 1 0 13" />
          </>
        ) : (
          <path d="m16 9 5 6m0-6-5 6" />
        )}
      </svg>
      {on ? "Sound on" : "Sound off"}
    </button>
  );
}

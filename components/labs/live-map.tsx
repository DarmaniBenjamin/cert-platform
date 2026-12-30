"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Lab } from "@/lib/netsim/lab";
import { TopologyDiagram } from "@/components/labs/topology-diagram";

/**
 * The live topology, floating in the corner of the lab console so pings can be watched while
 * typing. It can be hidden to a small button; when hidden, it pops up by itself while a ping
 * runs and for a few seconds after.
 */

const PREF = "passpath:live-map";
/** How long the map stays up after a ping finishes on the terminal. */
const POP_SECONDS = 4;
/** Wide and tall enough for the map to sit over the terminal without hiding the prompt. */
const roomy = () => window.innerWidth >= 1024 && window.innerHeight >= 760;

export function LiveMap({ lab, defaultOpen = true }: { lab: Lab; defaultOpen?: boolean }) {
  useSyncExternalStore(lab.subscribe, () => lab.version, () => lab.version);
  const [pinned, setPinned] = useState(defaultOpen);
  const [popUntil, setPopUntil] = useState(0);
  const seq = lab.lastPing?.seq ?? 0;
  // When the ping's last echo is printed (the console sends this just after the ping runs).
  const echoes = lab.lastPing?.echoes;
  const lastEcho = echoes?.length ? Math.min(echoes[echoes.length - 1].end, lab.lastPing?.stoppedAt ?? Infinity) : 0;

  useEffect(() => {
    // The NOC shift has its own monitoring, so its map starts hidden and only pops up for pings.
    if (!defaultOpen) return;
    // Remembered choice; on small screens the map starts hidden so it doesn't cover the terminal.
    try {
      const saved = window.localStorage.getItem(PREF);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPinned(saved ? saved === "1" : roomy());
    } catch {
      setPinned(roomy());
    }
  }, [defaultOpen]);

  useEffect(() => {
    if (!seq) return;
    // Stay up while the ping runs on the terminal, then a few seconds more.
    const wait = Math.max(lastEcho - performance.now(), 0) + POP_SECONDS * 1000;
    const until = Date.now() + wait;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPopUntil(until);
    const timer = setTimeout(() => setPopUntil((current) => (current === until ? 0 : current)), wait);
    return () => clearTimeout(timer);
  }, [seq, lastEcho]);

  const choose = (value: boolean) => {
    setPinned(value);
    setPopUntil(0);
    try {
      window.localStorage.setItem(PREF, value ? "1" : "0");
    } catch {
      /* private browsing: the choice lasts for this visit */
    }
  };

  const open = pinned || popUntil > 0;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => choose(true)}
        className="absolute right-3 top-3 z-20 rounded-lg border border-emerald-400/30 bg-[#0b1110]/90 px-2.5 py-1 text-[0.6875rem] font-semibold text-emerald-200 shadow-lg backdrop-blur transition hover:border-emerald-400"
      >
        Show topology
      </button>
    );
  }
  return (
    <div
      className="absolute right-3 top-3 z-20 w-[15.5rem] overflow-hidden rounded-xl border border-emerald-400/25 bg-white/95 shadow-2xl backdrop-blur sm:w-[18rem] xl:w-[22rem] dark:bg-[#101816]/95"
      // Never taller than the terminal it floats over: the diagram is about 1.73 times as wide as it is tall.
      style={{ maxWidth: "calc((var(--lab-screen, 31.1111rem) - 3.25rem) * 1.73)" }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-2.5 py-1.5">
        <span className="text-[0.625rem] font-semibold tracking-widest text-emerald-700 dark:text-emerald-300">LIVE TOPOLOGY</span>
        {pinned ? (
          <button type="button" onClick={() => choose(false)} className="rounded px-1.5 text-xs text-muted transition hover:bg-foreground/10 hover:text-foreground" aria-label="Hide the live topology">
            Hide
          </button>
        ) : (
          <button type="button" onClick={() => choose(true)} className="rounded px-1.5 text-xs font-medium text-emerald-700 transition hover:bg-foreground/10 dark:text-emerald-300">
            Keep open
          </button>
        )}
      </div>
      <TopologyDiagram lab={lab} className="[&_figcaption]:hidden" />
    </div>
  );
}

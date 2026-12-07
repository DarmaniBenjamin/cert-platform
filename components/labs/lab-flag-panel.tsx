"use client";

import { useEffect, useRef, useState } from "react";
import type { Lab } from "@/lib/netsim/lab";
import type { LabSpec } from "@/lib/netsim/labs";
import { markCompleted } from "@/components/labs/progress-store";
import { playSound } from "@/components/ui/sounds";

const MONO = {
  fontFamily: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

type Reveal =
  | { state: "locked" }
  | { state: "checking" }
  | { state: "failed"; message: string }
  | { state: "revealed"; flag: string };

type FlagResult = "idle" | "checking" | "correct" | "wrong" | "error";

/**
 * Capture-the-flag state for a lab: the server re-grades the network before it
 * releases the flag, and checks the flag the student pastes back in.
 * (Moved unchanged out of lab-workspace.tsx so lessons can share it.)
 *
 * `recordStandalone` (default true) saves an accepted flag as standalone lab
 * progress, exactly as before. Lessons pass false so a lesson's copy of a lab
 * never changes the student's standalone LabProgress.
 */
export function useLabFlag(spec: LabSpec, options: { recordStandalone?: boolean; onAccepted?: () => void } = {}) {
  const { recordStandalone = true, onAccepted } = options;
  const [reveal, setReveal] = useState<Reveal>({ state: "locked" });
  const [flagInput, setFlagInput] = useState("");
  const [flagResult, setFlagResult] = useState<FlagResult>("idle");
  const [copied, setCopied] = useState(false);

  /** Call after every console change: asks for the flag once every task passes. */
  function maybeRequest(lab: Lab) {
    if (reveal.state !== "revealed" && reveal.state !== "checking" && lab.progress().every(Boolean)) {
      void requestFlag(lab);
    }
  }

  /** Ask the server to re-grade the network; it only returns the flag if every task passes. */
  async function requestFlag(lab: Lab) {
    setReveal({ state: "checking" });
    try {
      const response = await fetch(`/api/labs/${spec.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot: lab.snapshot() }),
      });
      const data = await response.json();
      if (response.ok && data.completed && data.flag) setReveal({ state: "revealed", flag: data.flag });
      else setReveal({ state: "failed", message: data.error ?? "The server could not confirm every task. Keep going and try again." });
    } catch {
      setReveal({ state: "failed", message: "Network error while verifying the lab." });
    }
  }

  async function submitFlag() {
    if (!flagInput.trim()) return;
    setFlagResult("checking");
    try {
      const response = await fetch(`/api/labs/${spec.id}/flag`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flag: flagInput }),
      });
      const data = await response.json();
      if (!response.ok) setFlagResult("error");
      else if (data.correct) {
        if (recordStandalone) {
          markCompleted(spec.id);
          // Save completion to the signed-in student's account as well as this browser.
          await fetch("/api/student/progress/lab", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ labId: spec.id }),
          });
        }
        setFlagResult("correct");
        playSound("complete");
        onAccepted?.();
      } else {
        playSound("wrong");
        setFlagResult("wrong");
      }
    } catch {
      setFlagResult("error");
    }
  }

  async function copyFlag(flag: string) {
    try {
      await navigator.clipboard.writeText(flag);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  function reset() {
    setReveal({ state: "locked" });
  }

  return { reveal, flagInput, setFlagInput, flagResult, setFlagResult, copied, maybeRequest, submitFlag, copyFlag, reset };
}

export type LabFlag = ReturnType<typeof useLabFlag>;

/** The flag bar shown directly above the lab terminal. */
/**
 * Plays a chime when the student's own commands complete a task. Progress that
 * appears right after the page opens is restored work, so it stays quiet.
 */
function useTaskSounds(doneCount: number, taskCount: number) {
  const previous = useRef(doneCount);
  const mountedAt = useRef<number | null>(null);
  useEffect(() => {
    mountedAt.current ??= Date.now();
    const settled = Date.now() - mountedAt.current > 2500;
    if (settled && doneCount > previous.current) playSound(doneCount === taskCount ? "complete" : "task");
    previous.current = doneCount;
  }, [doneCount, taskCount]);
}

export function LabFlagPanel({ flag, doneCount, taskCount }: { flag: LabFlag; doneCount: number; taskCount: number }) {
  const { reveal, flagInput, setFlagInput, flagResult, setFlagResult, copied, submitFlag, copyFlag } = flag;
  useTaskSounds(doneCount, taskCount);

  return (
    <section className="rounded-2xl border border-white/10 bg-[#111a17] p-4 text-white shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-semibold tracking-widest text-emerald-400">CAPTURE THE FLAG</p>
        <span className="text-[11px] text-white/50">
          {flagResult === "correct" ? "Lab completed" : `${doneCount}/${taskCount} tasks complete`}
        </span>
      </div>

      {reveal.state === "revealed" && (
        <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
          <p className="text-xs font-semibold text-emerald-300">Lab complete — your flag</p>
          <div className="mt-2 flex items-center gap-2">
            <code style={MONO} className="min-w-0 flex-1 break-all text-xs text-emerald-200">
              {reveal.flag}
            </code>
            <button
              type="button"
              onClick={() => copyFlag(reveal.flag)}
              className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-emerald-400"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
      {reveal.state === "checking" && <p className="mt-3 text-xs text-white/50">Verifying your network…</p>}
      {reveal.state === "failed" && <p className="mt-3 text-xs text-amber-300">{reveal.message}</p>}

      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submitFlag();
        }}
      >
        <input
          value={flagInput}
          onChange={(event) => {
            setFlagInput(event.target.value);
            if (flagResult !== "checking") setFlagResult("idle");
          }}
          placeholder="PACKETWISE{...}"
          spellCheck={false}
          autoComplete="off"
          aria-label="Flag"
          style={MONO}
          className={`min-w-0 flex-1 rounded-lg border bg-black/30 px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/30 focus:border-emerald-500 ${
            flagResult === "correct" ? "border-emerald-500" : flagResult === "wrong" ? "border-red-400" : "border-white/15"
          }`}
        />
        <button
          type="submit"
          disabled={!flagInput.trim() || flagResult === "checking" || flagResult === "correct"}
          className="shrink-0 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {flagResult === "checking" ? "Checking…" : "Submit flag"}
        </button>
      </form>
      {flagResult === "correct" && <p className="mt-2 text-xs font-semibold text-emerald-300">✓ Flag accepted — lab completed</p>}
      {flagResult === "wrong" && <p className="mt-2 text-xs text-red-400">Incorrect flag. Check it and try again.</p>}
      {flagResult === "error" && <p className="mt-2 text-xs text-red-400">Could not check the flag. Try again.</p>}
    </section>
  );
}

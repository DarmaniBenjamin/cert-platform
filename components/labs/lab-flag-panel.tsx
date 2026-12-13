"use client";

import { useEffect, useRef, useState } from "react";
import type { Lab } from "@/lib/netsim/lab";
import type { LabSpec } from "@/lib/netsim/labs";
import { markCompleted } from "@/components/labs/progress-store";
import { playSound } from "@/components/ui/sounds";

const MONO = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

/** The flag box's input, so the "lab complete" card can send the student to it. */
export const FLAG_INPUT_ID = "lab-flag-input";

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
export function useLabFlag(
  spec: LabSpec,
  options: { recordStandalone?: boolean; onAccepted?: () => void; onShowFlagBox?: () => void; manual?: boolean } = {}
) {
  // manual: the flag is only asked for with requestNow (a lesson's "finish lab" command),
  // never by itself as soon as the tasks pass.
  const { recordStandalone = true, onAccepted, onShowFlagBox, manual = false } = options;
  const [reveal, setReveal] = useState<Reveal>({ state: "locked" });
  const [flagInput, setFlagInput] = useState("");
  const [flagResult, setFlagResult] = useState<FlagResult>("idle");
  const [copied, setCopied] = useState(false);

  /** Call after every console change: asks for the flag once every task passes. */
  function maybeRequest(lab: Lab) {
    if (manual) return;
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

  /** Ask for the flag now (the "finish lab" command); the server still re-grades the network. */
  function requestNow(lab: Lab) {
    if (reveal.state === "revealed" || reveal.state === "checking") return;
    void requestFlag(lab);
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
            // The server checks the flag again before it records the lab as finished.
            body: JSON.stringify({ labId: spec.id, flag: flagInput }),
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

  /**
   * Put the cursor in the flag box (the card stays until the flag is accepted). In a lesson the
   * box is in the lesson's last section, so `onShowFlagBox` opens it first and this waits for it.
   */
  function goToFlagBox() {
    onShowFlagBox?.();
    let tries = 0;
    const focus = () => {
      const input = document.getElementById(FLAG_INPUT_ID) as HTMLInputElement | null;
      if (!input && tries++ < 20) return void setTimeout(focus, 50);
      input?.scrollIntoView({ behavior: "smooth", block: "center" });
      input?.focus({ preventScroll: true });
    };
    requestAnimationFrame(focus);
  }

  // The "lab complete" card stays over the terminal until the flag is accepted.
  const showCard = reveal.state === "revealed" && flagResult !== "correct";

  return {
    reveal,
    flagInput,
    setFlagInput,
    flagResult,
    setFlagResult,
    copied,
    maybeRequest,
    requestNow,
    submitFlag,
    copyFlag,
    reset,
    showCard,
    goToFlagBox,
  };
}

export type LabFlag = ReturnType<typeof useLabFlag>;

/**
 * Plays a chime when the student's own commands complete a task. Progress that
 * appears right after the page opens is restored work, so it stays quiet.
 */
export function useTaskSounds(doneCount: number, taskCount: number, enabled = true) {
  const previous = useRef(doneCount);
  const mountedAt = useRef<number | null>(null);
  useEffect(() => {
    mountedAt.current ??= Date.now();
    const settled = Date.now() - mountedAt.current > 2500;
    if (enabled && settled && doneCount > previous.current) playSound(doneCount === taskCount ? "complete" : "task");
    previous.current = doneCount;
  }, [doneCount, taskCount, enabled]);
}

/**
 * Where the student hands in the flag: at the bottom of the lab instructions, or in a
 * lesson, at the end of the lesson in place of the "Complete lesson" button. It is only
 * the box and the Submit button; the flag itself is on the "lab complete" card over the
 * terminal, and an accepted flag opens the full-screen completion card.
 *
 * In a lesson the task sounds are played by the lab pane instead (`sounds={false}`),
 * because this box is only on the page while the lesson's last section is open.
 */
export function LabFlagPanel({
  flag,
  doneCount,
  taskCount,
  sounds = true,
}: {
  flag: LabFlag;
  doneCount: number;
  taskCount: number;
  sounds?: boolean;
}) {
  const { flagInput, setFlagInput, flagResult, setFlagResult, submitFlag } = flag;
  useTaskSounds(doneCount, taskCount, sounds);
  const done = flagResult === "correct";

  return (
    <section className={`rounded-lg border bg-surface p-4 ${done ? "border-emerald-500/50" : "border-border"}`}>
      {done ? (
        <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">✓ Lab completed</p>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submitFlag();
          }}
        >
          <input
            id={FLAG_INPUT_ID}
            value={flagInput}
            onChange={(event) => {
              setFlagInput(event.target.value);
              if (flagResult !== "checking") setFlagResult("idle");
            }}
            placeholder="PASSPATH{...}"
            spellCheck={false}
            autoComplete="off"
            aria-label="Flag"
            style={MONO}
            className={`min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm outline-none transition placeholder:text-muted/60 focus:border-emerald-500 ${
              flagResult === "wrong" ? "border-red-400" : "border-border"
            }`}
          />
          <button
            type="submit"
            disabled={!flagInput.trim() || flagResult === "checking"}
            className="shrink-0 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {flagResult === "checking" ? "Checking…" : "Submit"}
          </button>
        </form>
      )}
      {flagResult === "wrong" && <p className="mt-2 text-xs text-red-500">That flag isn&apos;t right. Check it and try again.</p>}
      {flagResult === "error" && <p className="mt-2 text-xs text-red-500">Couldn&apos;t check the flag. Try again.</p>}
    </section>
  );
}

/**
 * Shown in the middle of the blurred terminal once every task passes: the flag and a
 * Copy button, nothing else. Copying also takes the student to the flag box (in a lesson,
 * that opens the lesson's last section). The card goes away once the flag is accepted.
 */
export function LabCompleteCard({ flag }: { flag: LabFlag }) {
  const { reveal, copied, copyFlag, goToFlagBox } = flag;
  if (reveal.state !== "revealed") return null;
  return (
    <div role="dialog" aria-label="Lab complete" className="w-full max-w-sm rounded-lg border border-emerald-500/40 bg-[#111a17]/95 p-6 text-center shadow-2xl">
      <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500 text-xl font-bold text-black">
        ✓
      </span>
      <h3 className="mt-4 font-display text-2xl text-white">Lab complete</h3>
      <div className="mt-4 flex items-center gap-2 rounded-md border border-white/10 bg-black/40 p-2 text-left">
        <code style={MONO} className="min-w-0 flex-1 break-all px-1 text-xs text-emerald-200">
          {reveal.flag}
        </code>
        <button
          type="button"
          onClick={async () => {
            await copyFlag(reveal.flag);
            goToFlagBox();
          }}
          className="shrink-0 rounded bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-emerald-400"
        >
          {copied ? "Copied" : "Copy flag"}
        </button>
      </div>
    </div>
  );
}

/**
 * Under a lab's last task once its network is ready: the tests the student still has to
 * run themselves before the lab counts as finished.
 */
export function ProofNote({ items }: { items: { from: string; command: string }[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-800 dark:text-amber-300">
      <p>The network is ready. Run the test yourself to finish the lab:</p>
      <ul style={MONO} className="mt-1 space-y-0.5">
        {items.map((item) => (
          <li key={item.from + item.command}>
            {item.from}: <span className="font-semibold">{item.command}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

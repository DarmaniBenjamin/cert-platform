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
export function useLabFlag(spec: LabSpec, options: { recordStandalone?: boolean; onAccepted?: () => void; onShowFlagBox?: () => void } = {}) {
  const { recordStandalone = true, onAccepted, onShowFlagBox } = options;
  const [reveal, setReveal] = useState<Reveal>({ state: "locked" });
  const [flagInput, setFlagInput] = useState("");
  const [flagResult, setFlagResult] = useState<FlagResult>("idle");
  const [copied, setCopied] = useState(false);
  // The "lab complete" card over the terminal; closed by the student, shown again after a reset.
  const [cardClosed, setCardClosed] = useState(false);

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
    setCardClosed(false);
  }

  /**
   * Close the card and put the cursor in the flag box. In a lesson the box is in the
   * lesson's last section, so `onShowFlagBox` opens it first and this waits for it to appear.
   */
  function goToFlagBox() {
    setCardClosed(true);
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

  const showCard = reveal.state === "revealed" && !cardClosed && flagResult !== "correct";

  return {
    reveal,
    flagInput,
    setFlagInput,
    flagResult,
    setFlagResult,
    copied,
    maybeRequest,
    submitFlag,
    copyFlag,
    reset,
    showCard,
    closeCard: () => setCardClosed(true),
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
 * lesson, at the end of the lesson in place of the "Complete lesson" button.
 * The flag itself is shown on the "lab complete" card over the terminal.
 *
 * In a lesson the task sounds are played by the lab pane instead (`sounds={false}`),
 * because this box is only on the page while the lesson's last section is open.
 * `onGetFlag` adds a button for a lab that already passes (work restored from an
 * earlier visit), since the flag is otherwise only requested after a command.
 */
export function LabFlagPanel({
  flag,
  doneCount,
  taskCount,
  lesson = false,
  sounds = true,
  onGetFlag,
}: {
  flag: LabFlag;
  doneCount: number;
  taskCount: number;
  lesson?: boolean;
  sounds?: boolean;
  onGetFlag?: () => void;
}) {
  const { reveal, flagInput, setFlagInput, flagResult, setFlagResult, copied, submitFlag, copyFlag } = flag;
  useTaskSounds(doneCount, taskCount, sounds);
  const done = flagResult === "correct";
  const allPass = taskCount > 0 && doneCount === taskCount;

  return (
    <section className={`rounded-lg border bg-surface p-5 ${done ? "border-emerald-500/50" : "border-border"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg">Submit your flag</h2>
        <span className="font-mono text-[0.6875rem] text-muted">{done ? "lab completed" : `${doneCount}/${taskCount} tasks`}</span>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted">
        {done
          ? lesson
            ? "Flag accepted. The lab and this lesson are complete."
            : "Flag accepted. This lab is marked as complete."
          : reveal.state === "revealed"
            ? `Every task passes. Paste the flag from the terminal here${lesson ? " to complete the lab and this lesson" : ""}.`
            : lesson
              ? "Finish every lab task and the terminal gives you a flag. Paste it here to complete the lab and this lesson."
              : "Finish every task and the terminal gives you a flag. Paste it here to complete the lab."}
      </p>

      {onGetFlag && allPass && reveal.state === "locked" && !done && (
        <button type="button" onClick={onGetFlag} className="text-link mt-3 text-xs font-semibold">
          Every task already passes: get my flag
        </button>
      )}

      {reveal.state === "revealed" && !done && (
        <p className="mt-3 flex items-center gap-2 text-xs">
          <code style={MONO} className="min-w-0 flex-1 truncate rounded bg-surface-secondary px-2 py-1 text-foreground">
            {reveal.flag}
          </code>
          <button type="button" onClick={() => copyFlag(reveal.flag)} className="text-link shrink-0">
            {copied ? "Copied" : "Copy"}
          </button>
        </p>
      )}
      {reveal.state === "checking" && <p className="mt-3 text-xs text-muted">Checking your network…</p>}
      {reveal.state === "failed" && <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">{reveal.message}</p>}

      {!done && (
        <form
          className="mt-4 flex gap-2"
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
      {done && <p className="mt-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400">✓ Lab completed</p>}
      {flagResult === "wrong" && <p className="mt-2 text-xs text-red-500">That flag isn&apos;t right. Check it and try again.</p>}
      {flagResult === "error" && <p className="mt-2 text-xs text-red-500">Couldn&apos;t check the flag. Try again.</p>}
    </section>
  );
}

/** Shown in the middle of the blurred terminal once every task passes, like the Start lab card. */
export function LabCompleteCard({ flag, title, where = "in “Submit your flag” at the bottom of the lab instructions" }: { flag: LabFlag; title: string; where?: string }) {
  const { reveal, copied, copyFlag, goToFlagBox, closeCard } = flag;
  if (reveal.state !== "revealed") return null;
  return (
    <div role="dialog" aria-label="Lab complete" className="w-full max-w-sm rounded-lg border border-emerald-500/40 bg-[#111a17]/95 p-6 text-center shadow-2xl">
      <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500 text-xl font-bold text-black">
        ✓
      </span>
      <h3 className="mt-4 font-display text-2xl text-white">Lab complete</h3>
      <p className="mt-1 text-xs leading-5 text-white/60">Every task in &ldquo;{title}&rdquo; passes. Here&apos;s your flag:</p>
      <div className="mt-4 flex items-center gap-2 rounded-md border border-white/10 bg-black/40 p-2 text-left">
        <code style={MONO} className="min-w-0 flex-1 break-all px-1 text-xs text-emerald-200">
          {reveal.flag}
        </code>
        <button
          type="button"
          onClick={() => copyFlag(reveal.flag)}
          className="shrink-0 rounded bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-emerald-400"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-4 text-[0.6875rem] leading-5 text-white/50">Paste it {where}.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={goToFlagBox}
          className="rounded-md bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-emerald-400"
        >
          Go to the flag box
        </button>
        <button
          type="button"
          onClick={closeCard}
          className="rounded-md border border-white/15 px-4 py-2.5 text-sm text-white/70 transition hover:border-white/40 hover:text-white"
        >
          Keep exploring
        </button>
      </div>
    </div>
  );
}

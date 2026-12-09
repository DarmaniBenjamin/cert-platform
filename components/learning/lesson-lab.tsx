"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import type { LabSpec } from "@/lib/netsim/labs";
import { LabConsole } from "@/components/labs/lab-console";
import { LabCompleteCard, LabFlagPanel, useLabFlag, useTaskSounds } from "@/components/labs/lab-flag-panel";
import { labStateKey, useStored, writeStored } from "@/components/learning/lesson-store";
import { TopologyDiagram } from "@/components/labs/topology-diagram";

export type SavedLab = { snapshot: LabSnapshot; savedAt: number };

/** student: saved to the account · guest: saved in this browser · preview: not saved. */
export type LessonMode = "student" | "guest" | "preview";

function parseSaved(raw: string | null): SavedLab | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return value && typeof value.snapshot === "object" && typeof value.savedAt === "number" ? value : null;
  } catch {
    return null;
  }
}

/** Rebuild a lab from a saved snapshot and put each console at a clean prompt. */
function restore(spec: LabSpec, saved: SavedLab) {
  const lab = Lab.fromSnapshot(spec, saved.snapshot);
  for (const id of lab.order) {
    const dev = lab.device(id);
    if (!dev.ios) continue;
    dev.pending = null;
    dev.ios.session.mode = "user";
    dev.screen = ["", `${lab.hostname(id)}: your saved configuration has been restored.`, ""];
  }
  return lab;
}

export type ServerCheck = "idle" | "checking" | "ok" | "failed";

/**
 * Runs one of the existing simulator labs inside a lesson. The lab, console,
 * grading and flag are the same ones the /labs pages use. What this adds is a
 * lesson-scoped save: the configuration is stored per lesson (in the account
 * through /api/student/lessons/[id]/lab, and in this browser), never in the
 * standalone lab's progress.
 */
export function useLessonLab(opts: {
  lessonId: string;
  spec: LabSpec;
  required: number[];
  mode: LessonMode;
  serverSaved: SavedLab | null;
  serverCompleted: boolean;
  /** The flag was accepted (only used when the flag box is in the lesson). */
  onFlagAccepted?: () => void;
  /** Show the lesson's flag box: switch to the lesson and open its last section. */
  onShowFlagBox?: () => void;
}) {
  const { lessonId, spec, required, mode, serverSaved } = opts;
  // A lesson that needs every task of the lab is finished with the lab's flag, in place of the
  // "Complete lesson" button. A lesson that uses only some tasks never gets a flag, so it keeps the button.
  const flagInLesson = required.length === spec.tasks.length;
  const key = labStateKey(lessonId, spec.id);
  const raw = useStored(key);
  const localSaved = useMemo(() => (mode === "preview" ? null : parseSaved(raw)), [raw, mode]);
  // The newest copy wins, so work done on another device is picked up.
  const saved = serverSaved && (!localSaved || serverSaved.savedAt >= localSaved.savedAt) ? serverSaved : localSaved;

  const [lab, setLab] = useState<Lab | null>(null);
  const [, setVersion] = useState(0);
  const [consoleKey, setConsoleKey] = useState(0);
  const [serverCheck, setServerCheck] = useState<ServerCheck>("idle");
  const flag = useLabFlag(spec, {
    recordStandalone: false,
    onAccepted: flagInLesson ? opts.onFlagAccepted : undefined,
    onShowFlagBox: flagInLesson ? opts.onShowFlagBox : undefined,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Lab | null>(null);

  // Before the student starts, show the saved network (or a fresh one) so task status is visible.
  const idleLab = useMemo(() => {
    if (lab) return null;
    try {
      return saved ? restore(spec, saved) : new Lab(spec);
    } catch {
      return new Lab(spec);
    }
  }, [lab, saved, spec]);

  const active = lab ?? idleLab!;
  const started = lab !== null;
  const progress = active.progress();

  async function sync(current: Lab, keepalive = false) {
    const snapshot = current.snapshot();
    if (mode === "student") {
      // Saved to the account; the server re-grades the snapshot and decides completion.
      setServerCheck((value) => (value === "ok" ? value : "checking"));
      try {
        const response = await fetch(`/api/student/lessons/${lessonId}/lab`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snapshot }),
          keepalive,
        });
        const data = await response.json();
        if (!response.ok) setServerCheck("failed");
        else setServerCheck(data.completedAt ? "ok" : data.completed ? "ok" : "idle");
      } catch {
        setServerCheck("failed");
      }
      return;
    }
    // Guests and admin preview: ask the server to grade, nothing is recorded.
    const now = current.progress();
    if (!required.every((index) => now[index])) {
      setServerCheck("idle");
      return;
    }
    setServerCheck("checking");
    try {
      const response = await fetch(`/api/labs/${spec.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot }),
      });
      const data = await response.json();
      const ok = response.ok && Array.isArray(data.progress) && required.every((index) => data.progress[index] === true);
      setServerCheck(ok ? "ok" : "failed");
    } catch {
      setServerCheck("failed");
    }
  }

  function scheduleSync(current: Lab) {
    pending.current = current;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      pending.current = null;
      void sync(current);
    }, 1200);
  }

  // Leaving the lesson: send any unsaved work straight away.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (pending.current && mode === "student") {
        void fetch(`/api/student/lessons/${lessonId}/lab`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snapshot: pending.current.snapshot() }),
          keepalive: true,
        }).catch(() => undefined);
      }
    },
    [lessonId, mode]
  );

  function start() {
    setLab(active);
    setConsoleKey((value) => value + 1);
  }

  function onChange() {
    if (!lab) return;
    setVersion((value) => value + 1);
    if (mode !== "preview") writeStored(key, JSON.stringify({ snapshot: lab.snapshot(), savedAt: Date.now() }));
    flag.maybeRequest(lab);
    scheduleSync(lab);
  }

  function reset() {
    const fresh = new Lab(spec);
    setLab(fresh);
    setConsoleKey((value) => value + 1);
    flag.reset();
    if (mode !== "preview") writeStored(key, null);
    // The account copy is replaced with the fresh network (completion already earned is kept).
    if (mode === "student") scheduleSync(fresh);
  }

  // Lesson lab completion as recorded by the server (earlier visit) or confirmed now.
  const verified = opts.serverCompleted || serverCheck === "ok";

  return { lab: active, started, progress, saved, flag, flagInLesson, consoleKey, serverCheck, verified, start, onChange, reset, mode };
}

export type LessonLabState = ReturnType<typeof useLessonLab>;

export function LessonLabPanel({ state }: { state: LessonLabState }) {
  const { lab, started, progress, saved, flag, flagInLesson, consoleKey, start, onChange, reset, mode } = state;
  // With the flag box in the lesson, the task chimes are played here, where the lab always is.
  useTaskSounds(progress.filter(Boolean).length, progress.length, flagInLesson);
  return (
    <div className="space-y-3">
      {mode === "preview" && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300">
          Preview: the lab works exactly as students see it, but nothing is saved.
        </p>
      )}
      {saved && !started && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          Welcome back — your saved configuration from{" "}
          {new Date(saved.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} will be restored when you start the lab.
        </p>
      )}
      <LabConsole
        key={consoleKey}
        lab={lab}
        onChange={onChange}
        started={started}
        onStart={start}
        onReset={reset}
        overlay={
          flag.showCard ? (
            <LabCompleteCard flag={flag} title={lab.spec.title} where={flagInLesson ? "in the flag box at the end of the lesson to complete the lab and the lesson" : undefined} />
          ) : null
        }
      />
      {/* The diagram goes under the terminal, so the terminal is the first thing in the lab pane. */}
      <details className="group rounded-xl border border-border bg-surface" open>
        <summary className="cursor-pointer select-none px-4 py-2.5 text-xs font-semibold text-muted">Network diagram</summary>
        <TopologyDiagram lab={lab} className="border-t border-border px-2 pb-2" />
      </details>
      {!flagInLesson && <LabFlagPanel flag={flag} doneCount={progress.filter(Boolean).length} taskCount={progress.length} />}
    </div>
  );
}

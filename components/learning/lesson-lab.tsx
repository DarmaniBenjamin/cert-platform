"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import type { LabSpec } from "@/lib/netsim/labs";
import { LabConsole } from "@/components/labs/lab-console";
import { LiveMap } from "@/components/labs/live-map";
import { LabCompleteCard, useLabFlag, useTaskSounds } from "@/components/labs/lab-flag-panel";
import { labStateKey, useStored, writeStored } from "@/components/learning/lesson-store";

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
  /** Lesson questions not yet answered correctly; "finish lab" waits until this is 0. */
  unanswered?: number;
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
    // In a lesson the flag comes from the "finish lab" command, once the questions are answered too.
    manual: flagInLesson,
  });
  const unanswered = opts.unanswered ?? 0;
  // The device the student typed "finish lab" on, where the flag (or the server's answer) is printed.
  const finishedOn = useRef<string | null>(null);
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
        // No connection: the work is already in this browser. Send it again shortly, or as soon as
        // the connection is back, unless a newer change has been queued in the meantime.
        setServerCheck("failed");
        const again = () => {
          window.removeEventListener("online", again);
          if (!pending.current && !keepalive) scheduleSync(current);
        };
        window.addEventListener("online", again);
        setTimeout(again, 8000);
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

  // Closing or hiding the tab: send any unsaved work straight away.
  useEffect(() => {
    const flush = () => {
      if (!pending.current || mode !== "student") return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const current = pending.current;
      pending.current = null;
      void sync(current, JSON.stringify(current.snapshot()).length < 60_000);
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hidden);
    };
  });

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
    // Work saved in this browser but never sent (the connection dropped or the tab closed) goes to the account now.
    if (mode === "student" && saved && saved === localSaved && (!serverSaved || localSaved.savedAt > serverSaved.savedAt)) scheduleSync(active);
    // Restored work that already passes every task (proof pings included) gets its flag straight away.
    flag.maybeRequest(active);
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

  // "finish lab" asked the server: print what it said on the device the command was typed on.
  const reveal = flag.reveal;
  useEffect(() => {
    const device = finishedOn.current;
    if (!lab || !device || (reveal.state !== "revealed" && reveal.state !== "failed")) return;
    finishedOn.current = null;
    lab.print(device, reveal.state === "revealed" ? flagLines(reveal.flag) : [`% ${reveal.message}`, ""]);
  }, [reveal, lab]);

  /** The "finish lab" command: every task and every lesson question first, then the flag. */
  function finish(device: string): string[] {
    const now = active.progress();
    const done = now.filter(Boolean).length;
    if (done < now.length) {
      return [`% The lab isn't finished yet: ${done} of ${now.length} tasks done.`, `% Complete the remaining tasks, then type "finish lab" again.`, ""];
    }
    if (unanswered > 0) {
      return [
        `% All ${now.length} lab tasks are done.`,
        `% ${unanswered} lesson question${unanswered === 1 ? "" : "s"} still need${unanswered === 1 ? "s" : ""} an answer. Answer ${unanswered === 1 ? "it" : "them"} in the lesson,`,
        `% then type "finish lab" again to get your flag.`,
        "",
      ];
    }
    if (reveal.state === "revealed") return flagLines(reveal.flag);
    finishedOn.current = device;
    flag.requestNow(active);
    return ["All tasks and questions are done. Checking your network with the server...", ""];
  }

  // Lesson lab completion as recorded by the server (earlier visit) or confirmed now.
  const verified = opts.serverCompleted || serverCheck === "ok";

  return { lab: active, started, progress, saved, flag, flagInLesson, consoleKey, serverCheck, verified, start, onChange, reset, mode, finish, unanswered };
}

export type LessonLabState = ReturnType<typeof useLessonLab>;

function flagLines(value: string) {
  return ["", "Lab complete. Your flag:", "", `    ${value}`, "", "Paste it in the flag box at the end of the lesson to finish.", ""];
}

export function LessonLabPanel({ state }: { state: LessonLabState }) {
  const { lab, started, progress, saved, flag, flagInLesson, consoleKey, start, onChange, reset, mode, finish, unanswered } = state;
  // Every task passes but the flag hasn't been asked for yet: say how to finish.
  const readyToFinish = flagInLesson && started && progress.every(Boolean) && flag.reveal.state !== "revealed" && flag.flagResult !== "correct";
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
      {readyToFinish && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs leading-5 text-emerald-800 dark:text-emerald-200">
          {unanswered > 0 ? (
            <>
              All lab tasks done. Answer the lesson&apos;s remaining {unanswered === 1 ? "question" : `${unanswered} questions`}, then type{" "}
              <code className="rounded bg-emerald-500/15 px-1 font-semibold">finish lab</code> in the terminal to get your flag.
            </>
          ) : (
            <>
              All lab tasks and questions done. Type <code className="rounded bg-emerald-500/15 px-1 font-semibold">finish lab</code> in the terminal to get your flag.
            </>
          )}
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
          // Only a lesson that uses every task of the lab ends with its flag (pasted in the lesson's
          // finish step). A lesson that uses some of the tasks has no flag box, so no flag card either.
          flagInLesson && flag.showCard ? (
            <LabCompleteCard flag={flag} />
          ) : null
        }
        corner={<LiveMap lab={lab} />}
        onFinish={flagInLesson ? finish : undefined}
        // Sized by the lesson page to fit the window (see lesson-body), so the prompt is always on screen.
        screenHeight="h-[var(--lab-screen,31.1111rem)]"
      />
    </div>
  );
}

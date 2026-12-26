"use client";

/**
 * The exam simulator's proctor: a check-in before the exam, a pause screen when the student leaves
 * full screen or switches to another tab or window, and the line about it on the result. Like an
 * online proctored exam, leaving counts as a strike and the third one ends the sitting.
 */

export const MAX_STRIKES = 3;

export type PauseReason = "fullscreen" | "tab" | "focus" | "resume";

const REASON: Record<PauseReason, string> = {
  fullscreen: "You left full screen.",
  tab: "You switched to another tab or app.",
  focus: "You clicked outside the exam window.",
  resume: "Your exam is ready to continue.",
};

export const fullscreenSupported = () => typeof document !== "undefined" && !!document.fullscreenEnabled;
export const isFullscreen = () => typeof document !== "undefined" && !!document.fullscreenElement;
export function enterFullscreen() {
  if (!fullscreenSupported() || isFullscreen()) return;
  document.documentElement.requestFullscreen?.().catch(() => undefined);
}
export function leaveFullscreen() {
  if (isFullscreen()) document.exitFullscreen?.().catch(() => undefined);
}

const RULES = [
  "I'm in a quiet room on my own, and my desk is clear.",
  "I've closed my other apps and browser tabs, and I won't look anything up.",
  "I understand the exam runs full screen. Leaving full screen, switching tabs or apps, or clicking outside the window pauses it, and the third time ends it.",
  "I understand copy, paste and right-click are turned off until I finish.",
];

/** Before the exam: the rules, each ticked, then launch (full screen starts on that click). */
export function ProctorCheckIn({ checked, onCheck, onLaunch, onCancel, busy }: { checked: boolean[]; onCheck: (index: number) => void; onLaunch: () => void; onCancel: () => void; busy: boolean }) {
  const ready = checked.length === RULES.length && checked.every(Boolean);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="checkin-title">
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-lg border border-border bg-background p-6 shadow-xl">
        <p className="kicker">Proctored check-in</p>
        <h2 id="checkin-title" className="mt-2 text-xl font-semibold">
          Before you launch
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted">This runs like an online proctored exam, so you know what exam day feels like. Tick each one to go on.</p>
        <ul className="mt-5 space-y-3">
          {RULES.map((rule, index) => (
            <li key={rule}>
              <label className="flex cursor-pointer items-start gap-3 text-sm leading-6">
                <input type="checkbox" checked={!!checked[index]} onChange={() => onCheck(index)} className="mt-1 h-4 w-4 shrink-0 accent-emerald-600" />
                <span>{rule}</span>
              </label>
            </li>
          ))}
        </ul>
        {!fullscreenSupported() && (
          <p className="mt-4 rounded-md bg-amber-500/10 p-3 text-xs leading-5 text-amber-700 dark:text-amber-400">
            This browser can&apos;t go full screen (iPhones can&apos;t), but switching to another app or tab still pauses the exam.
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onCancel} className="rounded-md border border-border px-4 py-2 text-sm font-medium">
            Not yet
          </button>
          <button type="button" onClick={onLaunch} disabled={!ready || busy} className="rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-40">
            {busy ? "Launching…" : "Launch exam"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The pause screen: covers the exam until the student comes back (the clock keeps running). */
export function ProctorPause({ reason, strikes, ending, onResume }: { reason: PauseReason; strikes: number; ending: boolean; onResume: () => void }) {
  const left = MAX_STRIKES - strikes;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/95 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="w-full max-w-md text-center">
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${ending ? "bg-red-500/15 text-red-600" : reason === "resume" ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            {ending ? <path d="M12 8v5m0 3.5v.5M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /> : <path d="M9 6v12M15 6v12" />}
          </svg>
        </div>
        <h2 id="pause-title" className="mt-5 text-2xl font-semibold">
          {ending ? "Your exam has been ended" : reason === "resume" ? "Welcome back" : "Your exam has been paused"}
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted">
          {ending
            ? `You left the exam ${MAX_STRIKES} times. On a real proctored exam the proctor would end your sitting here. It's being marked now.`
            : reason === "resume"
              ? "Go back to full screen to carry on. The clock kept running while you were away."
              : `${REASON[reason]} On a real proctored exam that gets you a warning from the proctor, and doing it again can end your exam.`}
        </p>
        {!ending && reason !== "resume" && (
          <p className="mt-4 font-mono text-xs uppercase tracking-wide text-amber-600 dark:text-amber-400">
            Warning {strikes} of {MAX_STRIKES - 1} · {left === 1 ? "next time ends the exam" : `${left} more ends the exam`}
          </p>
        )}
        {!ending && (
          <button type="button" onClick={onResume} className="mt-6 rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90">
            {fullscreenSupported() ? "Return to full screen and continue" : "Continue the exam"}
          </button>
        )}
      </div>
    </div>
  );
}

/** On the result: whether it was a clean sitting. */
export function ProctorReport({ strikes, endedByProctor }: { strikes: number; endedByProctor: boolean }) {
  if (endedByProctor)
    return (
      <p className="mt-8 rounded-md border border-red-500/40 bg-red-500/[0.06] p-4 text-sm leading-6">
        <span className="font-semibold text-red-600 dark:text-red-400">Ended by the proctor.</span> You left the exam {MAX_STRIKES} times. On the real exam this ends your sitting and you&apos;d lose the exam fee, so treat the score below as unofficial.
      </p>
    );
  return (
    <p className={`mt-8 rounded-md border p-4 text-sm leading-6 ${strikes ? "border-amber-500/40 bg-amber-500/[0.06]" : "border-emerald-500/40 bg-emerald-500/[0.05]"}`}>
      {strikes ? (
        <>
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            Paused {strikes} {strikes === 1 ? "time" : "times"}.
          </span>{" "}
          You left the exam window during the sitting. On exam day, stay in the exam from start to finish.
        </>
      ) : (
        <>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">Clean sitting.</span> You stayed in the exam from start to finish, just like exam day needs.
        </>
      )}
    </p>
  );
}

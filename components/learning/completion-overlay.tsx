"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export type Celebration = {
  /** lesson: more lessons in this module; module: the module is finished; course: the last lesson of the course. */
  kind: "lesson" | "module" | "course";
  lessonTitle: string;
  moduleNumber: number;
  moduleTitle: string;
  /** Checkpoints in the lesson just finished. */
  progress: { done: number; total: number };
  next: { title: string; moduleNumber: number; moduleTitle: string; locked: boolean } | null;
  quizHref: string | null;
  /** The module quiz has already been passed: moving on comes first, the quiz is only offered again. */
  quizPassed?: boolean;
  completedLessons: number;
  totalLessons: number;
};

const primary =
  "inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 px-6 py-3.5 text-sm font-semibold text-[#04130d] shadow-lg shadow-emerald-500/20 transition hover:opacity-90 sm:w-auto";
const secondary =
  "inline-flex w-full items-center justify-center rounded-md border border-border bg-surface px-6 py-3.5 text-sm font-medium transition hover:border-emerald-500/40 sm:w-auto";

/** Full-screen "well done, here's what's next" card shown when a lesson, module or course is finished. */
export function CompletionOverlay({
  celebration,
  onNext,
  onClose,
  assessmentsHref,
  coursesHref,
  previewMode,
  stayLabel = "Stay on this lesson",
}: {
  celebration: Celebration;
  onNext: () => void;
  onClose: () => void;
  assessmentsHref: string;
  coursesHref: string;
  previewMode: boolean;
  /** The quiet "stay here" link, e.g. "Stay and explore the lab" for a lesson with a lab. */
  stayLabel?: string;
}) {
  const first = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const { kind, progress, next } = celebration;

  useEffect(() => {
    first.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const open = progress.total - progress.done;
  const eyebrow = kind === "course" ? "COURSE FINISHED" : kind === "module" ? `MODULE ${String(celebration.moduleNumber).padStart(2, "0")} COMPLETE` : "LESSON COMPLETE";
  const title =
    kind === "course" ? "You reached the end of the course!" : kind === "module" ? "Module complete!" : "Nice work!";
  // A quiz already passed isn't asked for again; it's only offered as a retake.
  const quizHref = celebration.quizPassed ? null : celebration.quizHref;
  const retakeHref = celebration.quizPassed ? celebration.quizHref : null;
  const text =
    kind === "course"
      ? `You've worked through every lesson. ${celebration.completedLessons} of ${celebration.totalLessons} lessons are marked complete.${quizHref ? " Finish with the module quiz." : ""}`
      : kind === "module"
        ? `You finished "${celebration.moduleTitle}". ${quizHref ? "Check what you've learned with the module quiz, or move straight on." : retakeHref ? "You've already passed its quiz, so on to the next topic." : "Time to move on to the next topic."}`
        : `You finished "${celebration.lessonTitle}".`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="completion-title"
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-x-hidden bg-black/60 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-md sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="completion-card relative max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-emerald-500/30 bg-background px-6 pb-8 pt-10 text-center shadow-2xl sm:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-emerald-500/15 to-transparent" />
        <span
          aria-hidden
          className="completion-badge relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-4xl text-white shadow-xl shadow-emerald-500/30"
        >
          {kind === "course" ? "🏆" : "✓"}
        </span>
        <p className="relative mt-6 text-[0.6875rem] font-semibold tracking-[0.22em] text-emerald-600 dark:text-emerald-400">{eyebrow}</p>
        <h2 id="completion-title" className="relative mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h2>
        <p className="relative mt-3 text-sm leading-7 text-muted">{text}</p>

        {open > 0 && (
          <p className="relative mt-4 rounded-xl bg-amber-500/10 px-4 py-2.5 text-xs leading-6 text-amber-800 dark:text-amber-300">
            {open} {open === 1 ? "checkpoint is" : "checkpoints are"} still open in this lesson. You can come back to {open === 1 ? "it" : "them"} any time.
          </p>
        )}

        {next && (
          <div className="relative mt-6 rounded-2xl border border-border bg-surface p-4 text-left">
            <p className="text-[0.625rem] font-semibold tracking-[0.18em] text-muted">
              UP NEXT{kind === "module" ? ` · MODULE ${String(next.moduleNumber).padStart(2, "0")}` : ""}
            </p>
            <p className="mt-1.5 text-sm font-semibold leading-6">
              {next.locked && <span aria-label="Locked">🔒 </span>}
              {next.title}
            </p>
            {kind === "module" && <p className="mt-0.5 text-xs text-muted">{next.moduleTitle}</p>}
          </div>
        )}

        <div className="relative mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          {kind === "module" && quizHref && !previewMode ? (
            <>
              <Link ref={first} href={quizHref} className={primary}>
                Take the module quiz
              </Link>
              <button type="button" onClick={onNext} className={secondary}>
                Next module →
              </button>
            </>
          ) : kind === "course" ? (
            previewMode ? (
              <button ref={first} type="button" onClick={onClose} className={primary}>
                Close
              </button>
            ) : quizHref ? (
              /* The last module's quiz is still ahead: it comes before anything else. */
              <>
                <Link ref={first} href={quizHref} className={primary}>
                  Take the module quiz
                </Link>
                <Link href={coursesHref} className={secondary}>
                  Back to my courses
                </Link>
              </>
            ) : (
              <>
                <Link ref={first} href={assessmentsHref} className={primary}>
                  Take a practice exam
                </Link>
                <Link href={coursesHref} className={secondary}>
                  Back to my courses
                </Link>
              </>
            )
          ) : (
            <>
              <button ref={first} type="button" onClick={onNext} className={primary}>
                {kind === "module" ? "Start the next module →" : "Next lesson →"}
              </button>
              {kind === "module" && retakeHref && !previewMode && (
                <Link href={retakeHref} className={secondary}>
                  Retake the quiz
                </Link>
              )}
            </>
          )}
        </div>

        <button type="button" onClick={onClose} className="relative mt-5 text-xs font-medium text-muted underline-offset-4 hover:text-foreground hover:underline">
          {stayLabel}
        </button>
      </div>
    </div>
  );
}

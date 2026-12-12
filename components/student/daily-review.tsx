"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { playSound } from "@/components/ui/sounds";
import { QuestionText } from "@/components/learning/question-text";
import { GlossaryText } from "@/components/ui/glossary-term";

type ReviewQuestion = { id: string; text: string; lessonTitle: string; retry: boolean; options: { id: string; text: string }[] };
type Review = {
  total: number;
  remaining: number;
  firstTryRight: number;
  missed: { id: string; text: string; lessonTitle: string }[];
  completed: boolean;
  question: ReviewQuestion | null;
};
type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "locked" }
  | { status: "empty"; streak: number }
  | { status: "ready"; streak: number; count: number; lessons: number }
  | { status: "active" | "done"; streak: number; review: Review };
type Feedback = { optionId: string; correct: boolean; correctOptionId: string; explanation: string; reasons: Record<string, string>; next: State };

const LETTERS = "ABCDEFGH";

/** The student's own calendar date. */
function localDay() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function Streak({ days }: { days: number }) {
  if (!days) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 font-mono text-[0.6875rem] font-semibold text-amber-700 dark:text-amber-400">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5.5C9.7 10 11 11 12 11c-1.5-3 0-6 0-9z" />
      </svg>
      {days}-day streak
    </span>
  );
}

/**
 * The daily review card on the overview. Ungraded: a wrong answer shows the
 * right one and why, and the question comes back at the end of the list until
 * every question has been answered correctly.
 */
export function DailyReview() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [day] = useState(localDay);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/student/review?day=${day}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load today's review.");
        if (active) setState(data as State);
      })
      .catch((err) => active && setState({ status: "error", message: err instanceof Error ? err.message : "Unable to load today's review." }));
    return () => {
      active = false;
    };
  }, [day]);

  const post = useCallback(
    async (payload: Record<string, unknown>) => {
      const response = await fetch("/api/student/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day, ...payload }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (data.stale) window.location.reload();
        throw new Error(data.error || "Something went wrong.");
      }
      return data;
    },
    [day]
  );

  async function start() {
    setBusy(true);
    try {
      setState((await post({ action: "start" })) as State);
    } catch (err) {
      setState({ status: "error", message: err instanceof Error ? err.message : "Unable to start." });
    } finally {
      setBusy(false);
    }
  }

  async function answer(question: ReviewQuestion, optionId: string) {
    if (busy || feedback) return;
    setBusy(true);
    try {
      const data = await post({ action: "answer", questionId: question.id, optionId });
      playSound(data.correct ? "correct" : "wrong");
      setFeedback({
        optionId,
        correct: data.correct,
        correctOptionId: data.correctOptionId,
        explanation: data.explanation,
        reasons: data.reasons ?? {},
        next: { status: data.status, streak: data.streak, review: data.review },
      });
    } catch (err) {
      setState({ status: "error", message: err instanceof Error ? err.message : "Unable to save your answer." });
    } finally {
      setBusy(false);
    }
  }

  function next() {
    if (!feedback) return;
    if (feedback.next.status === "done") playSound("complete");
    setState(feedback.next);
    setFeedback(null);
  }

  const header = (title: string, side?: ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="17" rx="2" />
            <path d="M3 9h18M8 2v4M16 2v4M8 14l2.5 2.5L16 12" />
          </svg>
        </span>
        <div>
          <p className="kicker">Daily review</p>
          <h2 className="mt-0.5 text-xl">{title}</h2>
        </div>
      </div>
      {side}
    </div>
  );

  const shell = (children: ReactNode) => (
    <section id="daily-review" data-tour="daily-review" className="rise rise-3 rounded-md border border-border bg-surface p-5 sm:p-6">
      {children}
    </section>
  );

  if (state.status === "loading") {
    return shell(
      <div className="animate-pulse">
        <div className="h-4 w-32 rounded bg-surface-secondary" />
        <div className="mt-3 h-6 w-64 rounded bg-surface-secondary" />
      </div>
    );
  }
  if (state.status === "error") return shell(<>{header("Today's review")}<p className="mt-4 text-sm text-red-500">{state.message}</p></>);
  if (state.status === "locked") return null;

  if (state.status === "empty") {
    return shell(
      <>
        {header("Unlocks after your first lesson")}
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted">
          Every day you get a short quiz on the lessons you&apos;ve finished. It isn&apos;t graded: if you get one wrong you see why, and it comes back at the end until you get it right.
        </p>
      </>
    );
  }

  if (state.status === "ready") {
    return shell(
      <>
        {header(`${state.count} questions ready for today`, <Streak days={state.streak} />)}
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted">
          From {state.lessons} {state.lessons === 1 ? "lesson" : "lessons"} you&apos;ve completed · about {Math.max(2, Math.round(state.count / 2))} minutes · not graded. Get one wrong and you&apos;ll see the answer, then it comes back at the end.
        </p>
        <button
          type="button"
          onClick={start}
          disabled={busy}
          className="mt-5 rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-[3px_3px_0_0_rgba(4,120,87,0.3)] transition hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Getting your questions…" : "Start today's review"}
        </button>
      </>
    );
  }

  const { review } = state;
  const correctSoFar = review.total - review.remaining;
  const progress = review.total ? Math.round((correctSoFar / review.total) * 100) : 0;

  if (state.status === "done" && !feedback) {
    return shell(
      <>
        {header("Done for today", <Streak days={state.streak} />)}
        <div className="mt-5 flex flex-wrap items-center gap-6">
          <div className="pop-in flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-white" aria-hidden>
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </div>
          <div className="text-sm leading-6">
            <p className="font-display text-2xl">
              {review.total}/{review.total} correct
            </p>
            <p className="text-muted">
              {review.firstTryRight} right first time{review.missed.length ? `, ${review.missed.length} after a second look` : ""}. New questions tomorrow.
            </p>
          </div>
        </div>
        {review.missed.length > 0 && (
          <div className="mt-5 border-t border-border pt-4">
            <p className="text-xs font-semibold text-muted">Worth a reread</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {[...new Set(review.missed.map((m) => m.lessonTitle))].map((title) => (
                <li key={title} className="flex gap-2">
                  <span className="text-amber-500">›</span>
                  {title}
                </li>
              ))}
            </ul>
          </div>
        )}
      </>
    );
  }

  const question = feedback ? (state.review.question as ReviewQuestion) : review.question;
  if (!question) return null;
  return shell(
    <>
      {header(`Question ${Math.min(correctSoFar + 1, review.total)} of ${review.total}`, <Streak days={state.streak} />)}
      <div className="mt-4 h-1.5 overflow-hidden rounded-sm bg-surface-secondary" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Answered correctly">
        <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>

      <div key={question.id + String(question.retry)} className="rise mt-5">
        <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-muted">
          {question.retry ? <span className="text-amber-600 dark:text-amber-400">Second try · </span> : null}
          From: {question.lessonTitle}
        </p>
        <QuestionText text={question.text} className="mt-2 text-[1rem] font-medium leading-7" />
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {question.options.map((option, i) => {
            const isPicked = feedback?.optionId === option.id;
            const isRight = feedback?.correctOptionId === option.id;
            const tone = feedback
              ? isRight
                ? "border-emerald-500 bg-emerald-500/10"
                : isPicked
                  ? "border-red-500 bg-red-500/10"
                  : "border-border opacity-60"
              : "border-border hover:border-emerald-500/50";
            return (
              <button
                key={option.id}
                type="button"
                disabled={!!feedback || busy}
                onClick={() => answer(question, option.id)}
                className={`flex items-start gap-3 rounded-md border bg-background p-3.5 text-left text-sm leading-6 transition ${tone}`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border font-mono text-[0.6875rem] font-semibold ${feedback && isRight ? "border-emerald-500 bg-emerald-500 text-white" : feedback && isPicked ? "border-red-500 bg-red-500 text-white" : "border-border text-muted"}`}>
                  {LETTERS[i]}
                </span>
                <span>
                  {option.text}
                  {feedback?.reasons[option.id] && !isRight && (
                    <span className="mt-1 block text-xs leading-5 text-muted">
                      <span className="font-semibold text-foreground/80">Why it&apos;s wrong: </span>
                      {feedback.reasons[option.id]}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className={`pop-in mt-4 rounded-md border p-4 text-sm leading-6 ${feedback.correct ? "border-emerald-500/40 bg-emerald-500/5" : "border-red-500/40 bg-red-500/5"}`}>
          <p className={`font-semibold ${feedback.correct ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
            {feedback.correct ? "Correct." : `Not quite. The answer is ${LETTERS[question.options.findIndex((o) => o.id === feedback.correctOptionId)]}.`}
          </p>
          <p className="mt-1 text-muted">
            <GlossaryText text={feedback.explanation} />
          </p>
          {!feedback.correct && <p className="mt-2 text-xs text-muted">This one comes back at the end of today&apos;s review.</p>}
          <button type="button" onClick={next} autoFocus className="mt-4 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
            {feedback.next.status === "done" ? "Finish" : "Next question →"}
          </button>
        </div>
      )}
      <p className="mt-4 text-xs text-muted">
        Not graded. Want a full test? <Link href="/dashboard/exams" className="text-link">Try a mock exam</Link>.
      </p>
    </>
  );
}

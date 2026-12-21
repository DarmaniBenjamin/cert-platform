"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { drillQuestion, isCorrect, type Question } from "@/lib/drills/questions";
import { playSound } from "@/components/ui/sounds";
import { DomainDiagram } from "@/components/drills/domain-diagram";
import { Feedback, MONO, PrimaryButton, SmallButton, Tip, ToolCard } from "./shell";

const ROUND = 10;
const EVENT = "passpath-speed-best";

type Best = { score: number; seconds: number };

const keyFor = (kinds: string[]) => `passpath-speed:${[...kinds].sort().join(",")}`;

function readBest(key: string): Best | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Best) : null;
  } catch {
    return null;
  }
}

function useBest(key: string) {
  const raw = useSyncExternalStore(
    (notify) => {
      window.addEventListener(EVENT, notify);
      window.addEventListener("storage", notify);
      return () => {
        window.removeEventListener(EVENT, notify);
        window.removeEventListener("storage", notify);
      };
    },
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null
  );
  return raw ? (JSON.parse(raw) as Best) : null;
}

/** Better = more right, then faster. */
const beats = (a: Best, b: Best | null) => !b || a.score > b.score || (a.score === b.score && a.seconds < b.seconds);

const TIPS = [
  "Don't convert whole addresses to binary. Only the interesting octet needs any work.",
  "Memorise block sizes: /25 128, /26 64, /27 32, /28 16, /29 8, /30 4. Same numbers in octet 3 for /17–/22.",
  "Network = the multiple of the block size at or below the address's value. Broadcast = next multiple − 1.",
  "Hosts needed? Find the first power of 2 that is at least hosts + 2. 50 hosts → 64 → 6 host bits → /26.",
  "Same subnet? Work out one host's network and broadcast. If the other host falls between them, they're together.",
  "Wildcard mask = 255.255.255.255 − subnet mask, octet by octet. /26 → 0.0.0.63.",
];

const fmt = (seconds: number) => (seconds >= 60 ? `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s` : `${seconds.toFixed(1)}s`);

/** Timed rounds of ten generated questions, with a personal best kept in this browser. */
export function SpeedTool({ kinds }: { kinds: string[] }) {
  const pool = kinds.length ? kinds : ["subnetting"];
  const key = keyFor(pool);
  const best = useBest(key);

  const [question, setQuestion] = useState<Question | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [number, setNumber] = useState(0);
  const [score, setScore] = useState(0);
  const [review, setReview] = useState<boolean[] | null>(null);
  const [result, setResult] = useState<{ score: number; seconds: number; record: boolean } | null>(null);
  // Seconds banked from finished questions, and when the current question's clock started.
  const [clock, setClock] = useState<{ banked: number; since: number | null }>({ banked: 0, since: null });
  const [now, setNow] = useState(0);
  const first = useRef<HTMLInputElement | null>(null);

  // The clock runs while a question is open and stops while a wrong answer is reviewed.
  const running = clock.since !== null;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(performance.now()), 100);
    return () => window.clearInterval(timer);
  }, [running]);
  const live = clock.since !== null ? clock.banked + Math.max(0, now - clock.since) / 1000 : clock.banked;

  useEffect(() => {
    if (question && !review) first.current?.focus();
  }, [question, review]);

  function ask() {
    const next = drillQuestion(pool);
    setQuestion(next);
    setAnswers(next.fields.map(() => ""));
    setReview(null);
    const start = performance.now();
    setNow(start);
    setClock((previous) => ({ banked: previous.banked, since: start }));
  }

  /** Stop the clock and return the total seconds so far. */
  function stopClock(base = clock.banked) {
    const total = base + (clock.since !== null ? (performance.now() - clock.since) / 1000 : 0);
    setClock({ banked: total, since: null });
    return total;
  }

  function begin() {
    setClock({ banked: 0, since: null });
    setScore(0);
    setNumber(1);
    setResult(null);
    ask();
  }

  function finish(finalScore: number, seconds: number) {
    const run = { score: finalScore, seconds: Math.round(seconds * 10) / 10 };
    const record = beats(run, readBest(key));
    if (record) {
      try {
        localStorage.setItem(key, JSON.stringify(run));
        window.dispatchEvent(new Event(EVENT));
      } catch {
        // Private browsing: the best just isn't kept.
      }
    }
    playSound(record || finalScore === ROUND ? "complete" : "task");
    setQuestion(null);
    setResult({ ...run, record });
  }

  function advance(nextScore: number, seconds: number) {
    if (number >= ROUND) finish(nextScore, seconds);
    else {
      setNumber((value) => value + 1);
      ask();
    }
  }

  function check() {
    if (!question) return;
    const marks = question.fields.map((field, index) => isCorrect(field, answers[index] ?? ""));
    if (marks.every(Boolean)) {
      playSound("correct");
      const nextScore = score + 1;
      setScore(nextScore);
      advance(nextScore, stopClock());
    } else {
      playSound("wrong");
      stopClock();
      setReview(marks);
    }
  }

  return (
    <ToolCard
      label="Speed round"
      title={`${ROUND} questions against the clock`}
      intro="Right answers move straight on. A wrong answer pauses the clock and shows the working, so you learn from it without losing time."
      actions={best ? <span className="rounded-full border border-border bg-background px-3 py-1 text-xs">Your best: {best.score}/{ROUND} in {fmt(best.seconds)}</span> : undefined}
    >
      {!question && !result && (
        <div className="space-y-3">
          <p className="text-sm text-muted">Get a feel for the pace: on the real exam you have a bit over a minute per question, and subnetting should take well under that.</p>
          <PrimaryButton onClick={begin}>Start the clock</PrimaryButton>
        </div>
      )}

      {question && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (review) advance(score, clock.banked);
            else check();
          }}
        >
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-muted">
              Question {number} of {ROUND} · {score} right
            </span>
            <span style={MONO} className="rounded-md bg-foreground/[0.06] px-2 py-0.5 text-sm font-semibold tabular-nums">
              {fmt(live)}
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-background">
            <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${((number - 1) / ROUND) * 100}%` }} />
          </div>
          <p style={MONO} className="text-sm leading-6">
            {question.prompt}
          </p>
          {question.diagram && <DomainDiagram diagram={question.diagram} />}
          {question.exhibit && (
            <pre style={MONO} className="overflow-x-auto rounded-xl bg-[#0b1110] px-4 py-3 text-xs leading-6 text-emerald-50">
              {question.exhibit}
            </pre>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {question.fields.map((field, index) => (
              <div key={field.label}>
                <label style={field.mono ? MONO : undefined} className={field.mono ? "text-sm font-semibold" : "text-xs font-medium text-muted"}>
                  {field.label}
                </label>
                {field.kind === "choice" ? (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {field.choices!.map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        disabled={!!review}
                        onClick={() => setAnswers((previous) => previous.map((value, position) => (position === index ? choice : value)))}
                        className={`rounded-lg border px-3 py-1.5 text-sm transition ${answers[index] === choice ? "border-violet-500 bg-violet-500/10" : "border-border hover:border-violet-500/50"} ${
                          review && choice === field.answer ? "border-emerald-500 font-semibold" : ""
                        }`}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    ref={index === 0 ? first : undefined}
                    value={answers[index] ?? ""}
                    onChange={(event) => setAnswers((previous) => previous.map((value, position) => (position === index ? event.target.value : value)))}
                    readOnly={!!review}
                    placeholder={field.placeholder}
                    spellCheck={false}
                    autoComplete="off"
                    style={MONO}
                    className={`mt-1.5 w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-violet-500 ${
                      !review ? "border-border" : review[index] ? "border-emerald-500" : "border-red-400"
                    }`}
                  />
                )}
                {review && !review[index] && (
                  <p style={MONO} className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                    Answer: {field.answer}
                  </p>
                )}
              </div>
            ))}
          </div>
          {review && (
            <Feedback ok={false}>
              <p className="font-semibold">Not quite. The clock is paused: read the working.</p>
              <ul className="mt-1 space-y-1 text-xs leading-5 text-muted">
                {question.explanation.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </Feedback>
          )}
          <PrimaryButton type="submit" disabled={!review && answers.every((value) => !value.trim())}>
            {review ? (number >= ROUND ? "See my result →" : "Next question →") : "Check"}
          </PrimaryButton>
        </form>
      )}

      {result && (
        <div className="space-y-3">
          <Feedback ok={result.score >= 8}>
            <p className="text-base font-semibold">
              {result.score}/{ROUND} right in {fmt(result.seconds)}
              {result.record ? " · new personal best!" : ""}
            </p>
            <p className="text-xs text-muted">
              About {fmt(result.seconds / ROUND)} per question.{" "}
              {result.score === ROUND ? "Flawless. Now try to beat your time." : result.score >= 8 ? "Solid. Go again and aim for 10/10." : "Slow down a little: accuracy first, speed comes with repetition."}
            </p>
          </Feedback>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton onClick={begin}>Go again</PrimaryButton>
            <SmallButton onClick={() => setResult(null)}>Done</SmallButton>
          </div>
        </div>
      )}
      <div className="mt-4">
        <Tip>{TIPS[(number + score) % TIPS.length]}</Tip>
      </div>
    </ToolCard>
  );
}

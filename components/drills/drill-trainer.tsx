"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { isCorrect, nextQuestion, type DrillMode, type Question } from "@/lib/drills/questions";
import { DomainDiagram } from "@/components/drills/domain-diagram";

const MONO = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};
const KEY = "certpath-drill-best";
const MASTERY = 20;

const MODES: { id: DrillMode; label: string; blurb: string }[] = [
  { id: "subnetting", label: "IPv4 subnetting", blurb: "Subnet facts, masks, wildcards, sizing, Nth subnet, summaries and VLSM" },
  { id: "ipv6", label: "IPv6 & EUI-64", blurb: "SLAAC, link-local, compress, expand, address types" },
  { id: "domains", label: "Collision & broadcast domains", blurb: "Count the domains in hubs, switches, routers and VLANs" },
  { id: "mixed", label: "Mixed exam mode", blurb: "Everything, shuffled like the real exam" },
];

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function readBest() {
  try {
    return window.localStorage.getItem(KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

function saveBest(mode: DrillMode, streak: number) {
  try {
    const best = JSON.parse(readBest());
    if (streak > (best[mode] ?? 0)) {
      best[mode] = streak;
      window.localStorage.setItem(KEY, JSON.stringify(best));
      window.dispatchEvent(new Event("storage"));
    }
  } catch {
    // Best streaks are a convenience; ignore storage failures.
  }
}

type Status = "answering" | "correct" | "wrong";

export function DrillTrainer() {
  const bestRaw = useSyncExternalStore(subscribe, readBest, () => "{}");
  const [mode, setMode] = useState<DrillMode>("subnetting");
  const [question, setQuestion] = useState<Question | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>("answering");
  const [results, setResults] = useState<boolean[]>([]);
  const [score, setScore] = useState({ correct: 0, total: 0, streak: 0 });
  const firstInput = useRef<HTMLInputElement>(null);
  // Exam pace: seconds per answer this session.
  const startedAt = useRef(0);
  const [times, setTimes] = useState<number[]>([]);

  let best: Record<string, number> = {};
  try {
    best = JSON.parse(bestRaw);
  } catch {
    best = {};
  }

  function load(nextMode = mode) {
    const next = nextQuestion(nextMode);
    setQuestion(next);
    setAnswers(next.fields.map(() => ""));
    setResults([]);
    setStatus("answering");
    // Timed from when the question is on screen.
    requestAnimationFrame(() => {
      startedAt.current = Date.now();
      firstInput.current?.focus();
    });
  }

  function changeMode(next: DrillMode) {
    setMode(next);
    setScore({ correct: 0, total: 0, streak: 0 });
    setTimes([]);
    load(next);
  }

  function check() {
    if (!question) return;
    const marks = question.fields.map((field, index) => isCorrect(field, answers[index] ?? ""));
    const ok = marks.every(Boolean);
    setResults(marks);
    setStatus(ok ? "correct" : "wrong");
    setTimes((previous) => [...previous, Math.max(1, Math.round((Date.now() - startedAt.current) / 1000))]);
    const streak = ok ? score.streak + 1 : 0;
    setScore({ correct: score.correct + (ok ? 1 : 0), total: score.total + 1, streak });
    if (ok) saveBest(mode, streak);
  }

  const mastered = (best[mode] ?? 0) >= MASTERY;
  const average = times.length ? Math.round(times.reduce((sum, value) => sum + value, 0) / times.length) : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[16.6667rem_minmax(0,1fr)]">
      <aside className="space-y-4">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => changeMode(item.id)}
            className={`w-full rounded-2xl border p-4 text-left transition ${
              mode === item.id && question ? "border-emerald-500 bg-emerald-500/10" : "border-border bg-surface hover:border-emerald-500/50"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">{item.label}</p>
              {(best[item.id] ?? 0) >= MASTERY && (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[0.625rem] font-semibold text-emerald-600 dark:text-emerald-300">MASTERED</span>
              )}
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">{item.blurb}</p>
            <p className="mt-2 text-[0.6875rem] text-muted">Best streak: {best[item.id] ?? 0}</p>
          </button>
        ))}
        <p className="px-1 text-xs leading-5 text-muted">
          Get {MASTERY} right in a row to master a drill. A wrong answer resets the streak, so you only master it once you
          are consistently perfect. Watch your average time too: on the exam, aim for under a minute per subnetting question.
        </p>
      </aside>

      <section className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        {!question ? (
          <div className="py-16 text-center">
            <p className="text-xs font-semibold tracking-widest text-emerald-500">DRILLS</p>
            <h2 className="mt-3 text-2xl font-semibold">Ready when you are</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
              Unlimited random questions, checked instantly, with the working shown every time you get one wrong.
            </p>
            <button
              type="button"
              onClick={() => load()}
              className="mt-6 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-black transition hover:bg-emerald-400"
            >
              ▶ Start {MODES.find((item) => item.id === mode)!.label} drill
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[0.625rem] font-semibold tracking-widest text-emerald-500">
                {question.topic === "ipv6" ? "IPV6" : question.topic === "domains" ? "DOMAINS" : "IPV4 SUBNETTING"} · {question.title.toUpperCase()}
              </span>
              <div className="flex gap-4 text-xs text-muted">
                <span>
                  Score <strong className="text-foreground">{score.correct}/{score.total}</strong>
                </span>
                {average !== null && (
                  <span title="Average time per question this session">
                    Avg <strong className="text-foreground">{average}s</strong>
                  </span>
                )}
                <span>
                  Streak <strong className="text-foreground">{score.streak}</strong>
                  {!mastered && <span> / {MASTERY}</span>}
                </span>
              </div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-md bg-surface-secondary">
              <div className="h-full rounded-md bg-emerald-500 transition-all" style={{ width: `${Math.min(100, (score.streak / MASTERY) * 100)}%` }} />
            </div>

            <p style={MONO} className="mt-6 text-base leading-7 sm:text-lg">
              {question.prompt}
            </p>
            {question.diagram && <DomainDiagram diagram={question.diagram} className="mt-4" />}
            {question.exhibit && (
              <pre style={MONO} className="mt-4 overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-[#0b1110] px-4 py-3 text-xs leading-6 text-emerald-50 sm:whitespace-pre sm:text-[0.8125rem]">
                {question.exhibit}
              </pre>
            )}

            <form
              className="mt-6 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (status === "answering") check();
                else load();
              }}
            >
              {question.fields.map((field, index) => (
                <div key={field.label}>
                  <label style={field.mono ? MONO : undefined} className={field.mono ? "text-base font-semibold" : "text-xs font-semibold text-muted"}>
                    {field.label}
                  </label>
                  {field.kind === "choice" ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {field.choices!.map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          disabled={status !== "answering"}
                          onClick={() => setAnswers((previous) => previous.map((value, position) => (position === index ? choice : value)))}
                          className={`rounded-lg border px-4 py-2 text-sm transition ${
                            answers[index] === choice ? "border-emerald-500 bg-emerald-500/10" : "border-border hover:border-emerald-500/50"
                          } ${status !== "answering" && choice === field.answer ? "border-emerald-500 font-semibold" : ""}`}
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <input
                      ref={index === 0 ? firstInput : undefined}
                      value={answers[index] ?? ""}
                      onChange={(event) => setAnswers((previous) => previous.map((value, position) => (position === index ? event.target.value : value)))}
                      readOnly={status !== "answering"}
                      placeholder={field.placeholder}
                      spellCheck={false}
                      autoComplete="off"
                      style={MONO}
                      className={`mt-2 w-full rounded-lg border bg-surface-secondary/60 px-3 py-2.5 text-sm outline-none transition focus:border-emerald-500 ${
                        status === "answering" ? "border-border" : results[index] ? "border-emerald-500" : "border-red-400"
                      }`}
                    />
                  )}
                  {status !== "answering" && !results[index] && (
                    <p style={MONO} className="mt-1.5 text-xs text-emerald-600 dark:text-emerald-300">
                      Correct answer: {field.answer}
                    </p>
                  )}
                </div>
              ))}

              {status !== "answering" && (
                <div
                  className={`rounded-xl border p-4 ${
                    status === "correct" ? "border-emerald-500/40 bg-emerald-500/10" : "border-red-400/40 bg-red-500/5"
                  }`}
                >
                  <p className="text-sm font-semibold">
                    {status === "correct" ? "✓ Correct" : "✗ Not quite — here is the working"}
                    <span className="ml-2 font-mono text-xs font-normal text-muted">{times[times.length - 1]}s</span>
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs leading-5 text-muted">
                    {question.explanation.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="submit"
                disabled={status === "answering" && answers.every((value) => !value.trim())}
                className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {status === "answering" ? "Check answer" : "Next question →"}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

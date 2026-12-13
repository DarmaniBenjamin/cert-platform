"use client";

import { useState } from "react";
import { drillQuestion, isCorrect, type Question } from "@/lib/drills/questions";
import { DomainDiagram } from "@/components/drills/domain-diagram";
import { playSound } from "@/components/ui/sounds";

const MONO = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

/**
 * A practice drill inside a lesson: freshly generated questions of the given
 * kinds until the student has answered `goal` of them correctly. Questions are
 * generated in the browser, so this is practice, not a graded checkpoint.
 */
export function LessonDrill({ kinds, goal }: { kinds: string[]; goal: number }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [results, setResults] = useState<boolean[] | null>(null);
  const [correct, setCorrect] = useState(0);
  const [attempts, setAttempts] = useState(0);

  function next() {
    const generated = drillQuestion(kinds);
    setQuestion(generated);
    setAnswers(generated.fields.map(() => ""));
    setResults(null);
  }

  function check() {
    if (!question) return;
    const marks = question.fields.map((field, index) => isCorrect(field, answers[index] ?? ""));
    const ok = marks.every(Boolean);
    setResults(marks);
    setAttempts((count) => count + 1);
    if (ok) {
      const total = correct + 1;
      setCorrect(total);
      playSound(total === goal ? "task" : "correct");
    } else playSound("wrong");
  }

  const done = correct >= goal;
  const percent = Math.min(100, Math.round((correct / goal) * 100));

  return (
    <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-600 dark:text-sky-400">Practice drill</p>
          <p className="mt-1 text-sm text-muted">
            {done ? "Drill complete. Keep going if you want more practice." : `Get ${goal} correct to complete this drill. Every question is new.`}
          </p>
        </div>
        <span className="text-xs font-semibold">
          {Math.min(correct, goal)}/{goal} correct{attempts > correct ? ` · ${attempts - correct} missed` : ""}
        </span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-background">
        <div className={`h-full rounded-full transition-all ${done ? "bg-emerald-500" : "bg-sky-500"}`} style={{ width: `${percent}%` }} />
      </div>

      {!question ? (
        <button type="button" onClick={next} className="mt-4 rounded-full bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500">
          Start drill
        </button>
      ) : (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (results) next();
            else check();
          }}
        >
          <p className="text-xs font-semibold text-muted">{question.title}</p>
          <p style={MONO} className="text-sm leading-6">
            {question.prompt}
          </p>
          {question.diagram && <DomainDiagram diagram={question.diagram} />}
          {question.exhibit && (
            <pre style={MONO} className="overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-[#0b1110] px-4 py-3 text-xs leading-6 text-emerald-50 sm:whitespace-pre">
              {question.exhibit}
            </pre>
          )}
          {question.fields.map((field, index) => (
            <div key={field.label}>
              <label style={field.mono ? MONO : undefined} className={field.mono ? "text-sm font-semibold" : "text-xs font-medium text-muted"} htmlFor={`drill-${field.label}`}>
                {field.label}
              </label>
              {field.kind === "choice" ? (
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {field.choices!.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      disabled={!!results}
                      onClick={() => setAnswers((previous) => previous.map((value, position) => (position === index ? choice : value)))}
                      className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                        answers[index] === choice ? "border-sky-500 bg-sky-500/10" : "border-border hover:border-sky-500/50"
                      } ${results && choice === field.answer ? "border-emerald-500 font-semibold" : ""}`}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              ) : (
                <input
                  id={`drill-${field.label}`}
                  value={answers[index] ?? ""}
                  onChange={(event) => setAnswers((previous) => previous.map((value, position) => (position === index ? event.target.value : value)))}
                  readOnly={!!results}
                  placeholder={field.placeholder}
                  spellCheck={false}
                  autoComplete="off"
                  style={MONO}
                  className={`mt-1.5 w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none transition focus:border-sky-500 ${
                    !results ? "border-border" : results[index] ? "border-emerald-500" : "border-red-400"
                  }`}
                />
              )}
              {results && !results[index] && (
                <p style={MONO} className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                  Correct answer: {field.answer}
                </p>
              )}
            </div>
          ))}
          {results && (
            <div className={`rounded-xl border p-3 ${results.every(Boolean) ? "border-emerald-500/40 bg-emerald-500/10" : "border-red-400/40 bg-red-500/5"}`}>
              <p className="text-sm font-semibold">{results.every(Boolean) ? "✓ Correct" : "✗ Not quite. Here is the working:"}</p>
              <ul className="mt-1.5 space-y-1 text-xs leading-5 text-muted">
                {question.explanation.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="submit"
            disabled={!results && answers.every((value) => !value.trim())}
            className="rounded-full bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {results ? "Next question →" : "Check answer"}
          </button>
        </form>
      )}
    </div>
  );
}

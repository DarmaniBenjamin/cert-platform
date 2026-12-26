"use client";

import Link from "next/link";
import type { Verdict } from "@/lib/assessments/verdict";

/** "Sat 9 Jan": dates in the student's own calendar (the server sends YYYY-MM-DD). */
function day(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

const TONE: Record<Verdict["status"], { ring: string; label: string }> = {
  "book-now": { ring: "border-emerald-500/50 bg-emerald-500/[0.06]", label: "text-emerald-600 dark:text-emerald-400" },
  "book-soon": { ring: "border-emerald-500/40 bg-emerald-500/[0.04]", label: "text-emerald-600 dark:text-emerald-400" },
  close: { ring: "border-amber-500/50 bg-amber-500/[0.06]", label: "text-amber-600 dark:text-amber-400" },
  "not-yet": { ring: "border-amber-500/50 bg-amber-500/[0.05]", label: "text-amber-600 dark:text-amber-400" },
  "not-ready": { ring: "border-red-500/40 bg-red-500/[0.05]", label: "text-red-600 dark:text-red-400" },
};

/** The exam simulator's answer to "should I book?": the verdict, the window, and what to do until then. */
export function ExamVerdict({ verdict }: { verdict: Verdict }) {
  const tone = TONE[verdict.status];
  return (
    <section className="mt-10 space-y-8" aria-label="Should you book the exam?">
      <div className={`rounded-lg border p-5 sm:p-6 ${tone.ring}`}>
        <p className={`kicker ${tone.label}`}>{verdict.passed ? "When to book" : "When you'll be ready"}</p>
        <h2 className="mt-2 text-2xl font-semibold">{verdict.headline}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">{verdict.detail}</p>
        <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-xs text-muted">{verdict.passed ? "Book for" : "Ready around"}</span>
          <span className="font-display text-xl">
            {day(verdict.window.fromDate)} – {day(verdict.window.toDate)}
          </span>
        </div>
        {verdict.trend.length > 1 && (
          <p className="mt-3 font-mono text-xs text-muted">
            Simulator scores: {verdict.trend.map((score, index) => (index === verdict.trend.length - 1 ? `${score}% (now)` : `${score}%`)).join(" → ")}
          </p>
        )}
      </div>

      {verdict.focus.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold">{verdict.passed ? "Brush up on these before your date" : "What to focus on"}</h2>
          <p className="mt-1 text-sm text-muted">Ordered by how many marks they cost you on the real exam, so the heavy topics come first.</p>
          <ol className="mt-5 space-y-4">
            {verdict.focus.map((area) => (
              <li key={area.code} className="rounded-md border border-border bg-surface p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[0.9375rem] font-semibold">
                    <span className="mr-2 font-mono text-xs text-muted">{area.code}</span>
                    {area.title}
                  </p>
                  <span className="font-mono text-xs text-muted">
                    {area.score}% · {area.weight}% of the exam
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted">{area.advice}</p>
                {area.lessons.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {area.lessons.map((lesson) => (
                      <li key={lesson.href} className="text-sm">
                        <Link href={lesson.href} className="text-link">
                          {lesson.number} {lesson.title}
                        </Link>
                        <span className="ml-2 text-xs text-muted">
                          {lesson.missed} missed
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {verdict.notes.length > 0 && (
        <ul className="space-y-2 text-sm leading-6 text-muted">
          {verdict.notes.map((note) => (
            <li key={note} className="flex gap-2">
              <span aria-hidden className="text-emerald-600 dark:text-emerald-400">•</span>
              <span>{note}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

"use client";

import { GlossaryText } from "@/components/ui/glossary-term";

export type ReviewChoice = { text: string; correct: boolean; picked: boolean; why: string | null };

/**
 * The answer review for a question whose options have reasons: every option, marked right or
 * wrong and "your answer", with why. The right option uses the question's explanation when it
 * has no reason of its own.
 */
export function ChoiceReview({ choices, explanation }: { choices: ReviewChoice[]; explanation: string }) {
  return (
    <ul className="mt-4 space-y-2.5">
      {choices.map((choice, index) => {
        const why = choice.why || (choice.correct ? explanation : "");
        const tone = choice.correct
          ? "border-emerald-500/40 bg-emerald-500/[0.07]"
          : choice.picked
            ? "border-red-500/40 bg-red-500/[0.06]"
            : "border-border bg-background/40";
        return (
          <li key={index} className={`rounded-xl border px-4 py-3 ${tone}`}>
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold ${
                  choice.correct ? "bg-emerald-500 text-white" : choice.picked ? "bg-red-500 text-white" : "bg-surface-secondary text-muted"
                }`}
              >
                {choice.correct ? "✓" : "✕"}
              </span>
              {/* Tags sit above the answer text, so a narrow phone screen never squeezes the text into one word per line. */}
              <div className="min-w-0 flex-1">
                {(choice.picked || choice.correct) && (
                  <div className="mb-1 flex flex-wrap gap-1.5">
                    {choice.picked && (
                      <span className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${choice.correct ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-red-500/15 text-red-600 dark:text-red-300"}`}>
                        Your answer
                      </span>
                    )}
                    {choice.correct && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-emerald-700 dark:text-emerald-300">Correct answer</span>
                    )}
                  </div>
                )}
                <p className="text-sm font-medium leading-6 [overflow-wrap:anywhere]">{choice.text}</p>
                {why && (
                  <p className="mt-1.5 text-sm leading-6 text-muted">
                    <span className={`font-semibold ${choice.correct ? "text-emerald-700 dark:text-emerald-300" : "text-foreground/80"}`}>
                      {choice.correct ? "Why it's right: " : "Why it's wrong: "}
                    </span>
                    <GlossaryText text={why} />
                  </p>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

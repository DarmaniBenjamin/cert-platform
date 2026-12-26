"use client";

import { useEffect, useState } from "react";
import type { GuideStep, NocShift } from "@/lib/noc/engine";
import { playSound } from "@/components/ui/sounds";
import { Avatar } from "../art";
import { MONO } from "../noc-parts";

/**
 * Marcus's notes on a guided shift, like a coworker sat beside you: one small step at a time,
 * what to do, where and why. "Stuck?" gives a small hint, then a bigger one, then the exact
 * command. Quick checks explain every wrong answer and let you try again. You can look back at
 * earlier steps, replay the current one, skip what isn't graded or hide the whole thing.
 *
 * The thing to use next is highlighted wherever it is: elements carry data-guide="name" and the
 * current step's target lists the names to light up.
 */
export function GuidePanel({
  shift,
  compact,
  dock,
  hidden = false,
  setHidden,
}: {
  shift: NocShift;
  /** Recording mode: fills the box it's placed in. */
  compact?: boolean;
  /** Small screens: a bottom sheet above the taskbar. */
  dock?: boolean;
  hidden?: boolean;
  setHidden: (hidden: boolean) => void;
}) {
  const step = shift.guideStep();
  const steps = shift.scenario.guide ?? [];
  const [view, setView] = useState<string | null>(null);
  const [hint, setHint] = useState<{ step: string; level: number }>({ step: "", level: 0 });
  const [picked, setPicked] = useState<{ step: string; option: string } | null>(null);
  const [replay, setReplay] = useState(0);
  const [offer, setOffer] = useState<string | null>(null);

  // Been on the same step a while? Offer a hint (once per step), without opening it.
  const stepId = step?.id;
  useEffect(() => {
    if (!stepId) return;
    const timer = window.setTimeout(() => setOffer(stepId), 50_000);
    return () => window.clearTimeout(timer);
  }, [stepId]);

  // A hint pointing at a runbook section scrolls it into view, now or whenever the runbook is opened.
  const hintSections = (step?.hintTargets ?? []).slice(0, hint.step === step?.id ? hint.level : 0).join(" ").split(" ").filter((name) => name.startsWith("rb-")).join(" ");
  useEffect(() => {
    if (!hintSections) return;
    let last: Element | null = null;
    const look = () => {
      const el = document.querySelector(hintSections.split(" ").map((name) => `[data-guide~="${name}"]`).join(","));
      if (el && el !== last) {
        // Scroll only the runbook's own scroll area, never the desktop around it.
        let box = el.parentElement;
        while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
        box?.scrollTo({ top: el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 12, behavior: "smooth" });
      }
      last = el;
    };
    look();
    const timer = window.setInterval(look, 500);
    return () => window.clearInterval(timer);
  }, [hintSections]);

  if (!steps.length || !step) return null;
  const index = shift.guideIndex(step);
  const shown: GuideStep = (view && steps.find((item) => item.id === view)) || step;
  const reviewing = shown !== step;
  const shownIndex = steps.indexOf(shown);
  const level = hint.step === step.id ? hint.level : 0;
  const ladder = [...(step.hints ?? []), ...(step.how ? ["__how"] : [])];
  const marcus = shift.scenario.people.marcus;
  // A line from Marcus belongs to the step it was said on: once you move on, it goes.
  const coach = (shift.state.coach ?? []).at(-1);
  const stepStart = index > 0 ? (shift.state.flagAt?.[`guide:${steps[index - 1].id}`] ?? 0) : 0;
  const recentCoach = coach && coach.at >= stepStart ? coach : null;
  const answer = picked?.step === step.id ? step.quiz?.options.find((option) => option.id === picked.option) : null;

  // A hint can point at something too (a runbook section, say): it glows once that hint is open.
  const hintTarget = (step.hintTargets ?? []).slice(0, level).filter(Boolean).join(" ");
  const glow = [step.target, hintTarget].filter(Boolean).join(" ");
  const highlight =
    !hidden && !reviewing && glow ? (
      <style>{`${glow
        .split(" ")
        .map((name) => `[data-guide~="${name}"]`)
        .join(",")}{outline:2px solid #fcd34d!important;outline-offset:2px;animation:noc-guide-glow 1.4s ease-in-out infinite}@keyframes noc-guide-glow{50%{outline-color:rgba(252,211,77,.25)}}@media (prefers-reduced-motion:reduce){[data-guide]{animation:none!important}}`}</style>
    ) : null;

  if (hidden)
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        className={`absolute z-[9997] flex items-center gap-2 rounded-full border border-amber-300/40 bg-[#26221a]/95 px-3 py-2 text-xs text-amber-100 shadow-xl backdrop-blur ${compact ? "bottom-0 left-1/2 -translate-x-1/2" : dock ? "bottom-14 right-3" : "right-3 top-3"}`}
      >
        <Avatar person="marcus" name={marcus?.name ?? "Marcus"} size="h-6 w-6" />
        Show guide · step {index + 1} of {steps.length}
      </button>
    );

  return (
    <div
      role="region"
      aria-label="Marcus's guide"
      className={`absolute z-[9997] flex max-h-[calc(100%-4.5rem)] flex-col overflow-hidden rounded-xl border border-amber-300/40 bg-[#26221a]/95 text-white shadow-2xl backdrop-blur ${
        compact ? "inset-x-0 bottom-0 max-h-full" : dock ? "inset-x-2 bottom-14 max-h-[calc(42%-3.5rem)]" : "right-3 top-3 w-[23rem] max-w-[calc(100vw-1.5rem)]"
      }`}
    >
      {highlight}
      <style>{"@keyframes noc-step-in{from{opacity:0;transform:translateY(4px)}}"}</style>
      <div className="flex items-center gap-2.5 px-4 pt-3">
        <Avatar person="marcus" name={marcus?.name ?? "Marcus"} />
        <div className="min-w-0 flex-1 leading-4">
          <p className="truncate text-xs font-semibold">{marcus?.name ?? "Marcus"}</p>
          <p className="text-[0.625rem] text-white/50">{reviewing ? `Looking back · step ${shownIndex + 1}` : `Step ${index + 1} of ${steps.length}`}</p>
        </div>
        <button
          type="button"
          disabled={shownIndex === 0}
          onClick={() => setView(steps[shownIndex - 1].id)}
          aria-label="Previous step"
          className="rounded px-2 text-base text-white/50 hover:bg-white/10 hover:text-white disabled:opacity-25"
        >
          ‹
        </button>
        <button
          type="button"
          disabled={!reviewing}
          onClick={() => setView(shownIndex + 1 >= index ? null : steps[shownIndex + 1].id)}
          aria-label="Next step"
          className="rounded px-2 text-base text-white/50 hover:bg-white/10 hover:text-white disabled:opacity-25"
        >
          ›
        </button>
        <button type="button" onClick={() => setHidden(true)} aria-label="Hide the guide" className="rounded px-2 text-white/50 hover:bg-white/10 hover:text-white">
          –
        </button>
      </div>
      <div className="mx-4 mt-2.5 h-1 shrink-0 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${(index / steps.length) * 100}%` }} />
      </div>

      <div className="min-h-0 overflow-y-auto px-4 pb-4">
        {recentCoach && !reviewing && (
          <p className={`mt-3 rounded-lg px-3 py-2 text-xs leading-5 ${recentCoach.kind === "catch" ? "border border-amber-400/40 bg-amber-400/10 text-amber-100" : "bg-white/5 text-white/80"}`}>
            {/* "narrator": a time skip or scene note, not someone talking. */}
            {recentCoach.from === "narrator" ? (
              <span className="italic">⏩ {recentCoach.text}</span>
            ) : (
              <>
                <span className="font-semibold">{shift.scenario.people[recentCoach.from]?.name.split(" ")[0] ?? "Marcus"}:</span> {recentCoach.text}
              </>
            )}
          </p>
        )}

        <div key={`${shown.id}-${replay}`} className="animate-[noc-step-in_.35s_ease-out]">
          <p className="mt-3 text-sm font-semibold text-amber-100">
            {reviewing && "✓ "}
            {shown.title}
          </p>
          <p className="mt-1 text-xs leading-5 text-white/85">{shown.text}</p>
        </div>

        {reviewing ? (
          shown.how && (
            <ul style={MONO} className="mt-2 select-text space-y-1 rounded-lg bg-black/40 p-2.5 text-[0.6875rem] leading-5 text-emerald-100">
              {shown.how.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )
        ) : (
          <>
            {step.quiz && (
              <div className="mt-3">
                <p className="text-xs font-semibold text-white">{step.quiz.question}</p>
                <div className="mt-2 grid gap-1.5">
                  {step.quiz.options.map((option) => {
                    const chosen = answer?.id === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          const result = shift.answer(step.id, option.id);
                          setPicked({ step: step.id, option: option.id });
                          playSound(result?.right ? "correct" : "wrong");
                        }}
                        className={`rounded-lg border px-3 py-2 text-left text-xs leading-5 transition ${
                          chosen ? (option.right ? "border-emerald-400 bg-emerald-400/10" : "border-amber-400 bg-amber-400/10") : "border-white/15 hover:border-amber-300/60 hover:bg-white/5"
                        }`}
                      >
                        {option.text}
                      </button>
                    );
                  })}
                </div>
                {answer && !answer.right && (
                  <p className="mt-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs leading-5 text-amber-100">
                    {answer.why} <span className="font-semibold">Have another go.</span>
                  </p>
                )}
              </div>
            )}

            {step.examples && (
              <div className="mt-3 space-y-2">
                {step.examples.map((example) => (
                  <CopyText key={example.label} label={example.label} text={example.text} pick={example.pick} />
                ))}
              </div>
            )}

            {/* The hint ladder: small hint, bigger hint, then the exact commands. */}
            {level > 0 && (
              <div className="mt-3 space-y-1.5">
                {ladder.slice(0, level).map((item) =>
                  item === "__how" ? (
                    <ul key={item} style={MONO} className="select-text space-y-1 rounded-lg bg-black/40 p-2.5 text-[0.6875rem] leading-5 text-emerald-100">
                      {step.how!.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p key={item} className="rounded-lg bg-white/5 px-3 py-2 text-xs leading-5 text-white/80">
                      💡 {item}
                    </p>
                  )
                )}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold">
              {level < ladder.length && (
                <button
                  type="button"
                  onClick={() => {
                    setHint({ step: step.id, level: level + 1 });
                    setOffer(null);
                  }}
                  className={`text-amber-300 hover:underline ${offer === step.id && level === 0 ? "animate-pulse" : ""}`}
                >
                  {level === 0 ? (offer === step.id ? "Stuck? Get a hint" : "Stuck?") : ladder[level] === "__how" ? "Show me exactly" : "Bigger hint"}
                </button>
              )}
              <button type="button" onClick={() => setReplay((value) => value + 1)} className="text-white/55 hover:text-white">
                ↻ Replay step
              </button>
              {step.optional && (
                <button type="button" onClick={() => shift.skipStep(step.id)} className="text-white/55 hover:text-white">
                  Skip (not graded)
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** A piece of text to copy (or type out), with a Copy button. */
function CopyText({ label, text, pick }: { label: string; text: string; pick?: boolean }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No clipboard access: select the text so Ctrl+C works.
      const range = document.createRange();
      const node = document.getElementById(`copy-${label}`);
      if (node) {
        range.selectNodeContents(node);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }
  return (
    <div className="rounded-lg border border-emerald-400/30 bg-emerald-400/5 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-emerald-300">{label}</p>
        {!pick && (
          <button type="button" onClick={copy} className="rounded-md bg-emerald-500 px-2.5 py-1 text-[0.6875rem] font-semibold text-black hover:bg-emerald-400">
            {copied ? "Copied ✓" : "Copy"}
          </button>
        )}
      </div>
      <p id={`copy-${label}`} className="mt-1.5 select-text text-xs leading-5 text-white/90">
        {text}
      </p>
    </div>
  );
}

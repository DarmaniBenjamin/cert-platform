"use client";

import { useState, type DragEvent } from "react";
import { kindInstruction, matchPairs, splitAnswer, writeMatch, type PresentedQuestion } from "@/lib/assessments/kinds";

const LETTERS = "ABCDEFGH";

const choiceClass = (on: boolean) =>
  `flex w-full items-start gap-3 rounded-md border px-3.5 py-2.5 text-left text-[0.9375rem] leading-6 transition sm:gap-4 sm:px-4 sm:py-3 sm:text-base ${
    on ? "border-emerald-500 bg-emerald-500/10" : "border-border bg-surface hover:border-emerald-500/50"
  }`;
const badgeClass = (on: boolean) =>
  `flex h-6 w-6 shrink-0 items-center justify-center rounded border font-mono text-xs font-semibold ${
    on ? "border-emerald-500 bg-emerald-500 text-white" : "border-border text-muted"
  }`;
const chipClass =
  "cursor-grab rounded-md border border-border bg-surface px-3 py-2 text-left text-sm leading-6 transition hover:border-emerald-500/60 active:cursor-grabbing";

const DRAG_TYPE = "text/plain";

/**
 * The answer area of one exam question, for every format (lib/assessments/kinds.ts). onAnswer gets
 * the whole answer written as a string; an empty string means nothing is answered.
 */
export function ExamAnswers({ question, answer, onAnswer }: { question: PresentedQuestion; answer: string | undefined; onAnswer: (value: string) => void }) {
  // "Choose two." is skipped when the question already says it.
  const instruction = question.kind === "multi" && /\(choose \w+\.?\)/i.test(question.text) ? null : kindInstruction(question);
  return (
    <div className="mt-4">
      {instruction && <p className="mb-4 text-sm font-medium text-muted">{instruction}</p>}
      {question.kind === "multi" ? (
        <MultiAnswers question={question} answer={answer} onAnswer={onAnswer} />
      ) : question.kind === "order" ? (
        <OrderAnswers question={question} answer={answer} onAnswer={onAnswer} />
      ) : question.kind === "match" ? (
        <MatchAnswers question={question} answer={answer} onAnswer={onAnswer} />
      ) : (
        <div className="space-y-2" role="radiogroup" aria-label="Answers">
          {question.options.map((option, i) => {
            const selected = answer === option.id;
            return (
              <button key={option.id} type="button" role="radio" aria-checked={selected} onClick={() => onAnswer(option.id)} className={choiceClass(selected)}>
                <span className={badgeClass(selected)}>{LETTERS[i]}</span>
                <span className="pt-0.5">{option.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

type Props = { question: PresentedQuestion; answer: string | undefined; onAnswer: (value: string) => void };

/** "Choose two": tick boxes, no more than the number asked for. */
function MultiAnswers({ question, answer, onAnswer }: Props) {
  const chosen = splitAnswer(answer);
  const limit = question.pick ?? 2;
  const full = chosen.length >= limit;
  function toggle(id: string) {
    if (chosen.includes(id)) onAnswer(chosen.filter((item) => item !== id).join(","));
    else if (!full) onAnswer([...chosen, id].join(","));
  }
  return (
    <div className="space-y-2" role="group" aria-label="Answers">
      {question.options.map((option, i) => {
        const selected = chosen.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            role="checkbox"
            aria-checked={selected}
            aria-disabled={!selected && full}
            onClick={() => toggle(option.id)}
            className={`${choiceClass(selected)} ${!selected && full ? "opacity-60" : ""}`}
          >
            <span className={`${badgeClass(selected)} rounded-sm`}>{selected ? "✓" : LETTERS[i]}</span>
            <span className="pt-0.5">{option.text}</span>
          </button>
        );
      })}
      <p className="text-xs text-muted" aria-live="polite">
        {chosen.length} of {limit} chosen{full ? ": untick one to change your choice." : "."}
      </p>
    </div>
  );
}

/** Put in order: numbered places. Drag items in, or tap an item to put it in the next empty place. */
function OrderAnswers({ question, answer, onAnswer }: Props) {
  const count = question.options.length;
  const slots = Array.from({ length: count }, (_, index) => splitAnswer(answer)[index] ?? "");
  const byId = new Map(question.options.map((option) => [option.id, option]));
  const waiting = question.options.filter((option) => !slots.includes(option.id));
  const [over, setOver] = useState<number | null>(null);

  const save = (next: string[]) => onAnswer(next.some(Boolean) ? next.join(",") : "");
  /** Puts an item in a place; an item already placed elsewhere swaps with what was there. */
  function place(id: string, index: number) {
    const next = [...slots];
    const from = next.indexOf(id);
    if (from >= 0) next[from] = next[index];
    next[index] = id;
    save(next);
  }
  const tapPlace = (id: string) => {
    const empty = slots.indexOf("");
    if (empty >= 0) place(id, empty);
  };
  const remove = (index: number) => save(slots.map((id, i) => (i === index ? "" : id)));
  const move = (index: number, by: number) => {
    const to = index + by;
    if (to < 0 || to >= count) return;
    const next = [...slots];
    [next[index], next[to]] = [next[to], next[index]];
    save(next);
  };
  const drop = (event: DragEvent, index: number) => {
    event.preventDefault();
    setOver(null);
    const id = event.dataTransfer.getData(DRAG_TYPE);
    if (byId.has(id)) place(id, index);
  };

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div>
        <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-wide text-muted">Items</p>
        <div className="space-y-2">
          {waiting.map((option) => (
            <button
              key={option.id}
              type="button"
              draggable
              onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, option.id)}
              onClick={() => tapPlace(option.id)}
              className={`${chipClass} block w-full`}
            >
              {option.text}
            </button>
          ))}
          {!waiting.length && <p className="rounded-md border border-dashed border-border px-3 py-3 text-sm text-muted">Every item is placed.</p>}
        </div>
      </div>
      <div>
        <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-wide text-muted">Your order</p>
        <ol className="space-y-2">
          {slots.map((id, index) => {
            const option = byId.get(id);
            return (
              <li
                key={index}
                onDragOver={(event) => {
                  event.preventDefault();
                  setOver(index);
                }}
                onDragLeave={() => setOver(null)}
                onDrop={(event) => drop(event, index)}
                className={`flex min-h-12 items-center gap-3 rounded-md border px-3 py-2 text-sm transition ${
                  over === index ? "border-emerald-500 bg-emerald-500/10" : option ? "border-emerald-500/50 bg-emerald-500/5" : "border-dashed border-border"
                }`}
              >
                <span className="w-5 shrink-0 font-mono text-xs font-semibold text-muted">{index + 1}.</span>
                {option ? (
                  <>
                    <span
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, option.id)}
                      className="min-w-0 flex-1 cursor-grab leading-6"
                    >
                      {option.text}
                    </span>
                    <span className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move ${option.text} up`} className="rounded border border-border px-1.5 text-xs disabled:opacity-30">
                        ↑
                      </button>
                      <button type="button" onClick={() => move(index, 1)} disabled={index === count - 1} aria-label={`Move ${option.text} down`} className="rounded border border-border px-1.5 text-xs disabled:opacity-30">
                        ↓
                      </button>
                      <button type="button" onClick={() => remove(index)} aria-label={`Take ${option.text} out`} className="rounded border border-border px-1.5 text-xs">
                        ✕
                      </button>
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-muted">Drop or tap an item</span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** Match: each item gets one answer. Drag an answer onto an item, or pick it from the item's list. */
function MatchAnswers({ question, answer, onAnswer }: Props) {
  const pairs = matchPairs(answer);
  const targets = question.targets ?? [];
  const targetText = new Map(targets.map((target) => [target.id, target.text]));
  const used = new Set(Object.values(pairs));
  const [over, setOver] = useState<string | null>(null);

  /** One answer per item: giving it to this item takes it from any other. */
  function assign(itemId: string, targetId: string) {
    const next: Record<string, string> = {};
    for (const [item, target] of Object.entries(pairs)) if (target !== targetId && item !== itemId) next[item] = target;
    if (targetId) next[itemId] = targetId;
    onAnswer(writeMatch(next));
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-wide text-muted">Answers</p>
        <div className="flex flex-wrap gap-2">
          {targets.map((target) => (
            <span
              key={target.id}
              draggable
              onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, target.id)}
              className={`${chipClass} ${used.has(target.id) ? "opacity-40" : ""}`}
            >
              {target.text}
            </span>
          ))}
        </div>
      </div>
      <ul className="space-y-2">
        {question.options.map((item) => {
          const chosen = pairs[item.id] ?? "";
          return (
            <li
              key={item.id}
              onDragOver={(event) => {
                event.preventDefault();
                setOver(item.id);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(event) => {
                event.preventDefault();
                setOver(null);
                const id = event.dataTransfer.getData(DRAG_TYPE);
                if (targetText.has(id)) assign(item.id, id);
              }}
              className={`grid gap-2 rounded-md border px-3 py-2.5 text-sm transition sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center ${
                over === item.id ? "border-emerald-500 bg-emerald-500/10" : chosen ? "border-emerald-500/50 bg-emerald-500/5" : "border-border"
              }`}
            >
              <span className="font-medium leading-6">{item.text}</span>
              <select
                value={chosen}
                onChange={(event) => assign(item.id, event.target.value)}
                aria-label={`Answer for ${item.text}`}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Choose or drop an answer…</option>
                {targets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.text}
                    {used.has(target.id) && pairs[item.id] !== target.id ? " (used)" : ""}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

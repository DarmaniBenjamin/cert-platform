"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { LabTask } from "@/lib/netsim/labs";
import type { Inline, PublicBlock, PublicSection } from "@/lib/lessons/content";
import { playSound } from "@/components/ui/sounds";
import { LessonDrill } from "@/components/learning/lesson-drill";
import { ProofNote } from "@/components/labs/lab-flag-panel";
import { GlossaryText } from "@/components/ui/glossary-term";
import { PacketWalkthrough } from "@/components/learning/packet-walkthrough";
import { PythonBlock } from "@/components/learning/python-block";

const MONO = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

/** Ids of knowledge checks the server has marked correct. */
export type Answers = string[];

/** Answers and corrections live on the server; these call it. */
export type LessonApi = {
  check: (questionId: string, value: string) => Promise<boolean | null>;
  correction: (correctionId: string) => Promise<string | null>;
};

export type LessonLabView = {
  tasks: LabTask[];
  progress: boolean[];
  required: number[];
  started: boolean;
  /** Tests the student still has to run for the last task (see Lab.proofsToRun). */
  proofs?: { from: string; command: string }[];
  /** The lab pane is open; openLab opens it (the lab stays closed until the student asks). */
  open?: boolean;
  openLab?: () => void;
};

type Props = {
  sections: PublicSection[];
  answers: Answers;
  api: LessonApi;
  lab: LessonLabView | null;
  openSections: number[];
  onToggleSection: (index: number) => void;
};

function InlineText({ parts }: { parts: Inline[] }) {
  // Every glossary word in the text gets a popup, however often it appears (not inside code).
  return (
    <>
      {parts.map((part, index) =>
        part.kind === "bold" ? (
          <strong key={index} className="font-semibold text-foreground">
            <GlossaryText text={part.text} />
          </strong>
        ) : part.kind === "code" ? (
          <code key={index} style={MONO} className="rounded bg-surface-secondary px-1.5 py-0.5 text-[0.85em] text-emerald-700 dark:text-emerald-300">
            {part.text}
          </code>
        ) : (
          <span key={index}>
            <GlossaryText text={part.text} />
          </span>
        )
      )}
    </>
  );
}

function Lines({ lines }: { lines: Inline[][] }) {
  return (
    <>
      {lines.map((line, index) => (
        <span key={index}>
          {index > 0 && <br />}
          <InlineText parts={line} />
        </span>
      ))}
    </>
  );
}

/** Terminal-style block; the prompt (up to # or >) is highlighted on each line. */
export function Terminal({ text, label }: { text: string; label?: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0b1110]">
      {label && <div className="border-b border-white/10 px-4 py-2 text-[0.625rem] font-semibold tracking-widest text-white/40">{label.toUpperCase()}</div>}
      <pre style={MONO} className="overflow-x-auto px-4 py-3 text-[0.8125rem] leading-6 text-emerald-100/90 sm:text-[0.875rem]">
        {text.split("\n").map((line, index) => {
          const prompt = line.match(/^(\S+?[#>]\s?)(.*)$/);
          return (
            <div key={index} className="min-h-5 whitespace-pre">
              {prompt ? (
                <>
                  <span className="text-emerald-300">{prompt[1]}</span>
                  <span className="text-white">{prompt[2]}</span>
                </>
              ) : (
                line
              )}
            </div>
          );
        })}
      </pre>
    </div>
  );
}

function Correction({ id, label, api }: { id: string; label: string; api: LessonApi }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (text !== null) return;
    setState("loading");
    const result = await api.correction(id).catch(() => null);
    if (result === null) setState("error");
    else {
      setText(result);
      setState("idle");
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-center">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-5 py-2 text-xs font-medium transition hover:border-emerald-500/50 hover:text-primary"
        >
          <span aria-hidden>{open ? "▾" : "▸"}</span>
          {open ? label.replace(/^Show/, "Hide") : label}
        </button>
      </div>
      {open && state === "loading" && <p className="text-center text-xs text-muted">Loading…</p>}
      {open && state === "error" && <p className="text-center text-xs text-red-500">Could not load the correction. Try again.</p>}
      {open && text !== null && <Terminal text={text} />}
    </div>
  );
}

function ShortQuestion({ block, done, api, onCorrect }: { block: Extract<PublicBlock, { type: "short" }>; done: boolean; api: LessonApi; onCorrect: (id: string) => void }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "wrong" | "error">("idle");
  // The typing guide: one underscore per character of the answer, each replaced as the student types.
  // It sits over the input in the same monospaced font, so the letters land on the underscores.
  const input = useRef<HTMLInputElement>(null);
  const guideText = useRef<HTMLSpanElement>(null);
  const [scroll, setScroll] = useState(0);
  const [guideCut, setGuideCut] = useState(false);
  const hintId = useId();
  const guide = block.guide;
  const showGuide = !!guide && !done;
  const words = guide ? guide.split(" ").length : 0;
  const followScroll = () => setScroll(input.current?.scrollLeft ?? 0);
  // On a narrow screen a long answer's guide runs past the box, so a count shows the full length.
  useEffect(() => {
    const box = input.current;
    if (!guide || !box) return;
    const measure = () => setGuideCut((guideText.current?.scrollWidth ?? 0) > box.clientWidth - 24);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [guide, done]);
  // The input is disabled while an answer is checked, which drops focus: put the cursor back to try again.
  useEffect(() => {
    if (state === "wrong") input.current?.focus();
  }, [state]);

  return (
    <div className="space-y-2">
      <p className="text-sm text-foreground/90">
        <GlossaryText text={block.question} only={block.gloss} />
      </p>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={async (event) => {
          event.preventDefault();
          setState("checking");
          const correct = await api.check(block.id, value).catch(() => null);
          if (correct === null) setState("error");
          else if (correct) {
            setState("idle");
            playSound("correct");
            onCorrect(block.id);
          } else {
            playSound("wrong");
            setState("wrong");
          }
        }}
      >
        <div className="min-w-0 flex-1">
          <div className="relative">
            <input
              ref={input}
              value={done && !value ? "Answered correctly" : value}
              onChange={(event) => {
                setValue(event.target.value);
                setState("idle");
                requestAnimationFrame(followScroll);
              }}
              onScroll={followScroll}
              onSelect={followScroll}
              disabled={done || state === "checking"}
              placeholder={guide ? undefined : "Type your answer"}
              aria-label={block.question}
              aria-describedby={guide ? hintId : undefined}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className={`w-full rounded-lg border bg-surface-secondary/60 px-3 py-2 text-sm leading-5 outline-none transition focus:border-emerald-500 ${
                guide ? "font-mono tracking-[0.12em]" : ""
              } ${done ? "border-emerald-500/60 text-muted" : state === "wrong" ? "border-red-400 focus:border-red-400" : "border-border"}`}
            />
            {showGuide && (
              <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg border border-transparent px-3 py-2 font-mono text-sm leading-5 tracking-[0.12em] whitespace-pre">
                <span ref={guideText} className="inline-block" style={{ transform: `translateX(-${scroll}px)` }}>
                  <span className="invisible">{value}</span>
                  <span className="text-muted">{guide.slice(value.length)}</span>
                </span>
              </div>
            )}
          </div>
          {showGuide && guideCut && (
            <p aria-hidden className="mt-1 text-right font-mono text-[0.6875rem] text-muted">
              {value.length} / {guide.length} characters
            </p>
          )}
          {guide && (
            <span id={hintId} className="sr-only">
              The answer is {guide.replace(/ /g, "").length} characters{words > 1 ? `, in ${words} words` : ""}.
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={done || !value.trim() || state === "checking"}
          className={`shrink-0 rounded-lg px-5 py-2 text-xs font-semibold transition sm:w-44 ${
            done ? "bg-emerald-500 text-black" : "border border-border hover:border-emerald-500/50 disabled:opacity-50"
          }`}
        >
          {done ? "✓ Correct answer" : state === "checking" ? "Checking…" : "Submit"}
        </button>
      </form>
      {state === "wrong" && !done && <p className="text-xs text-red-500">Not quite — try again.</p>}
      {state === "error" && <p className="text-xs text-red-500">Could not check your answer. Try again.</p>}
    </div>
  );
}

function ChoiceQuestion({ block, done, api, onCorrect }: { block: Extract<PublicBlock, { type: "choice" }>; done: boolean; api: LessonApi; onCorrect: (id: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<"idle" | "checking" | "right" | "wrong" | "error">("idle");
  return (
    <div className="space-y-2">
      <p className="text-sm text-foreground/90">
        <GlossaryText text={block.question} only={block.gloss} />
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {block.options.map((option) => {
          const chosen = picked === option;
          const state = chosen && result === "right" ? "right" : chosen && result === "wrong" ? "wrong" : "idle";
          return (
            <button
              key={option}
              type="button"
              disabled={done || result === "checking"}
              onClick={async () => {
                setPicked(option);
                setResult("checking");
                const correct = await api.check(block.id, option).catch(() => null);
                if (correct === null) setResult("error");
                else {
                  setResult(correct ? "right" : "wrong");
                  playSound(correct ? "correct" : "wrong");
                  if (correct) onCorrect(block.id);
                }
              }}
              className={`rounded-lg border px-4 py-2.5 text-left text-sm transition disabled:cursor-default ${
                state === "right"
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : state === "wrong"
                    ? "border-red-400 bg-red-500/5 text-red-600 dark:text-red-300"
                    : "border-border hover:border-emerald-500/50"
              }`}
            >
              {state === "right" ? "✓ " : state === "wrong" ? "✗ " : ""}
              {option}
            </button>
          );
        })}
      </div>
      {done && result !== "right" && <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">✓ Answered correctly</p>}
      {result === "wrong" && !done && <p className="text-xs text-red-500">Not quite — try another option.</p>}
      {result === "error" && <p className="text-xs text-red-500">Could not check your answer. Try again.</p>}
    </div>
  );
}

export function TaskCard({ index, lab }: { index: number; lab: LessonLabView }) {
  const [open, setOpen] = useState(false);
  const task = lab.tasks[index];
  if (!task) return <p className="text-xs text-amber-600">This lesson refers to task {index + 1}, but the lab only has {lab.tasks.length} tasks.</p>;
  const done = lab.progress[index];
  const optional = !lab.required.includes(index);

  return (
    <div className={`rounded-xl border p-4 transition ${done ? "border-emerald-500/50 bg-emerald-500/5" : "border-border bg-surface-secondary/30"}`}>
      <div className="flex gap-3">
        <span
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold ${
            done ? "bg-emerald-500 text-black" : "border border-border text-muted"
          }`}
          aria-label={done ? "Complete" : "Not complete"}
        >
          {done ? "✓" : index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`text-sm font-semibold ${done ? "text-emerald-700 dark:text-emerald-300" : ""}`}>
              Lab task {index + 1}: <GlossaryText text={task.title} />
            </p>
            {optional && <span className="rounded-md border border-border px-2 py-0.5 text-[0.625rem] text-muted">Optional</span>}
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">
            <GlossaryText text={task.detail} />
          </p>
          <p className="mt-2 text-[0.6875rem] text-muted">
            {done
              ? "Checked against your live network ✓"
              : lab.open === false
                ? "Not done yet."
                : lab.started
                  ? "Not done yet — use the console on the right."
                  : "Start the lab on the right to work on this task."}
            {!done && lab.open === false && lab.openLab && (
              <>
                {" "}
                <button type="button" onClick={lab.openLab} className="font-semibold text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400">
                  Open lab →
                </button>
              </>
            )}
          </p>
          {!done && index === lab.tasks.length - 1 && <ProofNote items={lab.proofs ?? []} />}
          {task.hint && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium transition hover:border-emerald-500/50 hover:text-primary"
              >
                <span aria-hidden>{open ? "▾" : "▸"}</span>
                {open ? "Hide correction" : "Show correction"}
              </button>
              {open && (
                <div style={MONO} className="mt-2 rounded-lg bg-[#0b1110] px-3 py-2.5 text-[0.6875rem] leading-5">
                  {task.hint.map(([prompt, command], line) =>
                    prompt ? (
                      <div key={line} className="flex gap-1.5">
                        <span className="shrink-0 text-emerald-400/70">{prompt}</span>
                        <span className="min-w-0 break-words text-white">{command}</span>
                      </div>
                    ) : (
                      <div key={line} className="italic text-white/40">
                        {command}
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type Shared = Pick<Props, "answers" | "api" | "lab"> & { onCorrect: (id: string) => void };

function BlockView({ block, answers, api, lab, onCorrect }: { block: PublicBlock } & Shared) {
  switch (block.type) {
    case "heading":
      return (
        <h3 className="pt-2 text-lg font-semibold tracking-tight">
          <GlossaryText text={block.text} />
        </h3>
      );
    case "paragraph":
      return (
        <p className="text-sm leading-7 text-foreground/85 sm:text-[0.9375rem]">
          <Lines lines={block.lines} />
        </p>
      );
    case "list":
      return (
        <ul className="list-disc space-y-1.5 pl-6 text-sm leading-7 text-foreground/85 sm:text-[0.9375rem]">
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineText parts={item} />
            </li>
          ))}
        </ul>
      );
    case "image":
      return (
        <figure className="space-y-2">
          {/* Lesson images are author-supplied URLs of any size, so a plain img is used. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.src} alt={block.caption || "Lesson illustration"} loading="lazy" className="mx-auto max-h-[23.3333rem] w-auto max-w-full rounded-xl border border-border bg-white" />
          {block.caption && <figcaption className="text-center text-xs italic text-muted">{block.caption}</figcaption>}
        </figure>
      );
    case "note":
      return (
        <div className="rounded-xl border-l-4 border-emerald-500 bg-emerald-500/5 px-4 py-3 text-sm leading-6 text-foreground/85">
          <Lines lines={block.lines} />
        </div>
      );
    case "cli":
      return <Terminal text={block.text} label={block.label} />;
    case "correction":
      return <Correction id={block.id} label={block.label} api={api} />;
    case "short":
      return <ShortQuestion block={block} done={answers.includes(block.id)} api={api} onCorrect={onCorrect} />;
    case "choice":
      return <ChoiceQuestion block={block} done={answers.includes(block.id)} api={api} onCorrect={onCorrect} />;
    case "task":
      return lab ? <TaskCard index={block.index} lab={lab} /> : null;
    case "drill":
      return <LessonDrill kinds={block.kinds} goal={block.goal} />;
    case "table":
      return (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
            <thead className="bg-foreground/[0.04]">
              <tr>
                {block.header.map((cell, index) => (
                  <th key={index} scope="col" className="border-b border-border px-3 py-2 text-xs font-semibold text-foreground/80">
                    <InlineText parts={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, index) => (
                <tr key={index} className="border-b border-border/60 last:border-0">
                  {row.map((cell, at) => (
                    <td key={at} className={`px-3 py-2 align-top leading-6 ${at === 0 ? "font-medium" : "text-foreground/85"}`}>
                      <InlineText parts={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "python":
      return <PythonBlock title={block.title} code={block.code} lab={block.lab} expect={block.expect} />;
    case "walkthrough":
      return <PacketWalkthrough title={block.title} devices={block.devices} steps={block.steps} />;
  }
}

function Blocks({ blocks, ...rest }: { blocks: PublicBlock[] } & Shared) {
  const items: ReactNode[] = [];
  let questionsShown = false;
  blocks.forEach((block, index) => {
    // A short heading in front of the first knowledge check of each section.
    if ((block.type === "short" || block.type === "choice") && !questionsShown) {
      questionsShown = true;
      items.push(
        <p key={`qh${index}`} className="border-b border-border pb-2 pt-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          Answer the question{blocks.filter((item) => item.type === "short" || item.type === "choice").length > 1 ? "s" : ""} below
        </p>
      );
    }
    items.push(<BlockView key={index} block={block} {...rest} />);
  });
  return <div className="space-y-5">{items}</div>;
}

/** Done when every knowledge check is answered correctly and every required lab task it shows passes. */
export function sectionStatus(section: PublicSection, answers: Answers, lab: LessonLabView | null) {
  let total = 0;
  let done = 0;
  for (const block of section.blocks) {
    if (block.type === "short" || block.type === "choice") {
      total++;
      if (answers.includes(block.id)) done++;
    } else if (block.type === "task" && lab && lab.required.includes(block.index)) {
      total++;
      if (lab.progress[block.index]) done++;
    }
  }
  return { total, done };
}

type FlowProps = {
  /** Shown at the end of the last titled section (the "complete lesson" step). */
  finish?: ReactNode;
  /** Close a section and open the one after it. Without it, no Continue buttons are shown. */
  onContinue?: (index: number) => void;
};

export function LessonContent({
  sections,
  answers,
  api,
  onCorrect,
  lab,
  openSections,
  onToggleSection,
  finish,
  onContinue,
}: Props & FlowProps & { onCorrect: (id: string) => void }) {
  let number = 0;
  const titled = sections.map((section, index) => (section.title !== null ? index : -1)).filter((index) => index >= 0);
  const lastTitled = titled[titled.length - 1];
  return (
    <div className="space-y-3">
      {sections.map((section, index) => {
        if (section.title === null) {
          return (
            <div key={index} className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
              <Blocks blocks={section.blocks} answers={answers} api={api} onCorrect={onCorrect} lab={lab} />
            </div>
          );
        }
        number++;
        const open = openSections.includes(index);
        const { total, done } = sectionStatus(section, answers, lab);
        const complete = total > 0 && done === total;
        const title = /^\d+[.)]/.test(section.title) ? section.title : `${number}. ${section.title}`;
        return (
          <div key={index} id={`lesson-section-${index}`} className="scroll-mt-4 overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
            <button
              type="button"
              onClick={() => onToggleSection(index)}
              aria-expanded={open}
              className="flex w-full items-center gap-3 px-5 py-4 text-left transition hover:bg-surface-secondary/40"
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${complete ? "bg-emerald-500" : total > 0 && done > 0 ? "bg-amber-400" : "bg-sky-500/70"}`}
                aria-hidden
              />
              <span className="flex-1 text-sm font-semibold">{title}</span>
              {total > 0 && (
                <span className="text-[0.6875rem] text-muted">
                  {done}/{total}
                </span>
              )}
              <span className="text-xs text-muted" aria-hidden>
                {open ? "▴" : "▾"}
              </span>
            </button>
            {open && (
              <div className="border-t border-border px-5 py-6 sm:px-7">
                {section.blocks.length ? (
                  <Blocks blocks={section.blocks} answers={answers} api={api} onCorrect={onCorrect} lab={lab} />
                ) : (
                  <p className="text-sm text-muted">This section has no content yet.</p>
                )}
                {index === lastTitled
                  ? finish
                  : onContinue && (
                      <div className="mt-8 flex justify-end border-t border-border pt-5">
                        <button
                          type="button"
                          onClick={() => onContinue(index)}
                          className="inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/5 px-5 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-500/10 dark:text-emerald-300"
                        >
                          <span className="truncate">Continue</span>
                          <span aria-hidden>↓</span>
                        </button>
                      </div>
                    )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

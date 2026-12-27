"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ClipboardEvent, type KeyboardEvent } from "react";
import { playSound } from "@/components/ui/sounds";
import { Feedback, MONO, PrimaryButton, SmallButton, Tip, ToolCard } from "./shell";

/**
 * "[interactive board-builder]": teaches the exam-day whiteboard table from a blank page,
 * one row at a time, then drills it against a 30-second goal.
 */

const BLOCK = [128, 64, 32, 16, 8, 4, 2, 1];
const ROWS: { label: string; values: string[]; prefix: boolean }[] = [
  { label: "Group size", values: BLOCK.map(String), prefix: false },
  { label: "Subnet mask", values: BLOCK.map((block) => String(256 - block)), prefix: false },
  { label: "CIDR (octet 4)", values: BLOCK.map((_, i) => `/${25 + i}`), prefix: true },
  { label: "(octet 3)", values: BLOCK.map((_, i) => `/${17 + i}`), prefix: true },
  { label: "(octet 2)", values: BLOCK.map((_, i) => `/${9 + i}`), prefix: true },
  { label: "(octet 1)", values: BLOCK.map((_, i) => `/${1 + i}`), prefix: true },
];
const ALL_ROWS = ROWS.map((_, index) => index);
const CELLS = ROWS.length * BLOCK.length;
const GOAL = 30;

/** The four learning steps: which rows each one builds, and in which direction you fill them. */
const STEPS: { title: string; rows: number[]; rightToLeft: boolean; rule: string; hint: string }[] = [
  {
    title: "Group sizes, left to right",
    rows: [0],
    rightToLeft: false,
    rule: "Start at 128 and halve each time as you move right.",
    hint: "128, 64, 32, 16, 8, 4, 2, 1.",
  },
  {
    title: "CIDR row: /25 to /32",
    rows: [2],
    rightToLeft: false,
    rule: "Skip the subnet mask line for now. Under 128 write /25, then count up one per box. You can skip typing the /.",
    hint: "/25, /26, /27, /28, /29, /30, /31, /32.",
  },
  {
    title: "Three more CIDR rows",
    rows: [3, 4, 5],
    rightToLeft: false,
    rule: "Each new row is the row above minus 8: /25 becomes /17, then /9, then /1. Same column, same group size.",
    hint: "/17 to /24, then /9 to /16, then /1 to /8.",
  },
  {
    title: "Subnet mask, last",
    rows: [1],
    rightToLeft: false,
    rule: "Add up the group sizes as you go: 128, then +64 = 192, +32 = 224 … The last three are always 252, 254, 255.",
    hint: "128, 192, 224, 240, 248, 252, 254, 255.",
  },
];

/** Typing order for the whole board: the order you write it on exam day. */
const EXAM_ORDER = [0, 2, 3, 4, 5, 1];

const clean = (text: string) => text.trim().replace(/^\//, "");
const keyOf = (row: number, col: number) => `${row}-${col}`;
const isRight = (cells: Record<string, string>, row: number, col: number) => clean(cells[keyOf(row, col)] ?? "") === clean(ROWS[row].values[col]);

/** The order the cursor moves through the editable cells. */
function cellOrder(rows: number[], rightToLeft: boolean) {
  return rows.flatMap((row) => BLOCK.map((_, i) => ({ row, col: rightToLeft ? BLOCK.length - 1 - i : i })));
}

/** Wall clock, read only from event handlers and the ticking interval. */
const clock = () => Date.now();

const fmt = (seconds: number) => (seconds >= 60 ? `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, "0")}` : `${seconds.toFixed(1)}s`);

// Personal best and recent attempts, kept in this browser only.
const STORE = "passpath-board-builder";
const EVENT = "passpath-board-builder";
type Record_ = { best: number | null; recent: number[] };

function readStore(): string | null {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
}

function useRecord(): Record_ {
  const raw = useSyncExternalStore(
    (notify) => {
      window.addEventListener(EVENT, notify);
      window.addEventListener("storage", notify);
      return () => {
        window.removeEventListener(EVENT, notify);
        window.removeEventListener("storage", notify);
      };
    },
    readStore,
    () => null
  );
  try {
    return raw ? (JSON.parse(raw) as Record_) : { best: null, recent: [] };
  } catch {
    return { best: null, recent: [] };
  }
}

function saveTime(seconds: number) {
  try {
    const current = JSON.parse(localStorage.getItem(STORE) ?? "null") as Record_ | null;
    const best = current?.best == null ? seconds : Math.min(current.best, seconds);
    const recent = [seconds, ...(current?.recent ?? [])].slice(0, 5);
    localStorage.setItem(STORE, JSON.stringify({ best, recent }));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Storage blocked: the time still shows, it just isn't remembered.
  }
}

function verdict(seconds: number) {
  if (seconds <= GOAL) return { ok: true, text: "Exam-ready. That's under 30 seconds: write it exactly like this on the whiteboard." };
  if (seconds <= 45) return { ok: false, text: "Close. A few more runs and you'll be under 30 seconds." };
  if (seconds <= 75) return { ok: false, text: "Good, the table is in your head. Now it's just speed: say the rows in your head as you type them." };
  return { ok: false, text: "You know how to build it. Go back to Build until you don't need to think about any row, then race again." };
}

type Stage = "learn" | "build" | "race";

export function BoardBuilderTool() {
  const [stage, setStage] = useState<Stage>("learn");
  const [step, setStep] = useState(0);
  const [cells, setCells] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showHint, setShowHint] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // Race state.
  const [raceMode, setRaceMode] = useState<"type" | "paper">("type");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [finished, setFinished] = useState<number | null>(null);
  const [paperCheck, setPaperCheck] = useState(false);
  const inputs = useRef<Map<string, HTMLInputElement>>(new Map());
  const record = useRecord();

  const editable = stage === "learn" ? STEPS[step].rows : stage === "race" && raceMode === "paper" ? [] : EXAM_ORDER;
  const doneRows = stage === "learn" ? STEPS.slice(0, step).flatMap((item) => item.rows) : [];
  const shownRows = ALL_ROWS;
  const order = cellOrder(editable, stage === "learn" && STEPS[step].rightToLeft);
  const editableDone = order.every(({ row, col }) => isRight(cells, row, col));
  const rightCount = ALL_ROWS.reduce((sum, row) => sum + BLOCK.filter((_, col) => isRight(cells, row, col)).length, 0);
  const running = startedAt !== null && finished === null;
  const elapsed = startedAt === null ? 0 : ((finished ?? now) - startedAt) / 1000;

  // The race clock ticks on screen while it runs.
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(clock()), 100);
    return () => window.clearInterval(timer);
  }, [running]);

  function reset(next: Stage, nextStep = 0) {
    setStage(next);
    setStep(nextStep);
    setCells({});
    setTouched({});
    setShowHint(false);
    setRevealed(false);
    setStartedAt(null);
    setFinished(null);
    setPaperCheck(false);
  }

  function focusCell(index: number) {
    const target = order[index];
    if (!target) return;
    const element = inputs.current.get(keyOf(target.row, target.col));
    element?.focus();
    element?.select();
  }

  function indexOf(row: number, col: number) {
    return order.findIndex((cell) => cell.row === row && cell.col === col);
  }

  function setCell(row: number, col: number, value: string) {
    const key = keyOf(row, col);
    const next = { ...cells, [key]: value };
    setCells(next);
    if (stage === "race" && startedAt === null) {
      const start = clock();
      setStartedAt(start);
      setNow(start);
    }
    const right = clean(value) === clean(ROWS[row].values[col]);
    if (right) {
      setTouched((previous) => ({ ...previous, [key]: true }));
      focusCell(indexOf(row, col) + 1);
    }
    // Finished?
    const allRight = order.every((cell) => clean(next[keyOf(cell.row, cell.col)] ?? "") === clean(ROWS[cell.row].values[cell.col]));
    if (allRight && right) {
      if (stage === "race") {
        const end = clock();
        const seconds = Math.round(((end - (startedAt ?? end)) / 1000) * 10) / 10;
        setFinished(end);
        saveTime(seconds);
        playSound(seconds <= GOAL ? "complete" : "task");
      } else {
        playSound(stage === "learn" && step < STEPS.length - 1 ? "correct" : "task");
      }
    }
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>, row: number, col: number) {
    const index = indexOf(row, col);
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      setTouched((previous) => ({ ...previous, [keyOf(row, col)]: true }));
      focusCell(index + 1);
    } else if (event.key === "Backspace" && !(cells[keyOf(row, col)] ?? "")) {
      event.preventDefault();
      focusCell(index - 1);
    }
  }

  /** Pasting "128 64 32 …" fills the cells from here on. */
  function onPaste(event: ClipboardEvent<HTMLInputElement>, row: number, col: number) {
    const parts = event.clipboardData.getData("text").trim().split(/[\s,]+/).filter(Boolean);
    if (parts.length < 2) return;
    event.preventDefault();
    const start = indexOf(row, col);
    const next = { ...cells };
    parts.forEach((part, i) => {
      const cell = order[start + i];
      if (cell) next[keyOf(cell.row, cell.col)] = part;
    });
    setCells(next);
    setTouched((previous) => ({ ...previous, ...Object.fromEntries(parts.map((_, i) => order[start + i]).filter(Boolean).map((cell) => [keyOf(cell.row, cell.col), true])) }));
  }

  function startPaper() {
    const start = clock();
    setStartedAt(start);
    setNow(start);
    setFinished(null);
    setPaperCheck(false);
  }

  function stopPaper() {
    setFinished(clock());
    setPaperCheck(true);
  }

  const learnStep = STEPS[step];
  const paperRunning = stage === "race" && raceMode === "paper" && running;
  const showKey = revealed || (stage === "race" && raceMode === "paper" && paperCheck);

  return (
    <ToolCard
      label="Interactive"
      title="Build the board from scratch"
      intro="Learn the four rows, build the whole board from a blank page, then race the clock. The goal is all 48 boxes in 30 seconds, the way you'll write it on exam day."
      actions={
        <>
          <SmallButton active={stage === "learn"} onClick={() => reset("learn")}>
            1. Learn
          </SmallButton>
          <SmallButton active={stage === "build"} onClick={() => reset("build")}>
            2. Build
          </SmallButton>
          <SmallButton active={stage === "race"} onClick={() => reset("race")}>
            3. Beat 30s
          </SmallButton>
        </>
      }
    >
      {stage === "learn" && (
        <div className="mb-3 rounded-xl border border-border bg-background p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {STEPS.map((item, index) => (
              <span
                key={item.title}
                className={`h-1.5 w-10 rounded-full ${index < step ? "bg-emerald-500" : index === step ? "bg-violet-500" : "bg-foreground/10"}`}
              />
            ))}
            <span className="text-xs text-muted">
              Step {step + 1} of {STEPS.length}
            </span>
          </div>
          <p className="mt-2 font-semibold">{learnStep.title}</p>
          <p className="mt-1 text-sm leading-6 text-foreground/85">{learnStep.rule}</p>
          {showHint && <p className="mt-1 text-sm text-violet-700 dark:text-violet-300">{learnStep.hint}</p>}
          <p className="mt-1 text-xs text-muted">
            Space or Enter jumps to the next box; a right answer jumps on by itself.
          </p>
        </div>
      )}

      {stage === "build" && (
        <p className="mb-3 text-sm leading-6 text-muted">
          A blank board, no clock. Fill every box in exam-day order: group sizes, the four CIDR rows, then the subnet masks last. Wrong boxes turn red when you leave them.
        </p>
      )}

      {stage === "race" && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <SmallButton
            active={raceMode === "type"}
            onClick={() => {
              reset("race");
              setRaceMode("type");
            }}
          >
            Type it
          </SmallButton>
          <SmallButton
            active={raceMode === "paper"}
            onClick={() => {
              reset("race");
              setRaceMode("paper");
            }}
          >
            On paper
          </SmallButton>
          <span className="text-xs text-muted">
            {raceMode === "type"
              ? "The clock starts on your first keystroke and stops the moment all 48 boxes are right."
              : "Closest to exam day: grab paper or a whiteboard, press Start, write the board, press Stop, then check it against the key."}
          </span>
        </div>
      )}

      {stage === "race" && (
        <div className="mb-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <span style={MONO} className={`text-3xl font-semibold tabular-nums ${finished !== null && elapsed <= GOAL ? "text-emerald-600 dark:text-emerald-400" : running && elapsed > GOAL ? "text-amber-600 dark:text-amber-400" : ""}`}>
            {fmt(elapsed)}
          </span>
          <span className="text-sm text-muted">Goal: {GOAL}s</span>
          {raceMode === "type" && <span className="text-sm text-muted">{rightCount}/{CELLS} boxes right</span>}
          {record.best !== null && <span className="text-sm text-muted">Your best: {fmt(record.best)}</span>}
        </div>
      )}

      {/* The board itself, laid out the way you write it on the exam whiteboard. */}
      <div className="overflow-x-auto rounded-xl border-2 border-slate-400/60 bg-slate-50 p-2 dark:border-slate-500/50 dark:bg-slate-900/40">
        <table className="w-full min-w-[36rem] border-collapse">
          <tbody>
            {shownRows.map((row) => (
              <tr key={row}>
                <th scope="row" className="whitespace-nowrap py-1 pl-1 pr-2 text-left text-xs font-bold text-blue-600 dark:text-blue-400">
                  {ROWS[row].label}
                </th>
                {BLOCK.map((_, col) => {
                  const key = keyOf(row, col);
                  const answer = ROWS[row].values[col];
                  const canEdit = editable.includes(row) && !(stage === "race" && finished !== null);
                  if (!canEdit && stage === "learn" && !doneRows.includes(row)) {
                    return (
                      <td key={col} className="px-1 py-1 text-center text-base text-foreground/20">
                        ·
                      </td>
                    );
                  }
                  if (!canEdit && stage !== "race") {
                    return (
                      <td key={col} style={MONO} className="px-1 py-1 text-center text-base font-semibold text-foreground/75">
                        {answer}
                      </td>
                    );
                  }
                  if (!canEdit) {
                    const value = raceMode === "type" ? cells[key] : showKey ? answer : "";
                    return (
                      <td key={col} style={MONO} className={`px-1 py-1 text-center text-base font-semibold ${raceMode === "type" ? "text-emerald-600 dark:text-emerald-400" : "text-foreground/80"}`}>
                        {value || <span className="text-foreground/20">{paperRunning ? "…" : "·"}</span>}
                      </td>
                    );
                  }
                  const right = isRight(cells, row, col);
                  const value = cells[key] ?? "";
                  const wrong = !right && value !== "" && touched[key];
                  return (
                    <td key={col} className="px-0.5 py-1 text-center">
                      <input
                        ref={(element) => {
                          if (element) inputs.current.set(key, element);
                          else inputs.current.delete(key);
                        }}
                        aria-label={`${ROWS[row].label}, column ${col + 1}`}
                        value={revealed && !right ? answer : value}
                        readOnly={revealed}
                        onChange={(event) => setCell(row, col, event.target.value.replace(/\s/g, ""))}
                        onKeyDown={(event) => onKey(event, row, col)}
                        onPaste={(event) => onPaste(event, row, col)}
                        onBlur={() => value && setTouched((previous) => ({ ...previous, [key]: true }))}
                        placeholder={ROWS[row].prefix ? "/" : ""}
                        inputMode={ROWS[row].prefix ? "text" : "numeric"}
                        enterKeyHint="next"
                        spellCheck={false}
                        autoComplete="off"
                        style={MONO}
                        className={`w-14 rounded-md border bg-background px-1 py-1.5 text-center text-base outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 ${
                          right ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : wrong ? "border-red-400 bg-red-500/5" : revealed ? "border-amber-400 text-amber-700" : "border-border"
                        }`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {stage === "learn" && !editableDone && (
          <>
            <SmallButton onClick={() => setShowHint(true)} disabled={showHint}>
              Hint
            </SmallButton>
            <SmallButton onClick={() => focusCell(order.findIndex(({ row, col }) => !isRight(cells, row, col)))}>Go to the next empty box</SmallButton>
          </>
        )}
        {stage === "learn" && editableDone && step < STEPS.length - 1 && (
          <PrimaryButton
            onClick={() => {
              setStep(step + 1);
              setShowHint(false);
            }}
          >
            Next row →
          </PrimaryButton>
        )}
        {stage === "learn" && editableDone && step === STEPS.length - 1 && (
          <>
            <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">That&apos;s the whole board.</span>
            <PrimaryButton onClick={() => reset("build")}>Now build it from blank →</PrimaryButton>
          </>
        )}

        {stage === "build" && !editableDone && (
          <>
            <span className="text-sm text-muted">
              {rightCount}/{CELLS} boxes right
            </span>
            <SmallButton onClick={() => setRevealed(!revealed)}>{revealed ? "Hide the answers" : "Show the answers"}</SmallButton>
            {revealed && (
              <SmallButton
                onClick={() => {
                  setRevealed(false);
                  setCells({});
                  setTouched({});
                }}
              >
                Clear and try again
              </SmallButton>
            )}
          </>
        )}
        {stage === "build" && editableDone && (
          <>
            <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">All 48 right from a blank page.</span>
            <PrimaryButton onClick={() => reset("race")}>Now race the clock →</PrimaryButton>
          </>
        )}

        {stage === "race" && raceMode === "type" && finished === null && startedAt !== null && (
          <SmallButton onClick={() => reset("race")}>Give up and restart</SmallButton>
        )}
        {stage === "race" && raceMode === "paper" && startedAt === null && <PrimaryButton onClick={startPaper}>Start</PrimaryButton>}
        {paperRunning && <PrimaryButton onClick={stopPaper}>Stop</PrimaryButton>}
      </div>

      {stage === "race" && raceMode === "paper" && paperCheck && finished !== null && (
        <div className="mt-3 space-y-2">
          <p className="text-sm">The key is on the board. Was every box on your paper right?</p>
          <div className="flex flex-wrap gap-2">
            <SmallButton
              active
              onClick={() => {
                const seconds = Math.round(elapsed * 10) / 10;
                saveTime(seconds);
                playSound(seconds <= GOAL ? "complete" : "task");
                setPaperCheck(false);
              }}
            >
              Yes, all 48
            </SmallButton>
            <SmallButton
              onClick={() => {
                playSound("wrong");
                reset("race");
                setRaceMode("paper");
              }}
            >
              No, try again
            </SmallButton>
          </div>
        </div>
      )}

      {stage === "race" && finished !== null && !paperCheck && (
        <div className="mt-3 space-y-2">
          <Feedback ok={verdict(elapsed).ok}>
            <span className="font-semibold">{fmt(Math.round(elapsed * 10) / 10)}. </span>
            {verdict(elapsed).text}
          </Feedback>
          {record.recent.length > 1 && (
            <p className="text-xs text-muted">
              Last runs: {record.recent.map((seconds) => fmt(seconds)).join(" · ")}
            </p>
          )}
          <PrimaryButton
            onClick={() => {
              const mode = raceMode;
              reset("race");
              setRaceMode(mode);
            }}
          >
            Again
          </PrimaryButton>
        </div>
      )}

      <div className="mt-4">
        <Tip>
          Don&apos;t try to remember 48 numbers. Start at 128 and halve. /25 goes under 128, every CIDR row below is minus 8, and the subnet mask is the
          group sizes added up.
        </Tip>
      </div>
    </ToolCard>
  );
}

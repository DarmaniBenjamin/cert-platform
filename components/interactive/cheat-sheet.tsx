"use client";

import { useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { MONO, SmallButton, Tip, ToolCard } from "./shell";

/**
 * "[interactive cheat-sheet]": the subnetting table laid out exactly like the exam-day
 * whiteboard (group size, subnet mask, CIDR rows), then a mode that blanks it.
 */

const GROUP = [128, 64, 32, 16, 8, 4, 2, 1];
const ROWS: { label: string; note?: string; values: string[] }[] = [
  { label: "Group size", values: GROUP.map(String) },
  { label: "Subnet mask", values: GROUP.map((size) => String(256 - size)) },
  { label: "CIDR", note: "octet 4", values: GROUP.map((_, i) => `/${25 + i}`) },
  { label: "", note: "octet 3", values: GROUP.map((_, i) => `/${17 + i}`) },
  { label: "", note: "octet 2", values: GROUP.map((_, i) => `/${9 + i}`) },
  { label: "", note: "octet 1", values: GROUP.map((_, i) => `/${1 + i}`) },
];
/** Not written on exam day, but handy for "how many hosts?" questions. */
const HOSTS = GROUP.map((size) => String(Math.max(0, size - 2)));

const clean = (text: string) => text.trim().replace(/^\//, "");
const GOAL = 30;

export function CheatSheetTool() {
  const [mode, setMode] = useState<"study" | "recall">("study");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [best, setBest] = useState<number | null>(null);
  // The clock starts at the first box typed and stops at Check.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [took, setTook] = useState<number | null>(null);

  const total = ROWS.length * GROUP.length;
  const score = ROWS.reduce((sum, row, r) => sum + row.values.filter((value, c) => clean(answers[`${r}-${c}`] ?? "") === clean(value)).length, 0);

  function check() {
    setChecked(true);
    if (startedAt !== null) setTook(Math.round((Date.now() - startedAt) / 1000));
    setBest((previous) => Math.max(previous ?? 0, score));
    playSound(score === total ? "task" : score >= total * 0.75 ? "correct" : "wrong");
  }

  return (
    <ToolCard
      label="Interactive"
      title="The subnetting table"
      intro={
        mode === "study"
          ? "Laid out exactly how you'll write it on the exam whiteboard. Read it down a column: one column gives the group size, the subnet mask value and the prefix in every octet."
          : "Fill it in from memory, left to right: group sizes, then the CIDR rows, then the subnet masks. Prefixes can be typed with or without the /."
      }
      actions={
        <>
          <SmallButton active={mode === "study"} onClick={() => setMode("study")}>
            Study
          </SmallButton>
          <SmallButton
            active={mode === "recall"}
            onClick={() => {
              setMode("recall");
              setAnswers({});
              setChecked(false);
              setStartedAt(null);
              setTook(null);
            }}
          >
            Write it from memory
          </SmallButton>
        </>
      }
    >
      <div className="overflow-x-auto rounded-xl border-2 border-slate-400/60 bg-slate-50 p-2 dark:border-slate-500/50 dark:bg-slate-900/40">
        <table className="w-full min-w-[36rem] border-collapse">
          <tbody>
            {ROWS.map((row, r) => (
              <tr key={r}>
                <th scope="row" className="whitespace-nowrap py-1 pl-1 pr-2 text-left text-xs font-bold text-blue-600 dark:text-blue-400">
                  {row.label}
                  {row.note && <span className="ml-1 font-normal text-muted">({row.note})</span>}
                </th>
                {row.values.map((value, c) => {
                  const key = `${r}-${c}`;
                  const right = clean(answers[key] ?? "") === clean(value);
                  if (mode === "study") {
                    return (
                      <td key={c} style={MONO} className="px-1 py-1 text-center text-base font-semibold">
                        {value}
                      </td>
                    );
                  }
                  return (
                    <td key={c} className="px-0.5 py-1 text-center">
                      <input
                        aria-label={`${row.label || "CIDR"}${row.note ? ` ${row.note}` : ""}, column ${c + 1}`}
                        value={answers[key] ?? ""}
                        onChange={(event) => {
                          setAnswers((previous) => ({ ...previous, [key]: event.target.value }));
                          setChecked(false);
                          if (startedAt === null) setStartedAt(Date.now());
                        }}
                        inputMode={r >= 2 ? "text" : "numeric"}
                        placeholder={r >= 2 ? "/" : ""}
                        spellCheck={false}
                        autoComplete="off"
                        style={MONO}
                        className={`w-14 rounded-md border bg-background px-1 py-1.5 text-center text-base outline-none focus:border-violet-500 ${
                          !checked ? "border-border" : right ? "border-emerald-500 bg-emerald-500/10" : "border-red-400 bg-red-500/5"
                        }`}
                      />
                      {checked && !right && (
                        <span style={MONO} className="block text-[0.625rem] text-emerald-600 dark:text-emerald-400">
                          {value}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {mode === "study" && (
              <tr className="border-t border-dashed border-slate-400/50">
                <th scope="row" className="whitespace-nowrap py-1 pl-1 pr-2 text-left text-xs font-semibold text-muted">
                  Hosts <span className="font-normal">(extra)</span>
                </th>
                {HOSTS.map((value, c) => (
                  <td key={c} style={MONO} className="px-1 py-1 text-center text-sm text-muted">
                    {value}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {mode === "study" && (
        <p className="mt-2 text-xs text-muted">The hosts row (group size − 2) isn&apos;t part of the exam-day board. It&apos;s here for &quot;how many hosts?&quot; questions.</p>
      )}
      {mode === "recall" && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <SmallButton active onClick={check}>
            Check my table
          </SmallButton>
          {checked && (
            <span className={`text-sm font-semibold ${score === total ? "text-emerald-600 dark:text-emerald-400" : ""}`}>
              {score}/{total} boxes right{score === total ? ": perfect, you can write it on the exam." : ""}
            </span>
          )}
          {checked && took !== null && (
            <span className={`text-sm ${took <= GOAL ? "text-emerald-600 dark:text-emerald-400" : "text-muted"}`}>
              Time: {Math.floor(took / 60)}:{String(took % 60).padStart(2, "0")}
              {took <= GOAL ? " (exam-day speed)" : " (aim for under 30 seconds)"}
            </span>
          )}
          {!checked && startedAt !== null && <span className="text-xs text-muted">Timer running: press Check when you&apos;re done.</span>}
          {best !== null && <span className="text-xs text-muted">Best this session: {best}/{total}</span>}
        </div>
      )}
      <div className="mt-4">
        <Tip>
          Start at 128 and halve: 128 64 32 16 8 4 2 1. Under 128 the CIDR rows start /25, /17, /9, /1 and count up by one. The subnet mask is the group sizes
          added up as you go: 128, 192, 224 … 255.
        </Tip>
      </div>
    </ToolCard>
  );
}

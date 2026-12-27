"use client";

import { useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { MONO, SmallButton, Tip, ToolCard } from "./shell";
import { MASK_VALUES } from "@/lib/subnet/ipv4";

type Column = "mask" | "block" | "p2" | "p3" | "p4" | "hosts";

const ROWS = MASK_VALUES.map((mask, index) => {
  const bits = index + 1;
  return { bits, mask: String(mask), block: String(256 - mask), p2: `/${8 + bits}`, p3: `/${16 + bits}`, p4: `/${24 + bits}`, hosts: String(Math.max(0, 2 ** (8 - bits) - 2)) };
});

const COLUMNS: { key: Column; label: string; hint: string }[] = [
  { key: "mask", label: "Mask octet", hint: "running total of 128 64 32 16 8 4 2 1" },
  { key: "block", label: "Block size", hint: "256 − mask octet; halves every row" },
  { key: "p2", label: "In octet 2", hint: "/9 to /16" },
  { key: "p3", label: "In octet 3", hint: "/17 to /24" },
  { key: "p4", label: "In octet 4", hint: "/25 to /32" },
  { key: "hosts", label: "Hosts (octet 4)", hint: "block − 2 (0 below /30)" },
];

const clean = (text: string) => text.trim().replace(/^\//, "");

/** The one table worth memorising, then a mode that blanks it so the student rebuilds it. */
export function CheatSheetTool() {
  const [mode, setMode] = useState<"study" | "recall">("study");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [best, setBest] = useState<number | null>(null);
  // Exam-day practice: the clock starts at the first cell typed and stops at Check.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [took, setTook] = useState<number | null>(null);

  const total = ROWS.length * COLUMNS.length;
  const score = ROWS.reduce((sum, row) => sum + COLUMNS.filter((column) => clean(answers[`${row.bits}-${column.key}`] ?? "") === clean(row[column.key])).length, 0);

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
          ? "Every mask octet, block size and prefix in one table. Read it across: one row is one number of borrowed bits."
          : "Fill the table in from memory, the way you'd write it on the exam whiteboard. Prefixes can be typed with or without the /."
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
      <div className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <thead>
            <tr className="bg-foreground/[0.04] text-left">
              <th className="border-b border-border px-2.5 py-2 text-xs font-semibold">Bits on</th>
              {COLUMNS.map((column) => (
                <th key={column.key} className="border-b border-border px-2.5 py-2 text-xs font-semibold">
                  {column.label}
                  <span className="block text-[0.625rem] font-normal text-muted">{column.hint}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.bits} className="border-b border-border last:border-0">
                <td style={MONO} className="px-2.5 py-1.5 text-muted">
                  {row.bits}
                </td>
                {COLUMNS.map((column) => {
                  const key = `${row.bits}-${column.key}`;
                  const right = clean(answers[key] ?? "") === clean(row[column.key]);
                  return (
                    <td key={column.key} className="px-1.5 py-1">
                      {mode === "study" ? (
                        <span style={MONO} className={`px-1 ${column.key === "mask" || column.key === "block" ? "font-semibold" : ""}`}>
                          {row[column.key]}
                        </span>
                      ) : (
                        <div>
                          <input
                            aria-label={`${column.label}, ${row.bits} bits`}
                            value={answers[key] ?? ""}
                            onChange={(event) => {
                              setAnswers((previous) => ({ ...previous, [key]: event.target.value }));
                              setChecked(false);
                              if (startedAt === null) setStartedAt(Date.now());
                            }}
                            inputMode="numeric"
                            spellCheck={false}
                            autoComplete="off"
                            style={MONO}
                            className={`w-16 rounded-md border bg-background px-1.5 py-1 text-sm outline-none focus:border-violet-500 ${
                              !checked ? "border-border" : right ? "border-emerald-500 bg-emerald-500/10" : "border-red-400 bg-red-500/5"
                            }`}
                          />
                          {checked && !right && (
                            <span style={MONO} className="block px-1 text-[0.625rem] text-emerald-600 dark:text-emerald-400">
                              {row[column.key]}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mode === "recall" && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <SmallButton active onClick={check}>
            Check my table
          </SmallButton>
          {checked && (
            <span className={`text-sm font-semibold ${score === total ? "text-emerald-600 dark:text-emerald-400" : ""}`}>
              {score}/{total} cells right{score === total ? ": perfect, you can write it on the exam." : ""}
            </span>
          )}
          {checked && took !== null && (
            <span className={`text-sm ${took <= 60 ? "text-emerald-600 dark:text-emerald-400" : "text-muted"}`}>
              Time: {Math.floor(took / 60)}:{String(took % 60).padStart(2, "0")}
              {took <= 60 ? " (exam-day speed)" : " (aim for under a minute)"}
            </span>
          )}
          {!checked && startedAt !== null && <span className="text-xs text-muted">Timer running: press Check when you&apos;re done.</span>}
          {best !== null && <span className="text-xs text-muted">Best this session: {best}/{total}</span>}
        </div>
      )}
      <div className="mt-4">
        <Tip>
          You only need to remember one row: 128 64 32 16 8 4 2 1. Add them up as you go for the mask column (128, 192, 224 …). The block size column is the
          same row, and the prefix columns just count up by one.
        </Tip>
      </div>
    </ToolCard>
  );
}

"use client";

import { useState, type KeyboardEvent } from "react";
import { playSound } from "@/components/ui/sounds";
import { Feedback, MONO, SmallButton, Tip, ToolCard } from "./shell";

/**
 * "[interactive board-text]": type the exam-day board like a text file (Notepad style),
 * with the spacing checked so every column lines up.
 */

const GROUP = [128, 64, 32, 16, 8, 4, 2, 1];
const ROWS: { label: string; values: string[] }[] = [
  { label: "Group size", values: GROUP.map(String) },
  { label: "Subnet mask", values: GROUP.map((size) => String(256 - size)) },
  { label: "CIDR", values: GROUP.map((_, i) => `/${25 + i}`) },
  { label: "", values: GROUP.map((_, i) => `/${17 + i}`) },
  { label: "", values: GROUP.map((_, i) => `/${9 + i}`) },
  { label: "", values: GROUP.map((_, i) => `/${1 + i}`) },
];
const LABEL_WIDTH = 12;
const BOX = 5;
/** The board exactly as it should look: labels 12 wide, every box 5 wide, numbers on the right. */
const TEMPLATE = ROWS.map((row) => row.label.padEnd(LABEL_WIDTH) + row.values.map((value) => value.padStart(BOX)).join("")).join("\n");
const GOAL = 30;

type Token = { text: string; end: number };
type LineCheck = { ok: boolean; message: string };

/** The numbers on a line and where each one ends (labels like "Group size" are ignored). */
function tokens(line: string): Token[] {
  const out: Token[] = [];
  for (const match of line.matchAll(/\/?\d+/g)) out.push({ text: match[0], end: (match.index ?? 0) + match[0].length });
  return out;
}

function checkBoard(text: string) {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  const perLine: LineCheck[] = ROWS.map((row, r) => {
    const line = lines[r];
    if (line === undefined) return { ok: false, message: "not written yet" };
    const found = tokens(line).map((token) => token.text);
    const want = row.values;
    const plain = (value: string) => value.replace(/^\//, "");
    if (found.length < want.length) return { ok: false, message: `${found.length} of 8 numbers so far` };
    if (found.length > want.length) return { ok: false, message: "more than 8 numbers on this line" };
    const wrong = want.findIndex((value, i) => plain(value) !== plain(found[i]));
    if (wrong >= 0) return { ok: false, message: `box ${wrong + 1} should be ${want[wrong]}` };
    if (r >= 2 && found.some((value) => !value.startsWith("/"))) return { ok: false, message: "the CIDR rows need the / in a text file" };
    return { ok: true, message: "right" };
  });
  const tabs = text.includes("\t");
  // Alignment: every column's numbers should end at the same place (right-aligned boxes).
  const complete = perLine.every((line) => line.ok);
  const misaligned: number[] = [];
  if (complete) {
    const ends = lines.slice(0, ROWS.length).map((line) => tokens(line).map((token) => token.end));
    for (let col = 0; col < GROUP.length; col++) {
      const set = new Set(ends.map((row) => row[col]));
      if (set.size > 1) misaligned.push(col + 1);
    }
  }
  return { perLine, complete, tabs, misaligned, done: complete && !tabs && misaligned.length === 0 };
}

const dots = (text: string) => text.replace(/ /g, "·").replace(/\t/g, "→");

export function BoardTextTool() {
  const [text, setText] = useState("");
  const [showDots, setShowDots] = useState(false);
  const [showTemplate, setShowTemplate] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [took, setTook] = useState<number | null>(null);

  const result = checkBoard(text);

  function change(next: string) {
    setText(next);
    if (startedAt === null && next.trim()) setStartedAt(Date.now());
    if (took === null && startedAt !== null && checkBoard(next).done) {
      setTook(Math.round((Date.now() - startedAt) / 100) / 10);
      playSound("task");
    }
  }

  /** Notepad puts a tab in when you press Tab; we do the same, then warn about it. */
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Tab") return;
    event.preventDefault();
    const area = event.currentTarget;
    const { selectionStart, selectionEnd } = area;
    const next = text.slice(0, selectionStart) + "\t" + text.slice(selectionEnd);
    change(next);
    requestAnimationFrame(() => area.setSelectionRange(selectionStart + 1, selectionStart + 1));
  }

  return (
    <ToolCard
      label="Interactive"
      title="Type the board like a text file"
      intro="Type the whole board below the way you would in Notepad: spaces only, every box 5 characters wide, numbers pushed to the right of their box. It checks the numbers and whether every column lines up."
      actions={
        <>
          <SmallButton active={showTemplate} onClick={() => setShowTemplate(!showTemplate)}>
            {showTemplate ? "Hide the example" : "Show the example"}
          </SmallButton>
          <SmallButton active={showDots} onClick={() => setShowDots(!showDots)}>
            {showDots ? "Hide spaces" : "Show spaces as dots"}
          </SmallButton>
          <SmallButton
            onClick={() => {
              setText("");
              setStartedAt(null);
              setTook(null);
            }}
          >
            Start again
          </SmallButton>
        </>
      }
    >
      {showTemplate && (
        <pre style={MONO} className="mb-3 overflow-x-auto rounded-xl border border-border bg-[#0d1117] p-3 text-[0.85rem] leading-6 text-slate-200">
          {showDots ? dots(TEMPLATE) : TEMPLATE}
        </pre>
      )}

      <textarea
        aria-label="Type the subnetting board"
        value={text}
        onChange={(event) => change(event.target.value)}
        onKeyDown={onKey}
        rows={7}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        wrap="off"
        placeholder={"Group size    128   64   32 …"}
        style={{ ...MONO, tabSize: 8 }}
        className="w-full resize-y overflow-x-auto rounded-xl border-2 border-slate-400/60 bg-white p-3 text-[0.95rem] leading-7 outline-none focus:border-violet-500 dark:bg-slate-950"
      />

      {showDots && text && (
        <pre style={MONO} className="mt-2 overflow-x-auto rounded-xl border border-dashed border-border bg-background p-3 text-[0.85rem] leading-6 text-foreground/80">
          {dots(text)}
        </pre>
      )}

      <div className="mt-3 grid gap-1 sm:grid-cols-2">
        {ROWS.map((row, r) => (
          <p key={r} className="text-xs">
            <span className={`mr-1.5 inline-block w-4 text-center font-bold ${result.perLine[r].ok ? "text-emerald-600 dark:text-emerald-400" : "text-muted"}`}>
              {result.perLine[r].ok ? "✓" : "·"}
            </span>
            <span className="font-semibold">Line {r + 1}</span>
            <span className="text-muted"> ({row.label || ["CIDR octet 3", "CIDR octet 2", "CIDR octet 1"][r - 3]}): </span>
            <span className={result.perLine[r].ok ? "text-emerald-700 dark:text-emerald-300" : "text-foreground/80"}>{result.perLine[r].message}</span>
          </p>
        ))}
      </div>

      {result.tabs && (
        <div className="mt-3">
          <Feedback ok={false}>
            There&apos;s a Tab in there (it shows as → with the dots on). Tabs jump a different distance on different screens, so the columns drift. Use the space bar
            instead.
          </Feedback>
        </div>
      )}
      {result.complete && !result.tabs && result.misaligned.length > 0 && (
        <div className="mt-3">
          <Feedback ok={false}>
            All the numbers are right, but column{result.misaligned.length > 1 ? "s" : ""} {result.misaligned.join(", ")}{" "}
            {result.misaligned.length > 1 ? "don't" : "doesn't"} line up. Every box is 5 characters: spaces first, then the number. Turn on the dots to count them.
          </Feedback>
        </div>
      )}
      {result.done && (
        <div className="mt-3">
          <Feedback ok>
            <span className="font-semibold">Perfect board: right numbers, straight columns.</span>
            {took !== null && (
              <>
                {" "}
                Time: {took}s{took <= GOAL ? ", exam-day speed." : ". Aim for under 30 seconds."}
              </>
            )}
          </Feedback>
        </div>
      )}

      <div className="mt-4">
        <Tip>
          Spaces before each number: 3 characters (128, /25) get 2 spaces, 2 characters (64, /9) get 3 spaces, 1 character (8) gets 4 spaces. Every box
          ends up 5 wide, so the columns stay straight.
        </Tip>
      </div>
    </ToolCard>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { GOALS, goalParts, type GoalId } from "@/lib/goals";
import { playSound } from "@/components/ui/sounds";

/**
 * The student's own daily goal on the overview: what's left today, the last two weeks and a
 * streak. Nothing here is compared with anyone else. The daily review sends a
 * "passpath:progress" event when it's finished, so the card updates straight away.
 */

type Part = { needed: number | boolean; done: number | boolean };
type Data = {
  goal: GoalId | null;
  today: { review: { needed: boolean; done: boolean }; lessons: { needed: number; done: number }; labs: { needed: number; done: number } };
  met: boolean;
  streak: number;
  recent: { day: string; met: boolean }[];
  learnHref: string;
};

function localDay() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];

function Ring({ done, total, met }: { done: number; total: number; met: boolean }) {
  const r = 34;
  const length = 2 * Math.PI * r;
  const share = total ? Math.min(1, done / total) : 0;
  return (
    <div className={`relative size-24 shrink-0 ${met ? "goal-met" : ""}`}>
      <svg viewBox="0 0 84 84" className="size-full -rotate-90">
        <circle cx="42" cy="42" r={r} fill="none" strokeWidth="8" className="stroke-foreground/10" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          stroke={met ? "#10b981" : "#f59e0b"}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - share)}
          style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.2, 0.75, 0.25, 1), stroke 0.4s" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        {met ? (
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="goal-tick" aria-hidden>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : (
          <span className="font-mono text-lg font-semibold">
            {done}/{total}
          </span>
        )}
      </div>
    </div>
  );
}

function Check({ on }: { on: boolean }) {
  return (
    <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition ${on ? "border-emerald-500 bg-emerald-500 text-white" : "border-foreground/20"}`}>
      {on && (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )}
    </span>
  );
}

function Chooser({ current, onPick, busy }: { current: GoalId | null; onPick: (id: GoalId) => void; busy: boolean }) {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      {GOALS.map((goal) => (
        <button
          key={goal.id}
          type="button"
          disabled={busy}
          onClick={() => onPick(goal.id)}
          className={`rounded-xl border p-4 text-left transition hover:-translate-y-0.5 hover:border-emerald-500/60 disabled:opacity-50 ${current === goal.id ? "border-emerald-500 bg-emerald-500/5" : "border-border bg-surface"}`}
        >
          <span className="block font-semibold">{goal.name}</span>
          <span className="mt-0.5 block text-xs text-muted">{goal.minutes} a day</span>
          <span className="mt-3 block text-sm leading-5 text-foreground/80">
            {goalParts(goal).join(" + ").replace(/^./, (letter) => letter.toUpperCase())}
          </span>
        </button>
      ))}
    </div>
  );
}

export function DailyGoal() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const wasMet = useRef<boolean | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/student/goal?day=${localDay()}&tz=${-new Date().getTimezoneOffset()}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const next = (await response.json()) as Data;
      // Celebrate when the goal is reached while the page is open, not on every visit.
      if (wasMet.current === false && next.met) playSound("task");
      wasMet.current = next.met;
      setData(next);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // Fetching on mount; the state updates happen after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const refresh = () => void load();
    window.addEventListener("passpath:progress", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("passpath:progress", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  async function pick(id: GoalId) {
    setBusy(true);
    try {
      await fetch("/api/student/goal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal: id }) });
      wasMet.current = null;
      setChoosing(false);
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (failed) return null;
  const shell = (children: React.ReactNode) => (
    <section id="daily-goal" className="rise rise-3 spot p-5 sm:p-6">
      {children}
    </section>
  );
  if (!data) return shell(<div className="h-24 animate-pulse rounded-lg bg-foreground/5" />);

  if (!data.goal || choosing) {
    return shell(
      <>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl">{data.goal ? "Change your daily goal" : "Set yourself a daily goal"}</h2>
          {data.goal && (
            <button type="button" onClick={() => setChoosing(false)} className="text-link text-sm">
              Keep my goal
            </button>
          )}
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">A little every day sticks better than a lot once a week. Pick what fits your life; you can change it any time.</p>
        <Chooser current={data.goal} onPick={pick} busy={busy} />
      </>
    );
  }

  const goal = GOALS.find((item) => item.id === data.goal)!;
  const parts: { label: string; part: Part; href: string; detail?: string }[] = [];
  if (data.today.review.needed) parts.push({ label: "Daily review", part: data.today.review, href: "#daily-review" });
  if (data.today.lessons.needed) parts.push({ label: data.today.lessons.needed === 1 ? "Finish a lesson" : `Finish ${data.today.lessons.needed} lessons`, part: data.today.lessons, href: data.learnHref });
  if (data.today.labs.needed) parts.push({ label: data.today.labs.needed === 1 ? "Complete a lab" : `Complete ${data.today.labs.needed} labs`, part: data.today.labs, href: "/dashboard/labs" });
  if (!parts.length) parts.push({ label: "Finish a lesson", part: { needed: 1, done: data.today.lessons.done }, href: data.learnHref });
  const isDone = (part: Part) => (typeof part.needed === "boolean" ? !!part.done : Number(part.done) >= Number(part.needed));
  const doneCount = parts.filter((item) => isDone(item.part)).length;

  return shell(
    <div className="grid gap-6 lg:grid-cols-[auto_1fr_auto] lg:items-center">
      <div className="flex items-center gap-5">
        <Ring done={doneCount} total={parts.length} met={data.met} />
        <div className="min-w-0 lg:hidden">
          <p className="text-xs text-muted">Today&apos;s goal</p>
          <h2 className="text-xl">{data.met ? "Done for today" : goal.name}</h2>
        </div>
      </div>

      <div className="min-w-0">
        <div className="hidden items-baseline gap-3 lg:flex">
          <h2 className="text-xl">{data.met ? "Goal reached. Nice work." : "Today's goal"}</h2>
          <span className="text-xs text-muted">
            {goal.name} · {goal.minutes}
          </span>
        </div>
        <ul className="mt-1 space-y-1.5 lg:mt-3">
          {parts.map(({ label, part, href }) => {
            const done = isDone(part);
            return (
              <li key={label}>
                <Link href={href} className={`group flex items-center gap-3 rounded-lg px-2 py-1.5 transition hover:bg-foreground/5 ${done ? "text-muted" : ""}`}>
                  <Check on={done} />
                  <span className={`text-sm ${done ? "line-through decoration-foreground/30" : "font-medium"}`}>{label}</span>
                  {!done && <span className="ml-auto text-xs text-emerald-600 opacity-0 transition group-hover:opacity-100 dark:text-emerald-400">Go →</span>}
                </Link>
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={() => setChoosing(true)} className="text-link mt-2 px-2 text-xs">
          Change goal
        </button>
      </div>

      <div className="min-w-0 lg:w-64">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted">Last two weeks</span>
          {data.streak > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 font-mono text-[0.6875rem] font-semibold text-amber-700 dark:text-amber-400">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5.5C9.7 10 11 11 12 11c-1.5-3 0-6 0-9z" />
              </svg>
              {data.streak} {data.streak === 1 ? "day" : "days"} in a row
            </span>
          )}
        </div>
        <ol className="mt-3 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
          {data.recent.map(({ day, met }, index) => {
            const today = index === data.recent.length - 1;
            return (
              <li key={day} className="flex flex-col items-center gap-1" title={`${day}${met ? ": goal reached" : ""}`}>
                <span className={`aspect-square w-full max-w-4 rounded-[0.3rem] ${met ? "bg-emerald-500" : "bg-foreground/10"} ${today ? "ring-2 ring-inset ring-amber-500" : ""}`} />
                <span className="text-[0.5625rem] text-muted">{WEEKDAY[new Date(`${day}T12:00:00`).getDay()]}</span>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-xs leading-5 text-muted">{data.streak ? "Missed a day? The streak restarts; everything you learned stays." : "Reach your goal today to start a streak."}</p>
      </div>
    </div>
  );
}

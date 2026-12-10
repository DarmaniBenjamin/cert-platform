"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { LABS } from "@/lib/netsim/labs";

const KEY = "certpath-completed-labs";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function readCompleted() {
  try {
    return window.localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

const LEVELS = ["All", "Starter", "CCNA", "CCNP"] as const;
const TS = "Troubleshooting";
const MASTER = "Master";
/** Topics with their own section at the bottom, in this order. */
const SECTIONED = [MASTER, TS];

type CatalogProps = {
  completedIds?: string[];
  /** Labs this student can open; leave out when every lab is open. */
  openIds?: string[] | null;
  /** Labs included in the free trial (badge). */
  freeIds?: string[];
  /** Only show these labs (the student's course); leave out to show every lab. */
  labIds?: string[];
};

export function LabCatalog({ completedIds, openIds = null, freeIds = [], labIds }: CatalogProps) {
  const scope = labIds ? LABS.filter((lab) => labIds.includes(lab.id)) : LABS;
  const levels = LEVELS.filter((item) => item === "All" || scope.some((lab) => lab.level === item));
  // Master and Troubleshooting come last: they have their own sections below the other labs.
  const topics = ["All topics", ...Array.from(new Set(scope.map((lab) => lab.topic))).sort((a, b) => SECTIONED.indexOf(a) - SECTIONED.indexOf(b))];
  const raw = useSyncExternalStore(subscribe, readCompleted, () => "[]");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("All");
  const [topic, setTopic] = useState("All topics");

  let storedCompleted: string[] = [];
  try {
    storedCompleted = JSON.parse(raw);
  } catch {
    storedCompleted = [];
  }

  const completed = completedIds ?? storedCompleted;

  const labs = scope.filter((lab) => (level === "All" || lab.level === level) && (topic === "All topics" || lab.topic === topic));
  const buildLabs = labs.filter((lab) => !SECTIONED.includes(lab.topic));
  const masterLabs = labs.filter((lab) => lab.topic === MASTER);
  const fixLabs = labs.filter((lab) => lab.topic === TS);

  const grid = (items: typeof labs) => (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((lab) => {
        const done = completed.includes(lab.id);
        const locked = openIds !== null && !openIds.includes(lab.id);
        return (
          <Link
            key={lab.id}
            href={`/labs/${lab.id}`}
            className="group flex flex-col rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-0.5 hover:border-emerald-500/60 hover:shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[0.625rem] font-semibold tracking-widest ${
                  lab.topic === TS ? "text-amber-600 dark:text-amber-400" : lab.topic === MASTER ? "text-violet-600 dark:text-violet-400" : "text-emerald-500"
                }`}
              >
                {lab.level} · {lab.topic.toUpperCase()}
              </span>
              {done ? (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[0.625rem] font-semibold text-emerald-600 dark:text-emerald-300">
                  ✓ COMPLETED
                </span>
              ) : locked ? (
                <span className="text-[0.6875rem] text-muted" aria-label="Locked">🔒</span>
              ) : freeIds.includes(lab.id) ? (
                <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[0.625rem] font-semibold text-emerald-600 dark:text-emerald-300">
                  FREE TRIAL
                </span>
              ) : null}
            </div>
            <h2 className="mt-3 text-base font-semibold">{lab.title}</h2>
            <p className="mt-2 flex-1 text-sm leading-6 text-muted">{lab.summary}</p>
            <div className="mt-5 flex items-center justify-between text-xs text-muted">
              <span>
                {lab.difficulty} · ~{lab.minutes} min · {lab.tasks.length} tasks
              </span>
              <span className={`font-semibold transition group-hover:translate-x-0.5 ${locked ? "text-muted" : "text-emerald-600 dark:text-emerald-300"}`}>
                {locked ? "Full plan" : "Open lab →"}
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {levels.length > 2 && levels.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setLevel(item)}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition ${
              level === item ? "bg-emerald-500 text-black" : "border border-border text-muted hover:border-emerald-500/50"
            }`}
          >
            {item}
          </button>
        ))}
        <span className="mx-2 h-5 w-px bg-border" />
        {topics.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTopic(item)}
            className={`rounded-md px-4 py-1.5 text-xs transition ${
              topic === item ? "bg-foreground text-background" : "border border-border text-muted hover:border-emerald-500/50"
            }`}
          >
            {item}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted">
          {completed.filter((id) => scope.some((lab) => lab.id === id)).length}/{scope.length} labs completed
        </span>
      </div>

      {buildLabs.length > 0 && grid(buildLabs)}

      {masterLabs.length > 0 && (
        <section className={buildLabs.length ? "mt-14 border-t border-border pt-10" : ""}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[0.625rem] font-semibold tracking-widest text-violet-600 dark:text-violet-400">MASTER LABS</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">Put it all together</h2>
            </div>
            <span className="text-xs text-muted">
              {masterLabs.filter((lab) => completed.includes(lab.id)).length}/{masterLabs.length} completed
            </span>
          </div>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            One network that uses every CCNA skill. Build it from blank devices, then fix the same network after a bad week of changes. Do these
            last: they assume you&apos;ve done the labs above.
          </p>
          {grid(masterLabs)}
        </section>
      )}

      {fixLabs.length > 0 && (
        <section className={buildLabs.length || masterLabs.length ? "mt-14 border-t border-border pt-10" : ""}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[0.625rem] font-semibold tracking-widest text-amber-600 dark:text-amber-400">TROUBLESHOOTING</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">Find it and fix it</h2>
            </div>
            <span className="text-xs text-muted">
              {fixLabs.filter((lab) => completed.includes(lab.id)).length}/{fixLabs.length} completed
            </span>
          </div>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Each network starts broken. Use show commands to find every fault, then fix it. Start with the single-topic labs, then try the
            multi-fault ones, where problems in different technologies hide behind each other.
          </p>
          {grid(fixLabs)}
        </section>
      )}
      {!labs.length && <p className="mt-10 text-center text-sm text-muted">No labs match these filters yet.</p>}
    </div>
  );
}

"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import type { LabCard, LabKind } from "@/lib/netsim/lab-tags";

const KEY = "certpath-completed-labs";
/** The student's filter choices, kept between visits. */
const FILTER_KEY = "passpath-lab-filters";
const FILTER_EVENT = "passpath-lab-filters";
const PAGE_SIZE = 12;

const LEVELS = ["All", "Starter", "CCNA", "CCNP"] as const;
const KINDS: ("All" | LabKind)[] = ["All", "Build", "Troubleshoot", "Mega"];
const DIFFICULTIES = ["Any", "Easy", "Medium", "Hard"] as const;
const KIND_ORDER: LabKind[] = ["Build", "Troubleshoot", "Mega"];

type Filters = {
  level: (typeof LEVELS)[number];
  kind: (typeof KINDS)[number];
  difficulty: (typeof DIFFICULTIES)[number];
  tags: string[];
  hideDone: boolean;
  search: string;
  page: number;
};

const DEFAULTS: Filters = { level: "All", kind: "All", difficulty: "Any", tags: [], hideDone: false, search: "", page: 1 };

function subscribeCompleted(callback: () => void) {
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

function subscribeFilters(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(FILTER_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(FILTER_EVENT, callback);
  };
}

function readFilters() {
  try {
    return window.localStorage.getItem(FILTER_KEY) ?? "";
  } catch {
    return "";
  }
}

function parseFilters(raw: string): Filters {
  if (!raw) return DEFAULTS;
  try {
    const value = JSON.parse(raw) as Partial<Filters>;
    return {
      level: LEVELS.includes(value.level as Filters["level"]) ? (value.level as Filters["level"]) : "All",
      kind: KINDS.includes(value.kind as Filters["kind"]) ? (value.kind as Filters["kind"]) : "All",
      difficulty: DIFFICULTIES.includes(value.difficulty as Filters["difficulty"]) ? (value.difficulty as Filters["difficulty"]) : "Any",
      tags: Array.isArray(value.tags) ? value.tags.filter((tag): tag is string => typeof tag === "string") : [],
      hideDone: value.hideDone === true,
      search: typeof value.search === "string" ? value.search : "",
      page: typeof value.page === "number" && value.page >= 1 ? Math.floor(value.page) : 1,
    };
  } catch {
    return DEFAULTS;
  }
}

function saveFilters(next: Filters) {
  try {
    window.localStorage.setItem(FILTER_KEY, JSON.stringify(next));
  } catch {
    // Private browsing: the filters still work, they just aren't remembered.
  }
  window.dispatchEvent(new Event(FILTER_EVENT));
}

type CatalogProps = {
  /** The labs to show (the student's course), as cards. */
  labs: LabCard[];
  completedIds?: string[];
  /** Labs this student can open; leave out when every lab is open. */
  openIds?: string[] | null;
  /** Labs included in the free trial (badge). */
  freeIds?: string[];
};

const KIND_STYLE: Record<LabKind, string> = {
  Build: "text-emerald-600 dark:text-emerald-400",
  Troubleshoot: "text-amber-600 dark:text-amber-400",
  Mega: "text-violet-600 dark:text-violet-400",
};

const chip = (active: boolean, strong = false) =>
  `rounded-md px-3 py-1.5 text-xs transition ${
    active ? (strong ? "bg-emerald-500 font-semibold text-black" : "bg-foreground text-background") : "border border-border text-muted hover:border-emerald-500/50"
  }`;

export function LabCatalog({ labs: scope, completedIds, openIds = null, freeIds = [] }: CatalogProps) {
  const rawCompleted = useSyncExternalStore(subscribeCompleted, readCompleted, () => "[]");
  const rawFilters = useSyncExternalStore(subscribeFilters, readFilters, () => "");
  const filters = parseFilters(rawFilters);
  // Any change other than turning the page starts again at page 1.
  const update = (change: Partial<Filters>) => saveFilters({ ...filters, page: 1, ...change });

  let storedCompleted: string[] = [];
  try {
    storedCompleted = JSON.parse(rawCompleted);
  } catch {
    storedCompleted = [];
  }
  const completed = completedIds ?? storedCompleted;

  const levels = LEVELS.filter((item) => item === "All" || scope.some((lab) => lab.level === item));
  const tagCount = (tag: string) => scope.filter((lab) => lab.tags.includes(tag)).length;
  const allTags = Array.from(new Set(scope.flatMap((lab) => lab.tags))).sort((a, b) => tagCount(b) - tagCount(a));
  // Tags saved from another course that don't exist here are ignored.
  const selected = filters.tags.filter((tag) => allTags.includes(tag));
  const words = filters.search.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const labs = scope
    .filter(
      (lab) =>
        (filters.level === "All" || lab.level === filters.level) &&
        (filters.kind === "All" || lab.kind === filters.kind) &&
        (filters.difficulty === "Any" || lab.difficulty === filters.difficulty) &&
        (!selected.length || selected.some((tag) => lab.tags.includes(tag))) &&
        (!filters.hideDone || !completed.includes(lab.id)) &&
        words.every((word) => `${lab.title} ${lab.summary} ${lab.tags.join(" ")}`.toLowerCase().includes(word))
    )
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));

  const pages = Math.max(1, Math.ceil(labs.length / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const shown = labs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtered = filters.level !== "All" || filters.kind !== "All" || filters.difficulty !== "Any" || selected.length > 0 || filters.hideDone || words.length > 0;

  const goTo = (target: number) => {
    saveFilters({ ...filters, page: target });
    document.getElementById("lab-catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  // Page buttons: first, last and two either side of the current page.
  const pageList = Array.from({ length: pages }, (_, index) => index + 1).filter((item) => item === 1 || item === pages || Math.abs(item - page) <= 2);

  return (
    <div id="lab-catalog" className="scroll-mt-24">
      <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={filters.search}
            onChange={(event) => update({ search: event.target.value })}
            placeholder="Search labs…"
            aria-label="Search labs"
            className="h-8 w-full rounded-md border border-border bg-background px-3 text-xs outline-none focus:border-emerald-500 sm:w-56"
          />
          {levels.length > 2 && (
            <>
              <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
              {levels.map((item) => (
                <button key={item} type="button" onClick={() => update({ level: item })} className={chip(filters.level === item, true)}>
                  {item}
                </button>
              ))}
            </>
          )}
          <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
          {KINDS.map((item) => (
            <button key={item} type="button" onClick={() => update({ kind: item })} className={chip(filters.kind === item, true)}>
              {item === "All" ? "All types" : item}
            </button>
          ))}
          <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
          {DIFFICULTIES.map((item) => (
            <button key={item} type="button" onClick={() => update({ difficulty: item })} className={chip(filters.difficulty === item)}>
              {item === "Any" ? "Any difficulty" : item}
            </button>
          ))}
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={filters.hideDone} onChange={(event) => update({ hideDone: event.target.checked })} className="accent-emerald-500" />
            Hide completed
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[0.625rem] font-semibold tracking-widest text-muted">TECHNOLOGY</span>
          {allTags.map((tag) => {
            const on = selected.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() => update({ tags: on ? selected.filter((item) => item !== tag) : [...selected, tag] })}
                className={`rounded-full px-3 py-1 text-xs transition ${
                  on ? "bg-emerald-500/15 font-semibold text-emerald-700 ring-1 ring-emerald-500 dark:text-emerald-300" : "border border-border text-muted hover:border-emerald-500/50"
                }`}
              >
                {tag} <span className="opacity-60">{tagCount(tag)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {labs.length ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, labs.length)} of ${labs.length} labs` : "No labs"}
          {" · "}
          {completed.filter((id) => scope.some((lab) => lab.id === id)).length}/{scope.length} completed
        </span>
        {filtered && (
          <button type="button" onClick={() => saveFilters(DEFAULTS)} className="font-semibold text-emerald-600 hover:underline dark:text-emerald-300">
            Clear filters
          </button>
        )}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((lab) => {
          const done = completed.includes(lab.id);
          const locked = openIds !== null && !openIds.includes(lab.id);
          return (
            <Link
              key={lab.id}
              href={`/labs/${lab.id}`}
              className="group flex flex-col rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-0.5 hover:border-emerald-500/60 hover:shadow-lg"
            >
              <div className="flex items-center justify-between">
                <span className={`text-[0.625rem] font-semibold tracking-widest ${KIND_STYLE[lab.kind]}`}>
                  {lab.level} · {lab.kind.toUpperCase()}
                </span>
                {done ? (
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[0.625rem] font-semibold text-emerald-600 dark:text-emerald-300">✓ COMPLETED</span>
                ) : locked ? (
                  <span className="text-[0.6875rem] text-muted" aria-label="Locked">
                    🔒
                  </span>
                ) : freeIds.includes(lab.id) ? (
                  <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[0.625rem] font-semibold text-emerald-600 dark:text-emerald-300">FREE TRIAL</span>
                ) : null}
              </div>
              <h2 className="mt-3 text-base font-semibold">{lab.title}</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted">{lab.summary}</p>
              {lab.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {lab.tags.slice(0, 4).map((tag) => (
                    <span
                      key={tag}
                      className={`rounded px-1.5 py-0.5 text-[0.625rem] ${selected.includes(tag) ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-foreground/5 text-muted"}`}
                    >
                      {tag}
                    </span>
                  ))}
                  {lab.tags.length > 4 && <span className="px-1 text-[0.625rem] text-muted">+{lab.tags.length - 4}</span>}
                </div>
              )}
              <div className="mt-4 flex items-center justify-between text-xs text-muted">
                <span>
                  {lab.difficulty} · ~{lab.minutes} min · {lab.taskCount} tasks
                </span>
                <span className={`font-semibold transition group-hover:translate-x-0.5 ${locked ? "text-muted" : "text-emerald-600 dark:text-emerald-300"}`}>
                  {locked ? "Full plan" : "Open lab →"}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {!labs.length && <p className="mt-10 text-center text-sm text-muted">No labs match these filters.</p>}

      {pages > 1 && (
        <nav className="mt-8 flex flex-wrap items-center justify-center gap-1.5" aria-label="Lab pages">
          <button type="button" disabled={page === 1} onClick={() => goTo(page - 1)} className={`${chip(false)} disabled:opacity-40`}>
            ← Previous
          </button>
          {pageList.map((item, index) => (
            <span key={item} className="flex items-center gap-1.5">
              {index > 0 && item - pageList[index - 1] > 1 && <span className="px-1 text-xs text-muted">…</span>}
              <button type="button" aria-current={item === page ? "page" : undefined} onClick={() => goTo(item)} className={`min-w-8 ${chip(item === page, true)}`}>
                {item}
              </button>
            </span>
          ))}
          <button type="button" disabled={page === pages} onClick={() => goTo(page + 1)} className={`${chip(false)} disabled:opacity-40`}>
            Next →
          </button>
        </nav>
      )}
    </div>
  );
}

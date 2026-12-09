"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type Objective = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  position: number;
  /** Lessons and questions linked to this objective. */
  _count?: { lessons: number; questions: number };
};

const isDomain = (code: string) => /^\d+\.0$/.test(code);
const depth = (code: string) => Math.max(0, code.split(".").length - (isDomain(code) ? 2 : 1));

export function ObjectiveManager({
  courseId,
  initialObjectives,
}: {
  courseId: string;
  initialObjectives: Objective[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialObjectives);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const endpoint = `/api/admin/courses/${courseId}/objectives`;

  function reset() {
    setCode("");
    setTitle("");
    setDescription("");
    setEditing(null);
    setShowForm(false);
  }

  /** Objectives grouped under their exam domain (1.0, 2.0 …), keeping each item's index in the full list. */
  const groups = useMemo(() => {
    const result: { key: string; domain: Objective | null; children: { item: Objective; index: number }[] }[] = [];
    items.forEach((item, index) => {
      if (isDomain(item.code) || !result.length) result.push({ key: item.id, domain: isDomain(item.code) ? item : null, children: [] });
      if (!isDomain(item.code)) result[result.length - 1].children.push({ item, index });
    });
    return result;
  }, [items]);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (item: Objective) => words.every((word) => `${item.code} ${item.title} ${item.description ?? ""}`.toLowerCase().includes(word));

  function startEdit(item: Objective) {
    setEditing(item.id);
    setCode(item.code);
    setTitle(item.title);
    setDescription(item.description ?? "");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch(endpoint, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { objectiveId: editing } : {}),
          code, title, description,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save objective.");

      if (editing) {
        setItems((old) => old.map((item) => item.id === editing ? data.objective : item));
      } else {
        setItems((old) => [...old, data.objective]);
      }
      reset();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save objective.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this objective?")) return;
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`${endpoint}?objectiveId=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete objective.");
      setItems((old) => old.filter((item) => item.id !== id));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete objective.");
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const next = [...items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
    setBusy(true);
    setError("");

    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: next.map((item) => item.id) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not reorder objectives.");
      router.refresh();
    } catch (e) {
      setItems(items);
      setError(e instanceof Error ? e.message : "Could not reorder objectives.");
    } finally {
      setBusy(false);
    }
  }

  const actions = (item: Objective, index: number) => (
    <span className="flex shrink-0 items-center gap-1 opacity-60 transition group-hover:opacity-100 focus-within:opacity-100">
      <button disabled={busy || index === 0} onClick={() => move(index, -1)} className="rounded px-2 py-1 text-xs hover:bg-surface-secondary disabled:opacity-30" aria-label={`Move ${item.code} up`}>↑</button>
      <button disabled={busy || index === items.length - 1} onClick={() => move(index, 1)} className="rounded px-2 py-1 text-xs hover:bg-surface-secondary disabled:opacity-30" aria-label={`Move ${item.code} down`}>↓</button>
      <button onClick={() => startEdit(item)} className="rounded px-2 py-1 text-xs hover:bg-surface-secondary">Edit</button>
      <button disabled={busy} onClick={() => remove(item.id)} className="rounded px-2 py-1 text-xs text-red-500 hover:bg-red-500/10 disabled:opacity-50">Delete</button>
    </span>
  );
  const coverage = (item: Objective) =>
    item._count ? (
      <span className={`shrink-0 font-mono text-[0.6875rem] ${item._count.lessons ? "text-muted" : "text-amber-600 dark:text-amber-400"}`} title="Lessons · questions linked to this objective">
        {item._count.lessons}L · {item._count.questions}Q
      </span>
    ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search objectives…"
          aria-label="Search objectives"
          className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-emerald-500"
        />
        <button type="button" onClick={() => (showForm ? reset() : setShowForm(true))} className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90">
          {showForm ? "Close" : "+ Add objective"}
        </button>
      </div>

      {showForm && (
        <section className="rounded-md border border-border bg-surface p-6">
          <h2 className="text-lg font-semibold">{editing ? "Edit objective" : "Add an official objective"}</h2>
          <p className="mt-1 text-sm text-muted">Enter the objective code and wording from the certification provider.</p>
          <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-[10rem_1fr]">
            <div>
              <label htmlFor="objective-code" className="mb-2 block text-sm font-medium">Code *</label>
              <input id="objective-code" value={code} onChange={(e) => setCode(e.target.value)} required placeholder="e.g. 1.0" className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label htmlFor="objective-title" className="mb-2 block text-sm font-medium">Title *</label>
              <input id="objective-title" value={title} onChange={(e) => setTitle(e.target.value)} required className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="objective-description" className="mb-2 block text-sm font-medium">Description or subtopics (optional)</label>
              <textarea id="objective-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm" />
            </div>
            {error && <p role="alert" className="text-sm text-red-500 sm:col-span-2">{error}</p>}
            <div className="flex gap-3 sm:col-span-2">
              <button disabled={busy} className="rounded-md bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {busy ? "Saving..." : editing ? "Save changes" : "Add objective"}
              </button>
              <button type="button" onClick={reset} className="rounded-md border border-border px-6 py-2.5 text-sm">Cancel</button>
            </div>
          </form>
        </section>
      )}
      {!showForm && error && <p role="alert" className="text-sm text-red-500">{error}</p>}

      <div className="flex items-end justify-between gap-4">
        <p className="text-sm text-muted">
          {items.length} objectives in {groups.filter((g) => g.domain).length} exam domains · <span className="font-mono text-xs">L</span> = lessons, <span className="font-mono text-xs">Q</span> = questions linked
        </p>
        <button
          type="button"
          onClick={() => setExpanded(expanded.size ? new Set() : new Set(groups.map((g) => g.key)))}
          className="shrink-0 text-xs font-medium text-muted hover:text-foreground"
        >
          {expanded.size ? "Collapse all" : "Expand all"}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-10 text-center text-sm text-muted">No objectives have been added to this course yet.</div>
      ) : (
        <div className="divide-y divide-border rounded-md border border-border bg-surface">
          {groups.map((group) => {
            const visible = group.children.filter(({ item }) => matches(item));
            const domainMatches = group.domain ? matches(group.domain) : false;
            if (words.length && !visible.length && !domainMatches) return null;
            const isOpen = words.length > 0 || expanded.has(group.key);
            const toggle = () =>
              setExpanded((old) => {
                const next = new Set(old);
                if (next.has(group.key)) next.delete(group.key);
                else next.add(group.key);
                return next;
              });
            const domainIndex = group.domain ? items.indexOf(group.domain) : -1;
            return (
              <section key={group.key}>
                <div className="group flex items-center gap-3 px-4 py-3">
                  <button type="button" onClick={toggle} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className={`text-[0.625rem] text-muted transition ${isOpen ? "rotate-90" : ""}`} aria-hidden>▶</span>
                    {group.domain ? (
                      <>
                        <span className="w-10 shrink-0 font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">{group.domain.code}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{group.domain.title}</span>
                          {group.domain.description && <span className="block truncate text-xs text-muted">{group.domain.description}</span>}
                        </span>
                      </>
                    ) : (
                      <span className="font-semibold">Other objectives</span>
                    )}
                    <span className="shrink-0 font-mono text-[0.6875rem] text-muted">{group.children.length}</span>
                  </button>
                  {group.domain && actions(group.domain, domainIndex)}
                </div>
                {isOpen && (
                  <ol className="border-t border-border bg-background/40 py-1">
                    {(words.length ? visible : group.children).map(({ item, index }) => (
                      <li key={item.id} className="group flex items-center gap-3 py-1.5 pr-4" style={{ paddingLeft: `${1.25 + depth(item.code) * 1.25}rem` }}>
                        <span className="w-12 shrink-0 font-mono text-xs text-emerald-700 dark:text-emerald-400">{item.code}</span>
                        <span className="min-w-0 flex-1 text-sm" title={item.description ?? undefined}>
                          {item.title}
                          {item.description && <span className="ml-2 text-xs text-muted">· {item.description}</span>}
                        </span>
                        {coverage(item)}
                        {actions(item, index)}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

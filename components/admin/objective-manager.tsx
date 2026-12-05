"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Objective = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  position: number;
};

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

  const endpoint = `/api/admin/courses/${courseId}/objectives`;

  function reset() {
    setCode("");
    setTitle("");
    setDescription("");
    setEditing(null);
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

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">
          {editing ? "Edit objective" : "Add an official objective"}
        </h2>
        <p className="mt-2 text-sm text-muted">
          Enter the objective code and wording from the certification provider.
        </p>

        <form onSubmit={save} className="mt-6 space-y-4">
          <div>
            <label htmlFor="objective-code" className="mb-2 block text-sm font-medium">Objective code *</label>
            <input id="objective-code" value={code} onChange={(e) => setCode(e.target.value)}
              required placeholder="e.g. 1.0" className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm" />
          </div>
          <div>
            <label htmlFor="objective-title" className="mb-2 block text-sm font-medium">Objective title *</label>
            <input id="objective-title" value={title} onChange={(e) => setTitle(e.target.value)}
              required className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm" />
          </div>
          <div>
            <label htmlFor="objective-description" className="mb-2 block text-sm font-medium">Description or subtopics (optional)</label>
            <textarea id="objective-description" value={description} onChange={(e) => setDescription(e.target.value)}
              rows={3} className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm" />
          </div>

          {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

          <div className="flex gap-3">
            <button disabled={busy} className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {busy ? "Saving..." : editing ? "Save changes" : "Add objective"}
            </button>
            {editing && <button type="button" onClick={reset} className="rounded-full border border-border px-6 py-3 text-sm">Cancel</button>}
          </div>
        </form>
      </section>

      <section>
        <div className="mb-5">
          <h2 className="text-xl font-semibold">Official objectives</h2>
          <p className="mt-1 text-sm text-muted">{items.length} objectives · arranged in certification exam order.</p>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted">
            No objectives have been added to this course yet.
          </div>
        ) : (
          <ol className="space-y-3">
            {items.map((item, index) => (
              <li key={item.id} className="rounded-2xl border border-border bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">{item.code}</p>
                    <h3 className="mt-2 font-semibold">{item.title}</h3>
                    {item.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted">{item.description}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button disabled={busy || index === 0} onClick={() => move(index, -1)} className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-30" aria-label="Move up">↑</button>
                    <button disabled={busy || index === items.length - 1} onClick={() => move(index, 1)} className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-30" aria-label="Move down">↓</button>
                    <button onClick={() => { setEditing(item.id); setCode(item.code); setTitle(item.title); setDescription(item.description ?? ""); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-lg border border-border px-3 py-2 text-sm">Edit</button>
                    <button disabled={busy} onClick={() => remove(item.id)} className="rounded-lg border border-red-500/30 px-3 py-2 text-sm text-red-500 disabled:opacity-50">Delete</button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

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

type Props = {
  courseId: string;
  initialObjectives: Objective[];
};

export function ObjectiveManager({ courseId, initialObjectives }: Props) {
  const router = useRouter();
  const [objectives, setObjectives] = useState(initialObjectives);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const endpoint = `/api/admin/courses/${courseId}/objectives`;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch(endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { objectiveId: editingId } : {}),
          code,
          title,
          description,
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save objective.");

      if (editingId) {
        setObjectives((items) =>
          items.map((item) => item.id === editingId ? result.objective : item)
        );
      } else {
        setObjectives((items) => [...items, result.objective]);
      }

      resetForm();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save objective.");
    } finally {
      setBusy(false);
    }
  }

  function resetForm() {
    setEditingId(null);
    setCode("");
    setTitle("");
    setDescription("");
  }

  function edit(item: Objective) {
    setEditingId(item.id);
    setCode(item.code);
    setTitle(item.title);
    setDescription(item.description ?? "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this certification objective?")) return;

    setBusy(true);
    setError("");

    try {
      const response = await fetch(`${endpoint}?objectiveId=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to delete objective.");

      setObjectives((items) => items.filter((item) => item.id !== id));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete objective.");
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const next = [...objectives];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;

    [next[index], next[target]] = [next[target], next[index]];
    setObjectives(next);
    setBusy(true);
    setError("");

    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: next.map((item) => item.id) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to reorder objectives.");

      router.refresh();
    } catch (err) {
      setObjectives(objectives);
      setError(err instanceof Error ? err.message : "Unable to reorder objectives.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold">
          {editingId ? "Edit objective" : "Add an official objective"}
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Enter the objective code and wording from the certification provider.
          Keep objectives in the official exam order.
        </p>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="objective-code" className="mb-1 block text-sm font-medium">
              Objective code *
            </label>
            <input
              id="objective-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
              placeholder="e.g. 1.0"
            />
          </div>

          <div>
            <label htmlFor="objective-title" className="mb-1 block text-sm font-medium">
              Objective title *
            </label>
            <input
              id="objective-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
              placeholder="Official objective wording"
            />
          </div>

          <div>
            <label htmlFor="objective-description" className="mb-1 block text-sm font-medium">
              Description or subtopics (optional)
            </label>
            <textarea
              id="objective-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
            />
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy ? "Saving..." : editingId ? "Save changes" : "Add objective"}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className="rounded-lg border px-4 py-2 text-sm">
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Official objectives</h2>
          <p className="text-sm text-gray-600">
            {objectives.length} objectives · arranged in certification exam order.
          </p>
        </div>

        {objectives.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
            No objectives have been added to this course yet.
          </div>
        ) : (
          <ol className="space-y-3">
            {objectives.map((item, index) => (
              <li key={item.id} className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      {item.code}
                    </p>
                    <h3 className="mt-1 font-semibold">{item.title}</h3>
                    {item.description && (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button disabled={busy || index === 0} onClick={() => move(index, -1)}
                      className="rounded border px-2 py-1 text-sm disabled:opacity-30" aria-label="Move objective up">
                      ↑
                    </button>
                    <button disabled={busy || index === objectives.length - 1} onClick={() => move(index, 1)}
                      className="rounded border px-2 py-1 text-sm disabled:opacity-30" aria-label="Move objective down">
                      ↓
                    </button>
                    <button onClick={() => edit(item)} className="rounded border px-3 py-1 text-sm">
                      Edit
                    </button>
                    <button disabled={busy} onClick={() => remove(item.id)}
                      className="rounded border border-red-200 px-3 py-1 text-sm text-red-600 disabled:opacity-50">
                      Delete
                    </button>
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

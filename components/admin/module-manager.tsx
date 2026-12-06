
"use client";

import Link from "next/link";
import { DeleteContentButton } from "@/components/admin/delete-content-button";
import { useState, type FormEvent } from "react";

type ModuleItem = {
  id: string;
  title: string;
  description: string | null;
  position: number;
  _count: {
    lessons: number;
  };
};

type ModuleManagerProps = {
  courseId: string;
  initialModules: ModuleItem[];
};

export function ModuleManager({
  courseId,
  initialModules,
}: ModuleManagerProps) {
  const [modules, setModules] = useState(initialModules);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function patchModule(body: Record<string, unknown>) {
    const response = await fetch(`/api/admin/courses/${courseId}/modules`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Unable to update module.");
    return result;
  }

  async function move(moduleId: string, direction: "up" | "down") {
    setBusyId(moduleId);
    setError("");
    try {
      const { order } = await patchModule({ moduleId, move: direction });
      setModules((items) => order.map((id: string, index: number) => ({ ...items.find((item) => item.id === id)!, position: index + 1 })));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to move module.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit(moduleId: string) {
    setBusyId(moduleId);
    setError("");
    try {
      const { module: saved } = await patchModule({ moduleId, title: editTitle, description: editDescription });
      setModules((items) => items.map((item) => (item.id === moduleId ? { ...item, title: saved.title, description: saved.description } : item)));
      setEditingId(null);
      setMessage("Module updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update module.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/courses/${courseId}/modules`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title, description }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to create module.");
      }

      setModules((previous) => [
        ...previous,
        {
          ...result.courseModule,
          _count: { lessons: 0 },
        },
      ]);

      setTitle("");
      setDescription("");
      setMessage("Module created successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-emerald-500";

  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1.2fr]">
      <section className="h-fit rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Add a module</h2>
        <p className="mt-2 text-sm text-muted">
          Modules organize your course into learning sections.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <label className="block text-sm font-medium">
            Module title *
            <input
              required
              maxLength={120}
              className={inputClass}
              placeholder="Example: Networking Fundamentals"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>

          <label className="block text-sm font-medium">
            Description
            <textarea
              rows={4}
              maxLength={500}
              className={inputClass}
              placeholder="What will students learn in this module?"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          {error && (
            <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
              {error}
            </p>
          )}

          {message && (
            <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Create module"}
          </button>
        </form>
      </section>

      <section>
        <div className="mb-5">
          <h2 className="text-lg font-semibold">Course modules</h2>
          <p className="mt-1 text-sm text-muted">
            {modules.length} {modules.length === 1 ? "module" : "modules"} created
          </p>
        </div>

        {modules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="font-medium">No modules yet</p>
            <p className="mt-2 text-sm text-muted">
              Create your first module to start organizing this course.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {modules.map((module, index) => (
              <article
                key={module.id}
                className="rounded-2xl border border-border bg-surface p-5 transition hover:border-emerald-500/40"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    {index + 1}
                  </div>

                  <div className="min-w-0 flex-1">
                    {editingId === module.id ? (
                      <div className="space-y-2">
                        <input
                          aria-label="Module title"
                          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-emerald-500"
                          value={editTitle}
                          onChange={(event) => setEditTitle(event.target.value)}
                        />
                        <textarea
                          aria-label="Module description"
                          rows={2}
                          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-emerald-500"
                          value={editDescription}
                          onChange={(event) => setEditDescription(event.target.value)}
                        />
                        <div className="flex gap-2">
                          <button type="button" disabled={busyId === module.id} onClick={() => saveEdit(module.id)} className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                            Save
                          </button>
                          <button type="button" onClick={() => setEditingId(null)} className="rounded-full border border-border px-4 py-1.5 text-xs">
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <h3 className="font-semibold">{module.title}</h3>
                        <p className="mt-1 text-sm text-muted">
                          {module.description || "No description added."}
                        </p>
                      </>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{module._count.lessons} lessons</span>
                      <button type="button" aria-label="Move module up" disabled={index === 0 || busyId !== null} onClick={() => move(module.id, "up")} className="rounded-md border border-border px-2 py-1 disabled:opacity-30">
                        ↑
                      </button>
                      <button type="button" aria-label="Move module down" disabled={index === modules.length - 1 || busyId !== null} onClick={() => move(module.id, "down")} className="rounded-md border border-border px-2 py-1 disabled:opacity-30">
                        ↓
                      </button>
                      {editingId !== module.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(module.id);
                            setEditTitle(module.title);
                            setEditDescription(module.description ?? "");
                          }}
                          className="rounded-md border border-border px-2 py-1 hover:border-emerald-500/50"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/admin/courses/${courseId}/modules/${module.id}`}
                    className="shrink-0 text-sm font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                  >
                    Manage →
                  </Link>
                  <DeleteContentButton
                    endpoint={`/api/admin/courses/${courseId}/modules?moduleId=${encodeURIComponent(module.id)}`}
                    confirmMessage={`Delete module "${module.title}"?`}
                    onDeleted={() => setModules((items) => items.filter((item) => item.id !== module.id))}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

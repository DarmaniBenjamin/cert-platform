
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
                    <h3 className="font-semibold">{module.title}</h3>
                    <p className="mt-1 text-sm text-muted">
                      {module.description || "No description added."}
                    </p>
                    <p className="mt-3 text-xs text-muted">
                      {module._count.lessons} lessons
                    </p>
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

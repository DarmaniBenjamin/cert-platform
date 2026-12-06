"use client";

import { useState, type FormEvent } from "react";
import { DeleteContentButton } from "@/components/admin/delete-content-button";

type LessonItem = {
  id: string;
  title: string;
  description: string | null;
  content: string;
  position: number;
  isPublished: boolean;
};

type LessonManagerProps = {
  moduleId: string;
  initialLessons: LessonItem[];
};

export function LessonManager({
  moduleId,
  initialLessons,
}: LessonManagerProps) {
  const [lessons, setLessons] = useState(initialLessons);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [updatingLessonId, setUpdatingLessonId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/modules/${moduleId}/lessons`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title, description, content }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to create lesson.");
      }

      setLessons((previous) => [...previous, result.lesson]);
      setTitle("");
      setDescription("");
      setContent("");
      setMessage("Lesson saved successfully as a draft.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  async function togglePublication(lesson: LessonItem) {
    setUpdatingLessonId(lesson.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/modules/${moduleId}/lessons`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            lessonId: lesson.id,
            isPublished: !lesson.isPublished,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to update publication status."
        );
      }

      setLessons((previous) =>
        previous.map((item) =>
          item.id === lesson.id ? result.lesson : item
        )
      );

      setMessage(
        result.lesson.isPublished
          ? `"${lesson.title}" is now live.`
          : `"${lesson.title}" has been unpublished.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setUpdatingLessonId(null);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-emerald-500";

  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1.2fr]">
      <section className="h-fit rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Create a lesson</h2>
        <p className="mt-2 text-sm text-muted">
          Add the teaching material for this module.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <label className="block text-sm font-medium">
            Lesson title *
            <input
              required
              maxLength={150}
              className={inputClass}
              placeholder="Example: Understanding IPv4 Addresses"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>

          <label className="block text-sm font-medium">
            Short description
            <input
              maxLength={300}
              className={inputClass}
              placeholder="A short introduction to this lesson"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          <label className="block text-sm font-medium">
            Lesson content *
            <textarea
              required
              rows={12}
              className={inputClass}
              placeholder="Write the lesson material here..."
              value={content}
              onChange={(event) => setContent(event.target.value)}
            />
          </label>

          <p className="text-xs text-muted">
              {/* eslint-disable-next-line react/no-unescaped-entities */}
            You can use plain text for now. We'll improve the editor with
            formatted headings, lists, images and code examples later.
          </p>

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
            {saving ? "Saving..." : "Save lesson draft"}
          </button>
        </form>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Lessons in this module</h2>
        <p className="mt-1 text-sm text-muted">
          {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"} created
        </p>

        {error && (
          <p className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
            {error}
          </p>
        )}

        {message && (
          <p className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">
            {message}
          </p>
        )}

        {lessons.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="font-medium">No lessons yet</p>
            <p className="mt-2 text-sm text-muted">
              Create your first lesson using the form.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {lessons.map((lesson, index) => (
              <article
                key={lesson.id}
                className="rounded-2xl border border-border bg-surface p-5"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    {index + 1}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{lesson.title}</h3>
                    <p className="mt-1 text-sm text-muted">
                      {lesson.description || "No description added."}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span className="text-xs text-muted">
                        {lesson.content.length.toLocaleString()} characters
                      </span>

                      {lesson.isPublished ? (
                        <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-600 dark:text-emerald-400">
                          Published
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs text-amber-600 dark:text-amber-400">
                          Draft
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => togglePublication(lesson)}
                      disabled={updatingLessonId !== null}
                      className={`mt-4 rounded-full px-5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        lesson.isPublished
                          ? "border border-border text-foreground hover:border-red-500/50 hover:text-red-500"
                          : "bg-primary text-primary-foreground hover:opacity-90"
                      }`}
                    >
                      {updatingLessonId === lesson.id
                        ? "Updating..."
                        : lesson.isPublished
                          ? "Unpublish lesson"
                          : "Publish lesson"}
                    </button>
                    <div className="mt-3">
                      <DeleteContentButton
                        endpoint={`/api/admin/modules/${moduleId}/lessons?lessonId=${encodeURIComponent(lesson.id)}`}
                        confirmMessage={`Delete lesson "${lesson.title}"?`}
                        onDeleted={() => setLessons((items) => items.filter((item) => item.id !== lesson.id))}
                      />
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

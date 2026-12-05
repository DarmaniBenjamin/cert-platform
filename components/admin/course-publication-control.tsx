"use client";

import { useState } from "react";

type CoursePublicationControlProps = {
  courseId: string;
  courseSlug: string;
  initialIsPublished: boolean;
};

export function CoursePublicationControl({
  courseId,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  courseSlug,
  initialIsPublished,
}: CoursePublicationControlProps) {
  const [isPublished, setIsPublished] = useState(initialIsPublished);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function togglePublication() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(`/api/admin/courses/${courseId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ isPublished: !isPublished }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update course.");
      }

      setIsPublished(result.course.isPublished);
      setMessage(
        result.course.isPublished
          ? "Course is now published."
          : "Course has been unpublished."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-6 rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold">Course visibility</p>
          <p className="mt-1 text-xs text-muted">
            {isPublished
              ? "This course is published and available to students."
              : "This course is a draft and unavailable in the student learning workspace."}
          </p>
          <span
            className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-medium ${
              isPublished
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
            }`}
          >
            {isPublished ? "Published" : "Draft"}
          </span>
        </div>

        <button
          type="button"
          onClick={togglePublication}
          disabled={saving}
          className={`rounded-full px-6 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
            isPublished
              ? "border border-border text-foreground hover:border-red-500/50 hover:text-red-500"
              : "bg-primary text-primary-foreground hover:opacity-90"
          }`}
        >
          {saving
            ? "Updating..."
            : isPublished
              ? "Unpublish course"
              : "Publish course"}
        </button>
      </div>

      {message && (
        <p className="mt-4 text-sm text-emerald-600 dark:text-emerald-400">
          {message}
        </p>
      )}

      {error && (
        <p className="mt-4 text-sm text-red-500">{error}</p>
      )}
    </div>
  );
}

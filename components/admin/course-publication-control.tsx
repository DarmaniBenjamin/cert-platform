"use client";

import { useState } from "react";

type CoursePublicationControlProps = {
  courseId: string;
  courseSlug: string;
  initialIsPublished: boolean;
  /** Unpublished lessons in the course. */
  draftLessons: number;
  /** Unpublished quizzes and exams that have questions. */
  draftAssessments: number;
};

export function CoursePublicationControl({
  courseId,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  courseSlug,
  initialIsPublished,
  draftLessons,
  draftAssessments,
}: CoursePublicationControlProps) {
  const [isPublished, setIsPublished] = useState(initialIsPublished);
  const [drafts, setDrafts] = useState({ lessons: draftLessons, assessments: draftAssessments });
  const nothingToPublish = isPublished && drafts.lessons === 0 && drafts.assessments === 0;

  async function publishEverything() {
    const parts = [
      !isPublished && "the course",
      drafts.lessons && `${drafts.lessons} draft ${drafts.lessons === 1 ? "lesson" : "lessons"}`,
      drafts.assessments && `${drafts.assessments} draft ${drafts.assessments === 1 ? "quiz or exam" : "quizzes and exams"}`,
    ].filter(Boolean);
    if (!window.confirm(`Publish ${parts.join(", ")}? Students will see them straight away.`)) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/admin/courses/${courseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publishAll: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to publish.");
      const { lessons, assessments, skipped } = result.published as { lessons: number; assessments: number; skipped: number };
      setIsPublished(true);
      setDrafts({ lessons: 0, assessments: 0 });
      setMessage(
        `Published the course, ${lessons} ${lessons === 1 ? "lesson" : "lessons"} and ${assessments} ${assessments === 1 ? "quiz or exam" : "quizzes and exams"}.` +
          (skipped ? ` ${skipped} with no questions stayed as drafts.` : "")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }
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
          {!nothingToPublish && (drafts.lessons > 0 || drafts.assessments > 0) && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
              Drafts waiting: {drafts.lessons} {drafts.lessons === 1 ? "lesson" : "lessons"}, {drafts.assessments} {drafts.assessments === 1 ? "quiz or exam" : "quizzes and exams"}.
            </p>
          )}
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

        <div className="flex flex-wrap gap-3">
        {!nothingToPublish && (
          <button
            type="button"
            onClick={publishEverything}
            disabled={saving}
            className="rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Publishing..." : "Publish everything"}
          </button>
        )}
        <button
          type="button"
          onClick={togglePublication}
          disabled={saving}
          className={`rounded-md px-6 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
            isPublished
              ? "border border-border text-foreground hover:border-red-500/50 hover:text-red-500"
              : "border border-border text-foreground hover:border-emerald-500/50"
          }`}
        >
          {saving
            ? "Updating..."
            : isPublished
              ? "Unpublish course"
              : "Publish course only"}
        </button>
        </div>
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

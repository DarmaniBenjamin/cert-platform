"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * "Studying: CCNA Fundamentals ▾". Shown only to students with more than one
 * course; labs, exams and the daily review follow the chosen course.
 */
export function CourseSwitcher({ courses, activeId }: { courses: { id: string; name: string }[]; activeId: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(activeId ?? "");
  const [busy, setBusy] = useState(false);
  if (courses.length < 2) return null;

  async function change(courseId: string) {
    setValue(courseId);
    setBusy(true);
    await fetch("/api/student/active-course", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId }),
    }).catch(() => null);
    setBusy(false);
    router.refresh();
  }

  return (
    <label data-tour="course-switcher" className="inline-flex items-center gap-2 rounded-md border border-border bg-surface py-1 pl-3 pr-1 text-sm">
      <span className="text-xs text-muted">Studying</span>
      <select
        value={value}
        disabled={busy}
        onChange={(event) => change(event.target.value)}
        aria-label="Course you're studying"
        className="rounded bg-transparent py-1 pr-1 font-medium outline-none disabled:opacity-60"
      >
        {courses.map((course) => (
          <option key={course.id} value={course.id}>
            {course.name}
          </option>
        ))}
      </select>
    </label>
  );
}

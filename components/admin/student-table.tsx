"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type StudentRow = {
  id: string;
  name: string;
  email: string;
  registered: string;
  deactivatedAt: string | null;
  /** Invited but hasn't chosen a password yet. */
  invited: boolean;
  courses: string[];
  counts: { enrollments: number; lessons: number; lessonActivity: number; labs: number; attempts: number };
};

type Mode = "deactivate" | "reactivate" | "delete";
type Pending = { mode: Mode; student: StudentRow };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function StudentTable({ students, empty }: { students: StudentRow[]; empty: { title: string; text: string } }) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  function done(kind: "success" | "error", text: string) {
    setNotice({ kind, text });
    if (kind === "success") {
      setPending(null);
      router.refresh();
    }
  }

  return (
    <>
      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={`mx-6 mt-5 flex items-start justify-between gap-4 rounded-xl p-4 text-sm ${
            notice.kind === "success" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-red-500/10 text-red-500"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message" className="text-xs opacity-70 hover:opacity-100">
            ✕
          </button>
        </div>
      )}

      {/* The empty state lives here so a success message survives removing the last student in a tab. */}
      {students.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <h3 className="text-lg font-semibold">{empty.title}</h3>
          <p className="mt-2 text-sm text-muted">{empty.text}</p>
        </div>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[55.5556rem] text-left">
          <thead className="border-b border-border bg-background/50">
            <tr className="text-xs text-muted">
              <th className="px-6 py-4 font-medium">Student</th>
              <th className="px-6 py-4 font-medium">Status</th>
              <th className="px-6 py-4 font-medium">Registered</th>
              <th className="px-6 py-4 font-medium">Courses</th>
              <th className="px-6 py-4 font-medium">Lessons</th>
              <th className="px-6 py-4 font-medium">Labs</th>
              <th className="px-6 py-4 font-medium">Exams</th>
              <th className="px-6 py-4 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {students.map((student) => (
              <tr key={student.id} className={`align-top transition hover:bg-background/50 ${student.deactivatedAt ? "opacity-70" : ""}`}>
                <td className="px-6 py-5">
                  <p className="font-semibold">{student.name}</p>
                  <p className="mt-1 text-xs text-muted">{student.email}</p>
                </td>
                <td className="px-6 py-5">
                  {student.deactivatedAt ? (
                    <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400" title={`Deactivated ${student.deactivatedAt}`}>
                      Deactivated
                    </span>
                  ) : student.invited ? (
                    <span className="rounded-md bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-600 dark:text-sky-400" title="Invited: hasn't set a password yet">
                      Invite sent
                    </span>
                  ) : (
                    <span className="rounded-md bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">Active</span>
                  )}
                </td>
                <td className="px-6 py-5 text-sm text-muted">{student.registered}</td>
                <td className="px-6 py-5">
                  <p className="text-sm font-medium">{student.counts.enrollments}</p>
                  {student.courses.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-muted">
                      {student.courses.map((course) => (
                        <li key={course}>{course}</li>
                      ))}
                    </ul>
                  )}
                </td>
                <td className="px-6 py-5 text-sm">{student.counts.lessons}</td>
                <td className="px-6 py-5 text-sm">{student.counts.labs}</td>
                <td className="px-6 py-5 text-sm">{student.counts.attempts}</td>
                <td className="px-6 py-5">
                  <div className="flex justify-end gap-2">
                    {student.deactivatedAt ? (
                      <button type="button" onClick={() => setPending({ mode: "reactivate", student })} className="rounded-lg border border-border px-3 py-2 text-xs font-medium transition hover:border-emerald-500/50">
                        Reactivate
                      </button>
                    ) : (
                      <button type="button" onClick={() => setPending({ mode: "deactivate", student })} className="rounded-lg border border-amber-500/40 px-3 py-2 text-xs font-medium text-amber-600 transition hover:bg-amber-500/10 dark:text-amber-400">
                        Deactivate
                      </button>
                    )}
                    <button type="button" onClick={() => setPending({ mode: "delete", student })} className="rounded-lg border border-red-500/30 px-3 py-2 text-xs font-medium text-red-500 transition hover:bg-red-500/10">
                      Delete student
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      {pending && <ConfirmDialog key={`${pending.student.id}-${pending.mode}`} pending={pending} onCancel={() => setPending(null)} onDone={done} onSwitch={(mode) => setPending({ ...pending, mode })} />}
    </>
  );
}

function ConfirmDialog({
  pending,
  onCancel,
  onDone,
  onSwitch,
}: {
  pending: Pending;
  onCancel: () => void;
  onDone: (kind: "success" | "error", text: string) => void;
  onSwitch: (mode: Mode) => void;
}) {
  const { mode, student } = pending;
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // The dialog is keyed by student and mode, so switching mode starts with a fresh form.
  useEffect(() => {
    input.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  const matches = typed.trim().toLowerCase() === student.email.toLowerCase();
  const c = student.counts;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!matches || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/students/${student.id}`, {
        method: mode === "delete" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "delete" ? { confirmEmail: typed } : { action: mode, confirmEmail: typed }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Something went wrong. Nothing was changed.");
      onDone("success", result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Nothing was changed.");
      setBusy(false);
    }
  }

  const title = {
    deactivate: `Deactivate ${student.name}?`,
    reactivate: `Reactivate ${student.name}?`,
    delete: `Permanently delete ${student.name}?`,
  }[mode];

  const button = {
    deactivate: { label: "Deactivate account", style: "bg-amber-500 text-white hover:bg-amber-600" },
    reactivate: { label: "Reactivate account", style: "bg-primary text-primary-foreground hover:opacity-90" },
    delete: { label: "Permanently delete", style: "bg-red-600 text-white hover:bg-red-700" },
  }[mode];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => event.target === event.currentTarget && !busy && onCancel()}>
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-dialog-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-surface p-6 text-foreground shadow-xl"
      >
        <h2 id="student-dialog-title" className="text-lg font-bold">{title}</h2>

        <div className="mt-4 rounded-xl border border-border bg-background/60 p-4 text-sm">
          <p className="font-semibold">{student.name}</p>
          <p className="mt-0.5 text-muted">{student.email}</p>
          <p className="mt-0.5 text-xs text-muted">Registered {student.registered}</p>
        </div>

        {mode === "deactivate" && (
          <div className="mt-4 space-y-2 text-sm text-muted">
            <p>The student is signed out straight away and can&apos;t sign in again until you reactivate the account.</p>
            <p>
              Everything is kept: {plural(c.enrollments, "enrollment")}, {plural(c.lessons, "completed lesson")}, {plural(c.labs, "lab result")} and{" "}
              {plural(c.attempts, "assessment attempt")}.
            </p>
          </div>
        )}

        {mode === "reactivate" && (
          <p className="mt-4 text-sm text-muted">The student will be able to sign in again, with all their enrollments and progress as they were.</p>
        )}

        {mode === "delete" && (
          <div className="mt-4 space-y-3 text-sm">
            <p className="text-muted">This removes the account and everything that belongs to it. It can&apos;t be undone.</p>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              <li>{plural(c.enrollments, "course enrollment")}{student.courses.length > 0 && ` (${student.courses.join(", ")})`}</li>
              <li>{plural(c.lessons, "completed lesson")} and course progress</li>
              <li>{plural(c.labs, "lab result")} and {plural(c.lessonActivity, "saved lesson answer and lab record")}</li>
              <li>{plural(c.attempts, "assessment attempt")} and their scores</li>
            </ul>
            <p className="text-muted">Courses, lessons and questions are not affected. The audit log keeps only a masked email and the record counts.</p>
            {!student.deactivatedAt && (
              <p className="rounded-xl bg-amber-500/10 p-3 text-amber-700 dark:text-amber-400">
                Only want to stop them signing in?{" "}
                <button type="button" onClick={() => onSwitch("deactivate")} className="font-semibold underline underline-offset-2">
                  Deactivate instead
                </button>{" "}
                and keep their records.
              </p>
            )}
          </div>
        )}

        <label className="mt-5 block text-sm font-medium">
          Type the student&apos;s email to confirm
          <input
            ref={input}
            type="email"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={student.email}
            className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition focus:border-emerald-500"
          />
        </label>

        {error && <p role="alert" className="mt-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" disabled={busy} onClick={onCancel} className="rounded-md border border-border px-5 py-2.5 text-sm font-medium disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={!matches || busy} className={`rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${button.style}`}>
            {busy ? "Working…" : button.label}
          </button>
        </div>
      </form>
    </div>
  );
}

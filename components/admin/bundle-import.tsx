"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Counts = Record<string, { create: number; update: number }>;
type Plan = { course: string; slug: string; exportedAt: string; courseExists: boolean; blockers: string[]; counts: Counts; courseId?: string; applied?: boolean };

/** Upload a course file downloaded from a course's admin page (on this server or another). */
export function BundleImport() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [done, setDone] = useState<Plan | null>(null);
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function send(chosen: File, apply: boolean) {
    setBusy(true);
    setError("");
    setProblems([]);
    try {
      const response = await fetch(`/api/admin/import/bundle${apply ? "?apply=1" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await chosen.text(),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setProblems(Array.isArray(data.problems) ? data.problems : []);
        throw new Error(data.error || "The file couldn't be read.");
      }
      if (apply) {
        setDone(data);
        setPlan(null);
        router.refresh();
      } else setPlan(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function choose(chosen: File | undefined) {
    setPlan(null);
    setDone(null);
    setFile(chosen ?? null);
    if (chosen) send(chosen, false);
  }

  const rows = plan ? Object.entries(plan.counts) : [];

  return (
    <section className="mt-8 rounded-2xl border border-border bg-surface">
      <div className="border-b border-border px-6 py-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">Course file</p>
        <h2 className="mt-2 text-xl font-bold">Import a course file</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Use this to move a course to another server. Download the file from the course&apos;s page (&ldquo;Download course file&rdquo;) and choose it here.
          The course arrives exactly as it was, published or not, with its images. Existing records with the same ids are updated; nothing is deleted
          and student records are never touched.
        </p>
      </div>
      <div className="space-y-4 px-6 py-5">
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(event) => choose(event.target.files?.[0])}
            id="course-file"
          />
          <label htmlFor="course-file" className="cursor-pointer rounded-full border border-border px-5 py-2.5 text-sm font-semibold transition hover:bg-background">
            {file ? "Choose another file" : "Choose a course file"}
          </label>
          {file && <span className="min-w-0 break-all text-sm text-muted">{file.name}</span>}
          {busy && <span className="text-sm text-muted">Working…</span>}
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-red-500/10 p-4 text-sm text-red-500">
            <p className="font-semibold">{error}</p>
            {problems.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {problems.map((problem) => <li key={problem}>{problem}</li>)}
              </ul>
            )}
          </div>
        )}

        {plan && (
          <div className="rounded-xl border border-border bg-background/60 p-4 text-sm">
            <p className="font-semibold">{plan.course}</p>
            <p className="mt-1 text-muted">
              Exported {plan.exportedAt.slice(0, 10)} · {plan.courseExists ? "this course is already on this site and will be updated" : "new on this site"}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-5">
              {rows.map(([kind, count]) => (
                <div key={kind} className="rounded-lg bg-surface p-3">
                  <p className="text-xs capitalize text-muted">{kind}</p>
                  <p className="mt-1 font-semibold">{count.create} new{count.update ? ` · ${count.update} update` : ""}</p>
                </div>
              ))}
            </div>
            {plan.blockers.length > 0 ? (
              <p role="alert" className="mt-3 rounded-lg bg-red-500/10 p-3 text-red-500">{plan.blockers.join(" ")}</p>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => file && send(file, true)}
                className="mt-4 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-40"
              >
                {busy ? "Importing…" : plan.courseExists ? "Update the course from this file" : "Import this course"}
              </button>
            )}
          </div>
        )}

        {done && (
          <div role="status" className="rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-400">
            <p className="font-semibold">{done.course} was imported.</p>
            {done.courseId && (
              <Link href={`/admin/courses/${done.courseId}`} className="mt-2 inline-block font-semibold underline underline-offset-2">
                Open the course →
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

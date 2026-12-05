"use client";

import { useState } from "react";
import Link from "next/link";
import { Lab } from "@/lib/netsim/lab";
import { findLab } from "@/lib/netsim/labs";
import { LabConsole } from "@/components/labs/lab-console";
import { markCompleted } from "@/components/labs/progress-store";

const MONO = {
  fontFamily: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

type Submission =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "incomplete"; progress: boolean[] }
  | { state: "error"; message: string }
  | { state: "done"; flag: string };

export function LabWorkspace({ labId }: { labId: string }) {
  const spec = findLab(labId)!;
  const [lab, setLab] = useState(() => new Lab(spec));
  const [, setVersion] = useState(0);
  const [started, setStarted] = useState(false);
  const [labKey, setLabKey] = useState(0);
  const [submission, setSubmission] = useState<Submission>({ state: "idle" });
  const [copied, setCopied] = useState(false);

  const progress = lab.progress();
  const doneCount = progress.filter(Boolean).length;
  const complete = doneCount === progress.length;

  function refresh() {
    setVersion((value) => value + 1);
    if (submission.state === "incomplete" || submission.state === "error") setSubmission({ state: "idle" });
  }

  function reset() {
    setLab(new Lab(spec));
    setLabKey((value) => value + 1);
    setSubmission({ state: "idle" });
  }

  async function submit() {
    setSubmission({ state: "checking" });
    try {
      const response = await fetch(`/api/labs/${spec.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot: lab.snapshot() }),
      });
      const data = await response.json();
      if (!response.ok) {
        setSubmission({ state: "error", message: data.error ?? "Could not verify the lab." });
      } else if (data.completed && data.flag) {
        markCompleted(spec.id);
        setSubmission({ state: "done", flag: data.flag });
      } else {
        setSubmission({ state: "incomplete", progress: data.progress ?? [] });
      }
    } catch {
      setSubmission({ state: "error", message: "Network error. Check your connection and try again." });
    }
  }

  async function copyFlag(flag: string) {
    try {
      await navigator.clipboard.writeText(flag);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
      <aside className="space-y-5 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <Link href="/labs" className="text-xs text-muted transition hover:text-primary">
            ← All labs
          </Link>
          <div className="mt-4 flex flex-wrap gap-2 text-[10px] font-semibold tracking-widest">
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-600 dark:text-emerald-300">{spec.level}</span>
            <span className="rounded-full border border-border px-2.5 py-1 text-muted">{spec.topic.toUpperCase()}</span>
            <span className="rounded-full border border-border px-2.5 py-1 text-muted">{spec.difficulty.toUpperCase()}</span>
            <span className="rounded-full border border-border px-2.5 py-1 text-muted">~{spec.minutes} MIN</span>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">{spec.title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted">{spec.scenario}</p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-widest text-emerald-500">TASKS</p>
            <span className="text-xs text-muted">
              {doneCount}/{progress.length} complete
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-secondary">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(doneCount / progress.length) * 100}%` }} />
          </div>
          <ol className="mt-5 space-y-4">
            {spec.tasks.map((task, index) => (
              <li key={task.title} className="flex gap-3">
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    progress[index] ? "bg-emerald-500 text-black" : "border border-border text-muted"
                  }`}
                  aria-label={progress[index] ? "Complete" : "Not complete"}
                >
                  {progress[index] ? "✓" : index + 1}
                </span>
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${progress[index] ? "text-emerald-600 dark:text-emerald-300" : ""}`}>{task.title}</p>
                  <p className="mt-1 text-xs leading-5 text-muted">{task.detail}</p>
                  {task.hint && (
                    <details className="mt-1.5 text-xs text-muted">
                      <summary className="cursor-pointer select-none text-emerald-600 dark:text-emerald-300">Show commands</summary>
                      <div style={MONO} className="mt-1.5 rounded-lg bg-[#0b1110] px-3 py-2.5 text-[11px] leading-5">
                        {task.hint.map(([prompt, command], line) =>
                          prompt ? (
                            <div key={line} className="flex gap-1.5">
                              <span className="shrink-0 text-emerald-400/70">{prompt}</span>
                              <span className="min-w-0 break-words text-white">{command}</span>
                            </div>
                          ) : (
                            <div key={line} className="italic text-white/40">
                              {command}
                            </div>
                          )
                        )}
                      </div>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">CAPTURE THE FLAG</p>
          {submission.state === "done" ? (
            <div className="mt-3">
              <p className="text-sm font-semibold">Lab complete — here is your flag</p>
              <div className="mt-3 flex items-center gap-2">
                <code style={MONO} className="min-w-0 flex-1 break-all rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  {submission.flag}
                </code>
                <button
                  type="button"
                  onClick={() => copyFlag(submission.flag)}
                  className="rounded-lg border border-border px-3 py-2 text-xs transition hover:border-emerald-500/50"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-xs leading-5 text-muted">
                {complete
                  ? "Every task checks out. Submit your network for verification to receive the flag."
                  : "Complete every task, then submit. The server re-checks your network before it releases the flag."}
              </p>
              <button
                type="button"
                onClick={submit}
                disabled={!complete || submission.state === "checking"}
                className="mt-4 w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {submission.state === "checking" ? "Verifying…" : "Submit lab"}
              </button>
              {submission.state === "incomplete" && (
                <p className="mt-3 text-xs text-amber-600 dark:text-amber-300">
                  Verification failed: {submission.progress.filter((item) => !item).length} task(s) did not pass on the server.
                </p>
              )}
              {submission.state === "error" && <p className="mt-3 text-xs text-red-500">{submission.message}</p>}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">TOPOLOGY</p>
          <div style={MONO} className="mt-4 space-y-2 text-[11px] leading-5 text-muted">
            {lab.cabling().map((cable, index) => (
              <p key={index}>
                <span className="text-foreground">{cable.a}</span> {cable.aIf} ── {cable.bIf} <span className="text-foreground">{cable.b}</span>
              </p>
            ))}
          </div>
          <div className="mt-4 space-y-1 border-t border-border pt-4 text-xs text-muted">
            {lab.order
              .filter((id) => lab.device(id).kind === "pc")
              .map((id) => {
                const host = lab.device(id).pc!;
                return (
                  <p key={id}>
                    {host.hostname}: <code>{host.ip || (host.dhcp ? "DHCP" : "no IP")}</code>
                    {host.gateway ? (
                      <>
                        {" "}
                        gw <code>{host.gateway}</code>
                      </>
                    ) : null}
                  </p>
                );
              })}
          </div>
        </div>
      </aside>

      <div className="lg:sticky lg:top-6 lg:self-start">
        <LabConsole key={labKey} lab={lab} onChange={refresh} started={started} onStart={() => setStarted(true)} onReset={reset} />
      </div>
    </div>
  );
}

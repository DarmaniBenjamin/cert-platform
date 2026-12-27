"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Lab } from "@/lib/netsim/lab";
import { LABS, findLab, type LabSpec } from "@/lib/netsim/labs";
import { LabConsole } from "@/components/labs/lab-console";
import { LabCompleteCard, LabFlagPanel, ProofNote, useLabFlag } from "@/components/labs/lab-flag-panel";
import { LabDoneOverlay } from "@/components/labs/lab-done-overlay";
import { SoundToggle } from "@/components/ui/sounds";
import { TopologyDiagram } from "@/components/labs/topology-diagram";
import { LiveMap } from "@/components/labs/live-map";
import { GlossaryText } from "@/components/ui/glossary-term";
import { restoreLab, saveStatusText, useLabLiveSave, type SavedLabWork } from "@/components/labs/lab-save";

const MONO = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

/** The lab to suggest after this one: the next in the same topic, otherwise the next in the list. */
function nextLab(spec: LabSpec) {
  const index = LABS.findIndex((item) => item.id === spec.id);
  const after = LABS.slice(index + 1);
  const next = after.find((item) => item.topic === spec.topic) ?? after[0] ?? null;
  return next ? { id: next.id, title: next.title, topic: next.topic } : null;
}

/**
 * A standalone lab. `owner` (the student's id) and `serverSaved` (their saved work on the
 * account) drive the live save: the lab starts from where they left off.
 */
export function LabWorkspace({ labId, owner, serverSaved }: { labId: string; owner: string; serverSaved: SavedLabWork | null }) {
  const spec = findLab(labId)!;
  const troubleshooting = spec.topic === "Troubleshooting" || spec.id === "master-troubleshoot";
  const save = useLabLiveSave({ spec, owner, serverSaved });
  // The lab being worked on; null until Start, when the saved work (or a fresh network) is loaded.
  const [current, setCurrent] = useState<Lab | null>(null);
  // Before Start: the saved network (or a fresh one), so task status shows straight away.
  const idleLab = useMemo(() => {
    if (current) return null;
    try {
      return save.saved?.snapshot ? restoreLab(spec, save.saved.snapshot) : new Lab(spec);
    } catch {
      return new Lab(spec);
    }
  }, [current, save.saved, spec]);
  const lab = current ?? idleLab!;
  const [, setVersion] = useState(0);
  const [started, setStarted] = useState(false);
  const [labKey, setLabKey] = useState(0);
  // The full-screen "lab complete" card, opened when the flag is accepted.
  const [celebrate, setCelebrate] = useState(false);
  const flag = useLabFlag(spec, { onAccepted: () => setCelebrate(true) });

  const progress = lab.progress();
  const doneCount = progress.filter(Boolean).length;
  const last = spec.tasks.length - 1;
  // Once the last task's network is ready: the tests the student still has to run themselves.
  const proofs = started && !progress[last] ? lab.proofsToRun() : [];

  function start() {
    setCurrent(lab);
    setStarted(true);
    // Restored work that already passes every task gets its flag straight away.
    flag.maybeRequest(lab);
  }

  function refresh() {
    setVersion((value) => value + 1);
    flag.maybeRequest(lab);
    save.record(lab.snapshot());
  }

  function reset() {
    setCurrent(new Lab(spec));
    setLabKey((value) => value + 1);
    flag.reset();
    // The saved copy is cleared too, so the next visit starts fresh as well.
    save.record(null);
  }

  return (
    <>
    {celebrate && <LabDoneOverlay title={spec.title} next={nextLab(spec)} onStay={() => setCelebrate(false)} />}
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(17.7778rem,23.3333rem)_minmax(0,1fr)]">
      <aside className="space-y-5 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between gap-3">
            <Link href="/dashboard/labs" className="text-xs text-muted transition hover:text-primary">
              ← All labs
            </Link>
            <SoundToggle />
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-[0.625rem] font-semibold tracking-widest">
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-600 dark:text-emerald-300">{spec.level}</span>
            <span className="rounded-md border border-border px-2.5 py-1 text-muted">{spec.topic.toUpperCase()}</span>
            <span className="rounded-md border border-border px-2.5 py-1 text-muted">{spec.difficulty.toUpperCase()}</span>
            <span className="rounded-md border border-border px-2.5 py-1 text-muted">~{spec.minutes} MIN</span>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">{spec.title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted">{spec.scenario}</p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">Tasks</h2>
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
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold ${
                    progress[index] ? "bg-emerald-500 text-black" : "border border-border text-muted"
                  }`}
                  aria-label={progress[index] ? "Complete" : "Not complete"}
                >
                  {progress[index] ? "✓" : index + 1}
                </span>
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${progress[index] ? "text-emerald-600 dark:text-emerald-300" : ""}`}>
                    <GlossaryText text={task.title} />
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    <GlossaryText text={task.detail} />
                  </p>
                  {index === last && !progress[index] && <ProofNote items={proofs} />}
                  {task.gui && (
                    <details className="mt-1.5 text-xs text-muted">
                      <summary className="cursor-pointer select-none text-emerald-600 dark:text-emerald-300">
                        {troubleshooting ? "Stuck? Show the steps" : "Show the steps"}
                      </summary>
                      {troubleshooting && (
                        <p className="mt-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 leading-5 text-amber-700 dark:text-amber-300">
                          Try to find the fault yourself first: open the pages in the task and read them carefully. On the real exam nobody tells
                          you what&apos;s wrong. Use these only as a guide when you&apos;re stuck.
                        </p>
                      )}
                      <ol className="mt-1.5 list-decimal space-y-1 rounded-lg border border-border bg-background py-2.5 pl-7 pr-3 leading-5 text-foreground">
                        {task.gui.map((step, line) => (
                          <li key={line}>
                            <GlossaryText text={step} />
                          </li>
                        ))}
                      </ol>
                      {task.hint && (
                        <details className="mt-2">
                          <summary className="cursor-pointer select-none text-muted hover:text-foreground">The same with the CLI (optional: the CCNA tests the GUI)</summary>
                          <div style={MONO} className="mt-1.5 rounded-lg bg-[#0b1110] px-3 py-2.5 text-[0.6875rem] leading-5">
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
                    </details>
                  )}
                  {task.hint && !task.gui && (
                    <details className="mt-1.5 text-xs text-muted">
                      <summary className="cursor-pointer select-none text-emerald-600 dark:text-emerald-300">
                        {troubleshooting ? "Stuck? Show the commands" : "Show commands"}
                      </summary>
                      {troubleshooting && (
                        <p className="mt-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 leading-5 text-amber-700 dark:text-amber-300">
                          Try to find the fault yourself first: run the show commands in the task and read the output line by line. On the
                          real exam nobody tells you what&apos;s wrong. Use these only as a guide when you&apos;re stuck.
                        </p>
                      )}
                      <div style={MONO} className="mt-1.5 rounded-lg bg-[#0b1110] px-3 py-2.5 text-[0.6875rem] leading-5">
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
          <h2 className="text-lg">Topology</h2>
          <TopologyDiagram lab={lab} className="mt-4 rounded-xl border border-border bg-background p-2" />
          <div style={MONO} className="mt-4 space-y-2 text-[0.6875rem] leading-5 text-muted">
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

        <LabFlagPanel flag={flag} doneCount={doneCount} taskCount={progress.length} />
      </aside>

      <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
        {save.saved && !started && (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs leading-5 text-emerald-700 dark:text-emerald-300">
            Welcome back: your saved work from{" "}
            {new Date(save.saved.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} is loaded. Press Start lab to carry
            on where you left off, or Reset lab to start over.
          </p>
        )}
        <LabConsole
          key={labKey}
          lab={lab}
          onChange={refresh}
          started={started}
          onStart={start}
          onReset={reset}
          overlay={flag.showCard ? <LabCompleteCard flag={flag} /> : null}
          corner={<LiveMap lab={lab} />}
        />
        {started && (
          <p role="status" className="flex items-center gap-2 px-1 text-xs text-muted">
            <span
              aria-hidden
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${save.status === "offline" ? "bg-amber-500" : save.status === "saving" ? "animate-pulse bg-emerald-500" : "bg-emerald-500"}`}
            />
            {saveStatusText(save.status)}
          </p>
        )}
      </div>
    </div>
    </>
  );
}

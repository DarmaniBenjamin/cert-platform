"use client";

import { useState } from "react";
import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import { findExamLab } from "@/lib/netsim/exam-labs";
import { LabConsole } from "@/components/labs/lab-console";
import { TopologyDiagram } from "@/components/labs/topology-diagram";

export type ExamLabView = { id: string; title: string; domain: string; scenario: string; tasks: { title: string; detail: string }[] };

/** Rebuild a lab from saved exam work and put each console at a clean prompt. */
function restore(id: string, snapshot: LabSnapshot | undefined) {
  const spec = findExamLab(id)!;
  if (!snapshot) return new Lab(spec);
  try {
    const lab = Lab.fromSnapshot(spec, snapshot);
    for (const deviceId of lab.order) {
      const dev = lab.device(deviceId);
      if (!dev.ios) continue;
      dev.pending = null;
      dev.ios.session.mode = "user";
      dev.screen = ["", `${lab.hostname(deviceId)}: your work so far has been restored.`, ""];
    }
    return lab;
  } catch {
    return new Lab(spec);
  }
}

/**
 * One simulation in a mock exam: the scenario and tasks on the left, the
 * terminal on the right. There are no hints and no ticks: like the real exam,
 * the lab is only marked when the exam is submitted.
 */
export function ExamLab({
  view,
  number,
  labs,
  saved,
  onWork,
}: {
  view: ExamLabView;
  number: number;
  /** Labs already opened in this sitting, kept so switching questions doesn't lose the terminal. */
  labs: Map<string, Lab>;
  saved: LabSnapshot | undefined;
  onWork: (labId: string, snapshot: LabSnapshot) => void;
}) {
  const [, setVersion] = useState(0);
  const [consoleKey, setConsoleKey] = useState(0);
  if (!labs.has(view.id)) labs.set(view.id, restore(view.id, saved));
  const lab = labs.get(view.id)!;
  const [started, setStarted] = useState(!!saved);

  function onChange() {
    setVersion((value) => value + 1);
    onWork(view.id, lab.snapshot());
  }

  function reset() {
    const fresh = new Lab(findExamLab(view.id)!);
    labs.set(view.id, fresh);
    setConsoleKey((value) => value + 1);
    onWork(view.id, fresh.snapshot());
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_1fr]">
      <div>
        <p className="font-mono text-xs uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Lab {number} · simulation</p>
        <h2 className="mt-2 text-xl font-semibold leading-7">{view.title.replace(/^Exam lab: /, "")}</h2>
        <p className="mt-3 text-sm leading-7 text-muted">{view.scenario}</p>
        <div className="mt-4 rounded-md border border-border bg-surface p-2">
          <TopologyDiagram lab={lab} live={false} />
        </div>
        <ol className="mt-5 space-y-3">
          {view.tasks.map((task, index) => (
            <li key={task.title} className="rounded-md border border-border bg-surface p-4">
              <p className="text-sm font-semibold">
                <span className="mr-2 font-mono text-xs text-muted">{index + 1}.</span>
                {task.title}
              </p>
              <p className="mt-1.5 text-sm leading-6 text-muted">{task.detail}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs leading-6 text-muted">
          Each task is worth one mark and is checked when you submit the exam. Your work is saved as you type, so you can move to other questions and come back.
        </p>
      </div>
      <LabConsole
        key={`${view.id}:${consoleKey}`}
        lab={lab}
        onChange={onChange}
        started={started}
        onStart={() => setStarted(true)}
        onReset={reset}
      />
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { findLab, type LabSpec } from "@/lib/netsim/labs";
import { parseLabTasks, referencedTasks, type ClientLesson, type PublicSection } from "@/lib/lessons/content";
import { LessonContent, TaskCard, type Answers, type LessonApi, type LessonLabView } from "@/components/learning/lesson-content";
import { LabFlagPanel } from "@/components/labs/lab-flag-panel";
import { TopologyDiagram } from "@/components/labs/topology-diagram";
import { LessonLabPanel, useLessonLab, type LessonLabState, type LessonMode, type SavedLab } from "@/components/learning/lesson-lab";
import { answersKey, useStored, writeStored } from "@/components/learning/lesson-store";
import { SoundToggle } from "@/components/ui/sounds";

export type LessonData = ClientLesson;

/** Checkpoints in this lesson (knowledge checks + lab tasks) and how many are done. */
export type LessonProgress = { done: number; total: number };

type Props = {
  lesson: LessonData;
  header: ReactNode;
  /**
   * The "complete lesson" step: shown inside the last section, or after the content when it has no sections.
   * For a lesson finished with its lab's flag, `flagBox` is the flag box to show in place of the button.
   */
  footer: (progress: LessonProgress, flagBox?: ReactNode) => ReactNode;
  /** The lab's flag was accepted in the flag box, which completes the lesson. */
  onLabFlagAccepted?: (progress: LessonProgress) => void;
  mode: LessonMode;
  /** Tells the page when the lab opens or closes, so it can switch to the wide split screen only then. */
  onLabOpenChange?: (open: boolean) => void;
};

type Activity = { correct: string[]; lab: (SavedLab & { completedAt: number | null }) | null };

/** One lesson: its content on the left and, when a lab is attached, the simulator on the right. */
export function LessonBody(props: Props) {
  const { lesson, mode } = props;
  const spec = lesson.labId ? findLab(lesson.labId) : undefined;
  const [activity, setActivity] = useState<Activity | null>(null);

  // Signed-in students: load saved answers and the lesson's lab from their account.
  useEffect(() => {
    if (mode !== "student") return;
    let cancelled = false;
    fetch(`/api/student/lessons/${lesson.id}/activity`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Activity | null) => {
        if (!cancelled && data) setActivity(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lesson.id, mode]);

  const answers = useAnswers(lesson.id, mode, activity);
  return spec ? <LabLesson {...props} spec={spec} answers={answers} activity={activity} /> : <Reading {...props} answers={answers} lab={null} />;
}

/** Correct answers: from the account (students), this browser (guests) or memory (preview). */
function useAnswers(lessonId: string, mode: LessonMode, activity: Activity | null) {
  const stored = useStored(answersKey(lessonId));
  const [session, setSession] = useState<string[]>([]);
  const local = useMemo(() => {
    try {
      const list = JSON.parse(stored ?? "[]");
      return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];
    } catch {
      return [];
    }
  }, [stored]);

  const correct: Answers = Array.from(new Set([...(mode === "student" ? (activity?.correct ?? []) : mode === "guest" ? local : []), ...session]));
  const base = mode === "preview" ? `/api/admin/lessons/${lessonId}` : `/api/lessons/${lessonId}`;

  const api: LessonApi = {
    async check(questionId, value) {
      const response = await fetch(`${base}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, value }),
      });
      if (!response.ok) return null;
      const data = await response.json();
      return data.correct === true;
    },
    async correction(correctionId) {
      const response = await fetch(`${base}/correction?id=${encodeURIComponent(correctionId)}`, { cache: "no-store" });
      if (!response.ok) return null;
      const data = await response.json();
      return typeof data.text === "string" ? data.text : null;
    },
  };

  function onCorrect(id: string) {
    setSession((list) => (list.includes(id) ? list : [...list, id]));
    if (mode === "guest") writeStored(answersKey(lessonId), JSON.stringify(Array.from(new Set([...local, id]))));
  }

  return { correct, api, onCorrect };
}

type AnswerState = ReturnType<typeof useAnswers>;

function ProgressBar({ done, total }: { done: number; total: number }) {
  if (total === 0) return null;
  const percent = Math.round((done / total) * 100);
  return (
    <div className="mt-6">
      <div className="flex items-center justify-between gap-3 text-xs text-muted">
        <span className="flex items-center gap-3">
          Lesson checkpoints
          <SoundToggle />
        </span>
        <span className="font-semibold text-foreground">
          {done}/{total}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-secondary">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Plain lessons render exactly as they always have. */
function PlainContent({ content }: { content: string }) {
  return (
    <div className="mt-9 rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-9">
      <div className="whitespace-pre-wrap text-sm leading-8 text-foreground/85 sm:text-base">
        {content.trim() || "Lesson content will be available soon."}
      </div>
    </div>
  );
}

function questionIdsOf(sections: PublicSection[]) {
  return sections.flatMap((section) => section.blocks.flatMap((block) => (block.type === "short" || block.type === "choice" ? [block.id] : [])));
}

const EMPTY: PublicSection[] = [{ title: null, blocks: [{ type: "paragraph", lines: [[{ kind: "text", text: "Lesson content will be available soon." }]] }] }];

function Reading({
  lesson,
  header,
  footer,
  answers,
  lab,
  labState,
  flagRequest = 0,
  progressRef,
}: Props & {
  answers: AnswerState;
  lab: LessonLabView | null;
  labState?: LessonLabState;
  /** Goes up each time the student asks for the flag box; opens the last section. */
  flagRequest?: number;
  /** Receives the checkpoint count, for the lesson completed by the flag. */
  progressRef?: { current: LessonProgress };
}) {
  const sections = lesson.sections?.length ? lesson.sections : EMPTY;
  const firstTitled = sections.findIndex((section) => section.title !== null);
  const lastTitled = sections.reduce((last, section, index) => (section.title !== null ? index : last), -1);
  const [openSections, setOpenSections] = useState<number[]>(firstTitled >= 0 ? [firstTitled] : []);

  // "Go to the flag box": the box is in the last section, so open it (adjusted during render, as React recommends).
  const [seenRequest, setSeenRequest] = useState(flagRequest);
  if (flagRequest !== seenRequest) {
    setSeenRequest(flagRequest);
    if (lastTitled >= 0 && !openSections.includes(lastTitled)) setOpenSections([...openSections, lastTitled]);
  }

  // Continue: close this section, open the next titled one and bring it into view.
  function continueFrom(index: number) {
    const next = sections.findIndex((section, position) => position > index && section.title !== null);
    if (next < 0) return;
    setOpenSections([next]);
    requestAnimationFrame(() => document.getElementById(`lesson-section-${next}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const questions = questionIdsOf(sections);
  const inline = referencedTasks(sections);
  const unplaced = lab ? lab.required.filter((index) => !inline.has(index)) : [];
  const total = questions.length + (lab?.required.length ?? 0);
  const done = questions.filter((id) => answers.correct.includes(id)).length + (lab ? lab.required.filter((index) => lab.progress[index]).length : 0);
  const flagBox =
    lab && labState?.flagInLesson ? (
      <LabFlagPanel
        flag={labState.flag}
        doneCount={labState.progress.filter(Boolean).length}
        taskCount={labState.progress.length}
        sounds={false}
      />
    ) : undefined;
  const finish = footer({ done, total }, flagBox);
  useEffect(() => {
    if (progressRef) progressRef.current = { done, total };
  }, [progressRef, done, total]);
  // With lab tasks listed after the sections, the finish step goes after them instead.
  const sectioned = lesson.format === "rich" && firstTitled >= 0 && unplaced.length === 0;

  return (
    <article className="min-w-0">
      {header}
      {lesson.format === "rich" && <ProgressBar done={done} total={total} />}

      {lab && labState && <LabBrief lesson={lesson} lab={lab} labState={labState} />}

      {lesson.format === "rich" ? (
        <div className="mt-6">
          <LessonContent
            sections={sections}
            answers={answers.correct}
            api={answers.api}
            onCorrect={answers.onCorrect}
            lab={lab}
            openSections={openSections}
            onToggleSection={(index) => setOpenSections((open) => (open.includes(index) ? open.filter((item) => item !== index) : [...open, index]))}
            finish={sectioned ? finish : undefined}
            onContinue={continueFrom}
          />
        </div>
      ) : (
        <PlainContent content={lesson.content ?? ""} />
      )}

      {lab && unplaced.length > 0 && (
        <div className="mt-6 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">LAB TASKS</p>
          <div className="mt-4 space-y-3">
            {unplaced.map((index) => (
              <TaskCard key={index} index={index} lab={lab} />
            ))}
          </div>
        </div>
      )}

      {!sectioned && finish}
    </article>
  );
}

function LabBrief({ lesson, lab, labState }: { lesson: LessonData; lab: LessonLabView; labState: LessonLabState }) {
  const spec = labState.lab.spec;
  const objectives = (lesson.labObjectives ?? "")
    .split("\n")
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean);
  const doneCount = lab.required.filter((index) => lab.progress[index]).length;

  return (
    <div className="mt-6 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 text-[0.625rem] font-semibold tracking-widest">
        <span className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-emerald-700 dark:text-emerald-300">HANDS-ON LAB</span>
        <span className="rounded-md border border-border px-2.5 py-1 text-muted">{spec.level}</span>
        <span className="rounded-md border border-border px-2.5 py-1 text-muted">~{spec.minutes} MIN</span>
      </div>
      <h2 className="mt-3 text-lg font-semibold">{spec.title}</h2>
      <p className="mt-2 text-sm leading-6 text-muted">{spec.scenario}</p>
      {objectives.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold">Objectives</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-foreground/85">
            {objectives.map((objective, index) => (
              <li key={index}>{objective}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          {doneCount}/{lab.required.length} lab tasks done
          {lab.required.length < lab.tasks.length ? ` (this lesson needs tasks ${lab.required.map((index) => index + 1).join(", ")})` : ""}
        </span>
        {labState.verified && (
          <span className="font-semibold text-emerald-600 dark:text-emerald-300">
            ✓ Lab verified by the server{labState.mode === "student" ? " and saved to your account" : ""}
          </span>
        )}
        {!labState.verified && labState.serverCheck === "checking" && <span>Saving and checking with the server…</span>}
        {labState.serverCheck === "failed" && <span className="text-amber-600 dark:text-amber-300">Could not reach the server — your work is kept in this browser.</span>}
      </div>
      {/* The network diagram lives here with the lab brief, closed until the student opens it; the lab pane is only the terminal. */}
      <details className="group mt-4 rounded-xl border border-border bg-surface">
        <summary className="flex cursor-pointer select-none items-center justify-between gap-3 px-4 py-2.5 text-xs font-semibold [&::-webkit-details-marker]:hidden">
          <span>Network diagram</span>
          <span aria-hidden className="text-muted transition group-open:rotate-180">
            ▾
          </span>
        </summary>
        <TopologyDiagram lab={labState.lab} className="border-t border-border px-2 pb-2" />
      </details>
    </div>
  );
}

function LabLesson(props: Props & { spec: LabSpec; answers: AnswerState; activity: Activity | null }) {
  const { lesson, spec, mode, activity } = props;
  const required = useMemo(() => parseLabTasks(lesson.labTasks, spec.tasks.length), [lesson.labTasks, spec.tasks.length]);
  const serverSaved = useMemo(() => (activity?.lab ? { snapshot: activity.lab.snapshot, savedAt: activity.lab.savedAt } : null), [activity]);
  const [pane, setPane] = useState<"lesson" | "lab">("lesson");
  // The lesson reads like normal course material; the lab only opens (on the right, or as its
  // own tab on small screens) when the student presses Open lab.
  const [labOpen, setLabOpen] = useState(false);
  const { onLabOpenChange } = props;
  const openLab = () => {
    setLabOpen(true);
    setPane("lab");
    onLabOpenChange?.(true);
  };
  const closeLab = () => {
    setLabOpen(false);
    setPane("lesson");
    onLabOpenChange?.(false);
  };
  // Leaving the lesson (or its lab) puts the page back to the normal layout.
  useEffect(() => () => onLabOpenChange?.(false), [onLabOpenChange]);
  const [flagRequest, setFlagRequest] = useState(0);
  const progressRef = useRef<LessonProgress>({ done: 0, total: 0 });
  // Questions still to answer: the lab's "finish lab" command waits for them.
  const unanswered = questionIdsOf(lesson.sections ?? []).filter((id) => !props.answers.correct.includes(id)).length;
  const labState = useLessonLab({
    lessonId: lesson.id,
    spec,
    required,
    mode,
    serverSaved,
    serverCompleted: !!activity?.lab?.completedAt,
    onFlagAccepted: () => props.onLabFlagAccepted?.(progressRef.current),
    onShowFlagBox: () => {
      setPane("lesson");
      setFlagRequest((value) => value + 1);
    },
    unanswered,
  });
  const last = spec.tasks.length - 1;
  const view: LessonLabView = {
    tasks: spec.tasks,
    progress: labState.progress,
    required,
    started: labState.started,
    // The tests left to run once the last task's network is ready (shown under that task).
    proofs: labState.started && !labState.progress[last] ? labState.lab.proofsToRun() : [],
    open: labOpen,
    openLab,
  };
  const doneCount = labState.progress.filter(Boolean).length;

  // Fit the lab terminal to the window: everything else in the lab panel (console header, device
  // tabs, buttons, notices) keeps its size, and the terminal gets what's left below the sticky bars,
  // so the prompt never ends up below the bottom of the screen.
  const panelRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !labOpen) return;
    const fit = () => {
      const screen = panel.querySelector<HTMLElement>("[data-lab-screen]");
      if (!screen || !panel.offsetHeight) return;
      const chrome = panel.offsetHeight - screen.offsetHeight;
      const style = getComputedStyle(panel);
      const tabs = tabsRef.current;
      const top =
        style.position === "sticky"
          ? parseFloat(style.top) || 0
          : tabs && tabs.offsetHeight
            ? (parseFloat(getComputedStyle(tabs).top) || 0) + tabs.offsetHeight + 20
            : 0;
      const size = Math.round(Math.max(192, Math.min(560, window.innerHeight - top - 16 - chrome)));
      if (panel.style.getPropertyValue("--lab-screen") !== `${size}px`) panel.style.setProperty("--lab-screen", `${size}px`);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(panel);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [labOpen, pane]);

  return (
    <div>
      {/* Lab closed: one line at the top of the lesson to open it. It scrolls away with the page like
          any other part of the lesson, instead of floating over the content. */}
      {!labOpen && (
        <div className="mb-5 flex items-center gap-3 rounded-lg border border-border bg-surface px-5 py-3">
          <span className="min-w-0 flex-1 truncate text-xs text-muted">
            <span className="font-semibold text-foreground">Hands-on lab</span> · {spec.title}
            {doneCount > 0 && ` · ${doneCount}/${spec.tasks.length} tasks`}
          </span>
          <button type="button" onClick={openLab} className="shrink-0 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90">
            Open lab →
          </button>
        </div>
      )}

      {/* Small screens, lab open: switch between reading and the simulator. Both stay mounted. */}
      <div ref={tabsRef} className={`sticky top-[var(--learn-bar,0px)] z-20 -mx-5 mb-5 gap-2 border-b border-border bg-background/90 px-5 py-3 backdrop-blur xl:hidden ${labOpen ? "flex" : "hidden"}`} role="tablist">
        {(["lesson", "lab"] as const).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={pane === item}
            onClick={() => setPane(item)}
            className={`flex-1 rounded-md px-4 py-2 text-xs font-semibold transition ${
              pane === item ? "bg-primary text-primary-foreground" : "border border-border text-muted"
            }`}
          >
            {item === "lesson" ? "Lesson" : `Lab · ${labState.progress.filter(Boolean).length}/${spec.tasks.length}`}
          </button>
        ))}
      </div>

      <div className={`grid grid-cols-1 gap-8 ${labOpen ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" : ""}`}>
        <div className={`min-w-0 ${labOpen && pane !== "lesson" ? "hidden xl:block" : "block"}`}>
          <Reading {...props} lab={view} labState={labState} flagRequest={flagRequest} progressRef={progressRef} />
        </div>
        {/* Kept mounted while closed, so the consoles keep their history. */}
        <div
          ref={panelRef}
          className={`min-w-0 ${labOpen ? (pane === "lab" ? "block" : "hidden xl:block") : "hidden"} xl:sticky xl:top-[calc(var(--learn-bar,0px)+1rem)] xl:self-start`}
        >
          <div className="mb-3 hidden justify-end xl:flex">
            <button type="button" onClick={closeLab} className="rounded-md border border-border px-3 py-1.5 text-xs text-muted transition hover:border-foreground/40 hover:text-foreground">
              Close lab ✕
            </button>
          </div>
          <LessonLabPanel state={labState} />
        </div>
      </div>
    </div>
  );
}

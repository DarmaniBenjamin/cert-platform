"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { QuestionText } from "@/components/learning/question-text";
import { ExamLab, type ExamLabView } from "@/components/learning/exam-lab";
import type { Lab, LabSnapshot } from "@/lib/netsim/lab";
import { readStored, writeStored } from "@/components/learning/lesson-store";
import { saveStatusText, type SaveStatus } from "@/components/labs/lab-save";
import { GlossaryText } from "@/components/ui/glossary-term";
import { ChoiceReview, type ReviewChoice } from "@/components/learning/choice-review";
import { ExamAnswers } from "@/components/learning/exam-answers";
import { isComplete, type PresentedQuestion } from "@/lib/assessments/kinds";
import { ExamVerdict } from "@/components/learning/exam-verdict";
import { MAX_STRIKES, ProctorCheckIn, ProctorPause, ProctorReport, enterFullscreen, fullscreenSupported, isFullscreen, leaveFullscreen, type PauseReason } from "@/components/learning/exam-proctor";
import type { Verdict } from "@/lib/assessments/verdict";

/** Every format (one answer, choose several, put in order, match): see lib/assessments/kinds.ts. */
type Question = PresentedQuestion;

type Meta = {
  id: string;
  title: string;
  description: string | null;
  passingScore: number;
  questionCount: number;
  timeLimitMinutes: number | null;
  domainWeights: Record<string, number> | null;
  /** Simulations each sitting includes. */
  labCount: number;
  /** "real": the exam simulator, one way only like the real exam. */
  mode: "practice" | "real";
};

type Session = {
  id: string;
  questions: Question[];
  answers: Record<string, string>;
  flagged: string[];
  labs: ExamLabView[];
  labState: Record<string, LabSnapshot>;
  /** Exam simulator: the furthest item reached. Everything before it is locked. */
  reached: number;
  /** Exam simulator: times the student has left the exam. */
  strikes?: number;
  startedAt: string;
  expiresAt: string | null;
  serverNow: string;
};

type PastSitting = { id: string; submittedAt: string; minutes: number | null; score: number | null; passed: boolean | null; flagged: number };

type Result = {
  /** Set when reviewing an earlier sitting from the history. */
  submittedAt?: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  passingScore: number;
  passed: boolean;
  flagged: string[];
  timeTakenSeconds: number;
  /** Exam simulator only: when to book and what to work on. */
  verdict?: Verdict | null;
  proctor?: { strikes: number; endedByProctor: boolean } | null;
  domainScores: { code: string; correct: number; total: number }[];
  results: {
    questionId: string;
    question: string;
    domain: string | null;
    selectedOptionText: string | null;
    correctOptionText: string;
    isCorrect: boolean;
    explanation: string;
    /** Every option with why it is right or wrong (empty for questions without reasons). */
    choices?: ReviewChoice[];
  }[];
  labResults?: { labId: string; title: string; domain: string; tasks: { title: string; detail: string; passed: boolean; review?: TaskReview }[] }[];
};

/** The review of a lab task that wasn't completed (see lib/assessments/exam-labs.ts). */
type TaskReview = {
  explain: string;
  answer: { device: string; lines: [string, string][] }[];
  yours: { device: string; prompt: string; command: string; output: string[] }[];
};

const LETTERS = "ABCDEFGH";

const TERMINAL =
  "mt-2 overflow-x-auto rounded-md border border-border bg-[#0b1210] px-3 py-2.5 font-mono text-[0.75rem] leading-5 text-emerald-50 sm:text-[0.8125rem]";

/** Why a lab task wasn't done: the explanation, what the student's network showed, and a model answer. */
function LabTaskReview({ review }: { review: TaskReview }) {
  return (
    <div className="mt-3 space-y-3">
      <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-3">
        <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">What was needed</p>
        <p className="mt-1 leading-7 text-foreground">
          <GlossaryText text={review.explain} />
        </p>
      </div>
      {review.yours.length > 0 && (
        <details className="group rounded-md border border-border px-4 py-2.5">
          <summary className="cursor-pointer select-none text-sm font-medium">What your network showed when you submitted</summary>
          {review.yours.map((item, index) => (
            <pre key={index} className={TERMINAL}>
              <span className="text-emerald-400">{item.prompt} </span>
              {item.command}
              {"\n"}
              {item.output.length ? item.output.join("\n") : "(no output)"}
            </pre>
          ))}
        </details>
      )}
      <details className="rounded-md border border-border px-4 py-2.5">
        <summary className="cursor-pointer select-none text-sm font-medium">Model answer</summary>
        {review.answer.map((block, index) => (
          <pre key={index} className={TERMINAL}>
            {block.lines.map(([prompt, command], line) => (
              <span key={line} className="block">
                {prompt ? <span className="text-emerald-400">{prompt}</span> : <span className="italic text-white/50">! </span>}
                {prompt ? " " : ""}
                {command}
              </span>
            ))}
          </pre>
        ))}
      </details>
    </div>
  );
}

/**
 * This browser's copy of an exam in progress, written on every change. If the connection
 * drops, the answers and lab work are still here; `synced` says whether the account has them.
 */
type LocalExam = { answers: Record<string, string>; flagged: string[]; labState: Record<string, LabSnapshot>; index: number; reached: number; synced: boolean };
const examKey = (sessionId: string) => `passpath-exam:${sessionId}`;

function readLocalExam(sessionId: string): LocalExam | null {
  try {
    const value = JSON.parse(readStored(examKey(sessionId)) ?? "null");
    if (!value || typeof value.answers !== "object" || !Array.isArray(value.flagged) || typeof value.labState !== "object") return null;
    return { answers: value.answers, flagged: value.flagged, labState: value.labState, index: Number(value.index) || 0, reached: Number(value.reached) || 0, synced: !!value.synced };
  } catch {
    return null;
  }
}

function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

function duration(seconds: number) {
  if (seconds < 60) return "under a minute";
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function ExamRunner({ slug, assessmentId }: { slug: string; assessmentId: string }) {
  const endpoint = `/api/courses/${slug}/assessments/${assessmentId}`;
  const [meta, setMeta] = useState<Meta | null>(null);
  const [domains, setDomains] = useState<Record<string, string>>({});
  const [session, setSession] = useState<Session | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  // Exam labs: the saved configuration of each lab, and the live labs opened in this sitting.
  const [labWork, setLabWork] = useState<Record<string, LabSnapshot>>({});
  const [liveLabs, setLiveLabs] = useState(() => new Map<string, Lab>());
  const [index, setIndex] = useState(0);
  // Exam simulator: the furthest item reached; nothing before it can be opened again.
  const [reached, setReached] = useState(0);
  const [confirm, setConfirm] = useState<null | "lab" | "finish" | "end">(null);
  const [needAnswer, setNeedAnswer] = useState(false);
  // Exam simulator proctoring: the check-in, the pause screen and the strikes so far.
  const [checkIn, setCheckIn] = useState<boolean[] | null>(null);
  const [paused, setPaused] = useState<{ reason: PauseReason; ending: boolean } | null>(null);
  const [strikes, setStrikes] = useState(0);
  const strikesRef = useRef(0);
  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = !!paused;
  }, [paused]);
  const [view, setView] = useState<"intro" | "exam" | "review" | "result">("intro");
  const [result, setResult] = useState<Result | null>(null);
  const [filter, setFilter] = useState<"all" | "wrong" | "flagged">("all");
  // Earlier sittings of this exam, and whether the result on screen is one of them.
  const [history, setHistory] = useState<PastSitting[]>([]);
  const [pastReview, setPastReview] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  /** Server clock minus this browser's clock, so a wrong computer clock can't change the time left. */
  const [skew, setSkew] = useState(0);
  const dirty = useRef(false);
  const submitting = useRef(false);
  // Live save: changes counts edits, so a save only clears `dirty` if nothing changed while it was sent.
  const changes = useRef(0);
  const saving = useRef(false);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveAgain = useRef<() => void>(() => undefined);
  const [saveState, setSaveState] = useState<SaveStatus>("idle");
  // An exam already in progress opens straight back where the student was.
  const [autoResume, setAutoResume] = useState(false);
  const state = useRef({ answers, flagged, session, labWork, reached, strikes });
  useEffect(() => {
    state.current = { answers, flagged, session, labWork, reached, strikes };
  }, [answers, flagged, session, labWork, reached, strikes]);
  const indexRef = useRef(0);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  const begin = useCallback((data: Session, resume: boolean, labsFirst = false) => {
    setSkew(new Date(data.serverNow).getTime() - Date.now());
    setSession(data);
    setAnswers(data.answers);
    setFlagged(data.flagged);
    setLabWork(data.labState ?? {});
    setLiveLabs(new Map());
    const itemTotal = data.questions.length + data.labs.length;
    // This browser's copy: where the student was, and any answers the account never received
    // (the connection dropped or the browser closed before they were sent).
    const local = resume ? readLocalExam(data.id) : null;
    const serverReached = data.reached ?? 0;
    setReached(serverReached);
    strikesRef.current = data.strikes ?? 0;
    setStrikes(data.strikes ?? 0);
    if (local && !local.synced) {
      setAnswers(local.answers);
      setFlagged(local.flagged);
      setLabWork(local.labState);
      dirty.current = true;
      changes.current += 1;
      if (local.reached > serverReached && local.reached < itemTotal) setReached(local.reached);
    }
    if (local && local.index >= serverReached && local.index < itemTotal) setIndex(local.index);
    else if (serverReached > 0) setIndex(serverReached);
    else if (resume && !labsFirst) {
      const firstOpen = data.questions.findIndex((q) => !isComplete(q, data.answers[q.id]));
      setIndex(firstOpen < 0 ? 0 : firstOpen);
    } else setIndex(0);
    setView("exam");
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "history" }) });
      if (!response.ok) return;
      const data = await response.json();
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch {
      // No history is fine: the list just doesn't show.
    }
  }, [endpoint]);

  useEffect(() => {
    let active = true;
    fetch(endpoint)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load the exam.");
        return data;
      })
      .then((data) => {
        if (!active) return;
        setMeta(data.assessment);
        setDomains(data.domains ?? {});
        void loadHistory();
        if (data.session) {
          setSkew(new Date(data.session.serverNow).getTime() - Date.now());
          setSession(data.session);
          setAutoResume(true);
        }
      })
      .catch((err) => active && setError(err instanceof Error ? err.message : "Unable to load the exam."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [endpoint, loadHistory]);

  async function openPast(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "review", sessionId: id }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to open that exam.");
      setResult(data.result as Result);
      setFilter("all");
      setPastReview(true);
      setView("result");
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open that exam.");
    } finally {
      setBusy(false);
    }
  }

  const send = useCallback(
    async (action: "start" | "save" | "submit", keepalive = false) => {
      const { answers: a, flagged: f, session: s, labWork: l, reached: r, strikes: k } = state.current;
      const body = JSON.stringify(action === "start" ? { action } : { action, sessionId: s?.id, answers: a, flagged: f, labState: l, reached: r, strikes: k });
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          // Requests that may finish after the page closes are limited to 64 KB.
          keepalive: keepalive && body.length < 60_000,
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, status: response.status, data };
      } catch {
        // No connection.
        return { ok: false, status: 0, data: {} as Record<string, unknown> };
      }
    },
    [endpoint]
  );

  /** Send the answers and lab work to the account; on a lost connection, keep trying. */
  const saveNow = useCallback(
    async (keepalive = false) => {
      if (!dirty.current || saving.current || submitting.current) return;
      const sent = changes.current;
      saving.current = true;
      setSaveState("saving");
      const { ok, status } = await send("save", keepalive);
      saving.current = false;
      if (ok) {
        if (changes.current !== sent) return saveAgain.current();
        dirty.current = false;
        setSaveState("saved");
        const { answers: a, flagged: f, session: s, labWork: l, reached: r } = state.current;
        if (s) writeStored(examKey(s.id), JSON.stringify({ answers: a, flagged: f, labState: l, index: indexRef.current, reached: r, synced: true }));
        return;
      }
      // No connection or a server hiccup: the work stays in this browser; try again shortly.
      if (status === 0 || status >= 500 || status === 429) {
        setSaveState("offline");
        if (retry.current) clearTimeout(retry.current);
        retry.current = setTimeout(() => saveAgain.current(), 8000);
      } else setSaveState("idle");
    },
    [send]
  );
  useEffect(() => {
    saveAgain.current = () => void saveNow();
  }, [saveNow]);

  async function start() {
    // Full screen has to start from the click itself, before anything is awaited.
    if (meta?.mode === "real") enterFullscreen();
    setBusy(true);
    setError("");
    const { ok, data } = await send("start");
    setBusy(false);
    if (!ok) return setError(data.error || "Unable to start the exam.");
    begin(data.session as Session, !!session, meta?.mode === "real");
    // The simulator runs full screen: a resumed sitting (no click to go full screen from) asks first.
    if (meta?.mode === "real" && fullscreenSupported() && !isFullscreen()) setPaused({ reason: "resume", ending: false });
  }

  // Coming back to an exam in progress (after a closed tab, a lost connection or on another
  // device) opens it again at the same place, with the clock still running.
  useEffect(() => {
    if (!autoResume) return;
    const timer = setTimeout(() => {
      setAutoResume(false);
      void start();
    }, 0);
    return () => clearTimeout(timer);
  });

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    const { ok, data } = await send("submit");
    setBusy(false);
    if (!ok) {
      submitting.current = false;
      if (data.submitted) window.location.reload();
      return setError(data.error || "Unable to submit the exam. Check your connection and try again.");
    }
    dirty.current = false;
    setPaused(null);
    leaveFullscreen();
    if (state.current.session) writeStored(examKey(state.current.session.id), null);
    setResult(data.result as Result);
    setPastReview(false);
    void loadHistory();
    // The review opens on the questions that need attention.
    if ((data.result as Result).results.some((r) => !r.isCorrect) || (data.result as Result).labResults?.some((lab) => lab.tasks.some((t) => !t.passed))) setFilter("wrong");
    setView("result");
    window.scrollTo({ top: 0 });
    if ((data.result as Result).passed) playSound("complete");
  }, [send, loadHistory]);

  // Live save: every change goes into this browser at once and to the account a moment later.
  useEffect(() => {
    if (view !== "exam" && view !== "review") return;
    if (session) writeStored(examKey(session.id), JSON.stringify({ answers, flagged, labState: labWork, index, reached, synced: !dirty.current }));
    if (!dirty.current) return;
    const timer = setTimeout(() => void saveNow(), 1000);
    return () => clearTimeout(timer);
  }, [answers, flagged, labWork, index, reached, view, session, saveNow]);
  // Hiding or closing the tab sends unsaved work straight away; a returning connection retries.
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden") void saveNow(true);
    };
    const leaving = () => void saveNow(true);
    const online = () => void saveNow();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leaving);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("online", online);
      if (retry.current) clearTimeout(retry.current);
    };
  }, [saveNow]);

  // The clock.
  const deadline = session?.expiresAt ? new Date(session.expiresAt).getTime() : null;
  const secondsLeft = deadline ? (deadline - (now + skew)) / 1000 : null;
  useEffect(() => {
    if (view !== "exam" && view !== "review") return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      // Time's up: hand the exam in with the answers given so far.
      if (deadline && deadline - (time + skew) <= 0) void submit();
    }, 1000);
    return () => clearInterval(timer);
  }, [view, deadline, skew, submit]);

  // Keyboard: 1–4 or A–D picks an answer, arrows move.
  const questions = useMemo(() => session?.questions ?? [], [session]);
  const labs = useMemo(() => session?.labs ?? [], [session]);
  // Items are the questions, then the labs; the simulator puts the labs first, like the real exam.
  // index counts across both.
  const labsFirst = meta?.mode === "real";
  const labStart = labsFirst ? 0 : questions.length;
  const questionStart = labsFirst ? labs.length : 0;
  const itemCount = questions.length + labs.length;
  const questionAt = useCallback((at: number) => (at >= questionStart ? questions[at - questionStart] : undefined), [questions, questionStart]);
  const current = questionAt(index);
  const currentLab = index >= labStart && index < labStart + labs.length ? labs[index - labStart] : undefined;
  const labNumber = index - labStart + 1;
  const questionNumber = index - questionStart + 1;
  /** Index of the last question before the labs (practice) or the last lab before the questions (simulator). */
  const switchAt = labsFirst ? labs.length - 1 : questions.length - 1;
  const recordLab = useCallback((labId: string, snapshot: LabSnapshot) => {
    dirty.current = true;
    changes.current += 1;
    setLabWork((previous) => ({ ...previous, [labId]: snapshot }));
  }, []);
  const choose = useCallback((questionId: string, optionId: string) => {
    dirty.current = true;
    changes.current += 1;
    setAnswers((previous) => ({ ...previous, [questionId]: optionId }));
    setNeedAnswer(false);
  }, []);
  const toggleFlag = useCallback((questionId: string) => {
    dirty.current = true;
    changes.current += 1;
    setFlagged((previous) => (previous.includes(questionId) ? previous.filter((id) => id !== questionId) : [...previous, questionId]));
  }, []);
  const real = meta?.mode === "real";
  /**
   * Exam simulator: Next moves on for good, like the real exam. A question must be answered first
   * (the real exam won't let you skip one); leaving a lab, and finishing, ask first.
   */
  const advance = useCallback(
    (confirmed = false) => {
      const at = indexRef.current;
      const question = questionAt(at);
      if (question && !isComplete(question, state.current.answers[question.id])) return setNeedAnswer(true);
      if (!confirmed && at >= itemCount - 1) return setConfirm("finish");
      if (!confirmed && !question) return setConfirm("lab");
      setNeedAnswer(false);
      setConfirm(null);
      if (at >= itemCount - 1) return;
      dirty.current = true;
      changes.current += 1;
      setReached((value) => Math.max(value, at + 1));
      setIndex(at + 1);
    },
    [questionAt, itemCount]
  );
  // The proctor: leaving full screen, switching tabs or apps, or clicking outside the window pauses
  // the exam and counts a strike; the third ends it. Copy, paste, right-click and find are off.
  useEffect(() => {
    if (!real || view !== "exam") return;
    let last = 0;
    const strike = (reason: PauseReason) => {
      if (submitting.current || pausedRef.current) return;
      const time = Date.now();
      // Leaving full screen also blurs the window: one exit is one strike.
      if (time - last < 2000) return;
      last = time;
      const next = Math.min(MAX_STRIKES, strikesRef.current + 1);
      strikesRef.current = next;
      state.current.strikes = next;
      setStrikes(next);
      dirty.current = true;
      changes.current += 1;
      pausedRef.current = true;
      setPaused({ reason, ending: next >= MAX_STRIKES });
      if (next >= MAX_STRIKES) void submit();
    };
    const onFullscreen = () => {
      if (fullscreenSupported() && !isFullscreen()) strike("fullscreen");
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") strike("tab");
    };
    // Clicking away to another window or screen. Dragging an answer can also take focus away for a
    // moment (some systems hand the drag to the window manager), so a blur only counts if focus is
    // still gone a moment later and no drag is under way.
    let dragging = false;
    let dragEnded = 0;
    let check: ReturnType<typeof setTimeout> | null = null;
    const onDragStart = () => {
      dragging = true;
    };
    const onDragEnd = () => {
      dragging = false;
      dragEnded = Date.now();
    };
    const confirmAway = () => {
      check = null;
      if (document.hasFocus()) return;
      if (dragging || Date.now() - dragEnded < 1500) {
        check = setTimeout(confirmAway, 1000);
        return;
      }
      strike("focus");
    };
    const onBlur = () => {
      if (check) clearTimeout(check);
      check = setTimeout(confirmAway, 1200);
    };
    const onFocus = () => {
      if (check) clearTimeout(check);
      check = null;
    };
    const block = (event: Event) => {
      // Typing in the lab terminal still works; only the clipboard and the right-click menu are off.
      event.preventDefault();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && ["f", "p", "s", "u", "g"].includes(event.key.toLowerCase())) event.preventDefault();
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (submitting.current) return;
      event.preventDefault();
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("dragstart", onDragStart, true);
    document.addEventListener("dragend", onDragEnd, true);
    document.addEventListener("drop", onDragEnd, true);
    for (const type of ["copy", "cut", "paste", "contextmenu"]) document.addEventListener(type, block, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("dragstart", onDragStart, true);
      document.removeEventListener("dragend", onDragEnd, true);
      document.removeEventListener("drop", onDragEnd, true);
      if (check) clearTimeout(check);
      for (const type of ["copy", "cut", "paste", "contextmenu"]) document.removeEventListener(type, block, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [real, view, submit]);
  // Keep the screen awake for the whole exam, so a screen saver or display sleep doesn't kick in
  // mid-question (and, in the simulator, isn't counted as leaving). The browser drops the lock
  // whenever the tab is hidden, so it's taken again each time the exam is visible.
  useEffect(() => {
    if (view !== "exam") return;
    type Lock = { release: () => Promise<void> };
    const api = (window.navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<Lock> } }).wakeLock;
    if (!api) return;
    let lock: Lock | null = null;
    let stopped = false;
    const take = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const next = await api.request("screen");
        if (stopped) void next.release();
        else lock = next;
      } catch {
        // Not allowed here (battery saver, an older browser): the exam carries on without it.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void take();
    };
    void take();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [view]);

  const resumeExam = () => {
    enterFullscreen();
    pausedRef.current = false;
    setPaused(null);
  };

  useEffect(() => {
    if (view !== "exam" || !current) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(event.target.tagName)) return;
      const key = event.key.toUpperCase();
      const pick = /^[1-8]$/.test(key) ? Number(key) - 1 : LETTERS.indexOf(key);
      // Letter and number keys answer single-answer questions only.
      if (pick >= 0 && key.length === 1 && current.kind === "single" && current.options[pick]) choose(current.id, current.options[pick].id);
      else if (real) {
        // One way only: Enter or → moves on (after an answer); there is no going back.
        if ((event.key === "ArrowRight" || event.key === "Enter") && !confirm && !paused) advance();
      } else if (event.key === "ArrowRight") setIndex((i) => Math.min(itemCount - 1, i + 1));
      else if (event.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, current, itemCount, choose, real, advance, confirm, paused]);

  // Exam mode covers the whole window: the page behind it must not scroll.
  const examMode = view === "exam" || view === "review";
  const [panel, setPanel] = useState(false);
  const scroller = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!examMode) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [examMode]);
  // Every question starts at the top.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [index, view]);

  if (loading) return <p className="py-24 text-center text-sm text-muted">Loading the exam…</p>;
  if (!meta) return <p className="py-24 text-center text-sm text-red-500">{error || "Unable to load the exam."}</p>;

  const answered = questions.filter((q) => isComplete(q, answers[q.id])).length;
  const unanswered = questions.length - answered;
  const labsTouched = labs.filter((lab) => labWork[lab.id]).length;
  const lowTime = secondsLeft !== null && secondsLeft < 300;

  /* ---------- intro ---------- */
  if (view === "intro") {
    const weights = meta.domainWeights ?? {};
    const weightTotal = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
    const resumeLeft = session?.expiresAt ? (new Date(session.expiresAt).getTime() - (now + skew)) / 1000 : null;
    return (
      <div className="mx-auto max-w-3xl">
        <Link href={`/courses/${slug}/assessments`} className="text-sm text-muted hover:text-primary">
          ← All assessments
        </Link>
        <p className="kicker mt-8">{meta.mode === "real" ? "Exam simulator" : "Mock exam"}</p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">{meta.title}</h1>
        {meta.description && <p className="mt-4 max-w-2xl text-[0.9375rem] leading-7 text-muted">{meta.description}</p>}

        <dl className="mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-border bg-border">
          {[
            [
              real ? "Items" : "Questions",
              real && meta.labCount > 1
                ? `${meta.questionCount}: ${meta.labCount - 1} or ${meta.labCount} labs, then questions`
                : meta.labCount
                  ? `${meta.questionCount} + ${meta.labCount} ${meta.labCount === 1 ? "lab" : "labs"}`
                  : String(meta.questionCount),
            ],
            ["Time", meta.timeLimitMinutes ? `${meta.timeLimitMinutes} min` : "Untimed"],
            ["Pass mark", `${meta.passingScore}%`],
          ].map(([label, value]) => (
            <div key={label} className="bg-surface px-5 py-4">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 font-display text-2xl">{value}</dd>
            </div>
          ))}
        </dl>

        {Object.keys(weights).length > 0 && (
          <section className="mt-8">
            <h2 className="text-sm font-semibold">What it covers</h2>
            <ul className="mt-3 space-y-2">
              {Object.entries(weights).map(([code, weight]) => (
                <li key={code} className="flex items-center gap-3 text-sm">
                  <span className="w-10 shrink-0 font-mono text-xs text-muted">{code}</span>
                  <span className="min-w-0 flex-1 truncate">{domains[code] ?? code}</span>
                  <span className="w-24 shrink-0">
                    <span className="block h-1.5 overflow-hidden rounded-sm bg-surface-secondary">
                      <span className="block h-full bg-emerald-500" style={{ width: `${(weight / weightTotal) * 100}%` }} />
                    </span>
                  </span>
                  <span className="w-10 shrink-0 text-right font-mono text-xs text-muted">{Math.round((weight / weightTotal) * 100)}%</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8 rounded-md border border-border bg-surface p-5 text-sm leading-7 text-muted">
          <p className="font-semibold text-foreground">Before you start</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Every sitting draws a new set of questions, spread across the exam topics like the real exam.</li>
            {meta.labCount > 0 && (
              <li>
                {real && meta.labCount > 1
                  ? `The labs come first, like the real exam: ${meta.labCount - 1} or ${meta.labCount} of them, then the questions until you reach item ${meta.questionCount}. The clock is already running in the labs, so give each one about 10 to 12 minutes and move on.`
                  : `${meta.labCount === 1 ? "There is 1 lab" : `There are ${meta.labCount} labs`} at the end.`}{" "}
                Labs are simulations where you configure devices in the terminal. Each task in a lab is worth one mark, there are no hints, and labs are only checked when you submit.
              </li>
            )}
            {meta.timeLimitMinutes && <li>The clock starts when you press Start and keeps running if you leave the page. When it reaches zero, the exam is submitted for you.</li>}
            {meta.mode === "real" ? (
              <>
                <li className="font-medium text-foreground">Like the real CCNA, there is no going back. Once you press Next, that answer is final, and you can&apos;t skip a question without answering it.</li>
                <li>There are no flags and no review screen. Take your time on each question before you move on.</li>
                <li>It runs like an online proctored exam: full screen, with copy, paste and right-click turned off. Leaving full screen, switching tabs or apps, or clicking outside the window pauses the exam; the third time ends it.</li>
                <li>Your screen stays on for the whole exam, so a screen saver or sleep timer won&apos;t interrupt it. Your computer&apos;s settings aren&apos;t changed: they work again as soon as the exam ends.</li>
                <li>At the end you get a pass or fail, and an honest answer to &quot;should I book?&quot;: when to book the real exam, or when you&apos;ll be ready, and what to work on until then.</li>
              </>
            ) : (
              <>
                <li>Move between questions freely and flag any you want to come back to. Your answers are saved as you go.</li>
                <li>You see your score, your result for each topic and every explanation at the end.</li>
              </>
            )}
          </ul>
        </section>

        {error && <p className="mt-5 rounded-md bg-red-500/10 p-4 text-sm text-red-500">{error}</p>}
        {checkIn && (
          <ProctorCheckIn
            checked={checkIn}
            busy={busy}
            onCheck={(i) => setCheckIn((list) => (list ? list.map((value, index) => (index === i ? !value : value)) : list))}
            onCancel={() => setCheckIn(null)}
            onLaunch={() => {
              setCheckIn(null);
              void start();
            }}
          />
        )}
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => (meta.mode === "real" && !session ? setCheckIn([false, false, false, false]) : start())}
            disabled={busy}
            className="rounded-md bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground shadow-[3px_3px_0_0_rgba(4,120,87,0.3)] transition hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "Starting…" : session ? "Resume exam" : "Start exam"}
          </button>
          {session && resumeLeft !== null && (
            <span className="text-sm text-muted">
              You have an exam in progress · {clock(resumeLeft)} left
            </span>
          )}
        </div>
        {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

        {history.length > 0 && (
          <section className="mt-12">
            <h2 className="text-lg font-semibold">Your past sittings</h2>
            <p className="mt-1 text-sm text-muted">Open any of them to see your score and every question again, with the ones you got wrong and the ones you flagged one click away.</p>
            <ul className="mt-4 divide-y divide-border rounded-md border border-border bg-surface">
              {history.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                  <span className="min-w-36 text-muted">
                    {new Date(item.submittedAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} ·{" "}
                    {new Date(item.submittedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                  </span>
                  <span className={`font-mono font-semibold ${item.passed ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                    {item.score ?? "–"}% {item.passed === null ? "" : item.passed ? "pass" : "fail"}
                  </span>
                  {item.minutes !== null && <span className="text-xs text-muted">{item.minutes} min</span>}
                  {item.flagged > 0 && <span className="text-xs text-amber-600 dark:text-amber-400">⚑ {item.flagged} flagged</span>}
                  <button
                    type="button"
                    onClick={() => void openPast(item.id)}
                    disabled={busy}
                    className="ml-auto rounded-md border border-border px-3 py-1.5 text-xs font-semibold transition hover:border-emerald-500/60 disabled:opacity-50"
                  >
                    Review
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  /* ---------- result ---------- */
  if (view === "result" && result) {
    const shown = result.results.filter((item) => (filter === "wrong" ? !item.isCorrect : filter === "flagged" ? result.flagged.includes(item.questionId) : true));
    return (
      <div className="mx-auto max-w-4xl">
        {pastReview ? (
          <button type="button" onClick={() => setView("intro")} className="text-sm text-muted hover:text-primary">
            ← Back to the exam page
          </button>
        ) : (
          <Link href={`/courses/${slug}/assessments`} className="text-sm text-muted hover:text-primary">
            ← All assessments
          </Link>
        )}
        <section className="mt-8 grid gap-8 border-b border-border pb-10 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="pop-in flex h-40 w-40 flex-col items-center justify-center rounded-full border-4 border-current text-center" style={{ color: result.passed ? "rgb(16 185 129)" : "rgb(217 119 6)" }}>
            <span className="font-display text-5xl text-foreground">{result.score}%</span>
            <span className="mt-1 text-xs font-semibold uppercase tracking-widest">{result.passed ? (result.verdict ? "Pass" : "Passed") : result.verdict ? "Fail" : "Not yet"}</span>
          </div>
          <div>
            <p className="kicker">
              {meta.mode === "real" ? "Exam simulator result" : "Mock exam result"}
              {pastReview && result.submittedAt ? ` · ${new Date(result.submittedAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}
            </p>
            <h1 className="mt-3 text-3xl font-semibold">{meta.title}</h1>
            <p className="mt-3 text-sm leading-7 text-muted">
              {result.correctCount} of {result.totalQuestions} {result.labResults?.length ? "marks" : "correct"} · pass mark {result.passingScore}% · finished in {duration(result.timeTakenSeconds)}.{" "}
              {result.verdict
                ? ""
                : result.passed
                  ? "That's a pass. Keep sitting new mock exams until you pass them comfortably."
                  : "Look at the topics below: the lowest bars show what to go back to before your next attempt."}
            </p>
          </div>
        </section>

        {result.proctor && <ProctorReport strikes={result.proctor.strikes} endedByProctor={result.proctor.endedByProctor} />}
        {result.verdict && <ExamVerdict verdict={result.verdict} />}

        <section className="mt-10">
          <h2 className="text-xl font-semibold">By exam topic</h2>
          <ul className="mt-5 space-y-4">
            {result.domainScores.map((d) => {
              const pct = d.total ? Math.round((d.correct / d.total) * 100) : 0;
              return (
                <li key={d.code}>
                  <div className="flex items-baseline justify-between gap-4 text-sm">
                    <span>
                      <span className="mr-2 font-mono text-xs text-muted">{d.code}</span>
                      {domains[d.code] ?? d.code}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted">
                      {d.correct}/{d.total} · {pct}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-sm bg-surface-secondary">
                    <div className={`grow-bar h-full ${pct >= result.passingScore ? "bg-emerald-500" : pct >= 60 ? "bg-amber-500" : "bg-red-500"}`} style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {!!result.labResults?.length && (
          <section className="mt-12">
            <h2 className="text-xl font-semibold">Labs</h2>
            <div className="mt-5 space-y-4">
              {result.labResults.map((lab, labIndex) => {
                const done = lab.tasks.filter((task) => task.passed).length;
                return (
                  <article key={lab.labId} className="rounded-md border border-border bg-surface p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-muted">
                        Lab {labIndex + 1} · {domains[lab.domain] ?? lab.domain}
                      </p>
                      <span className={`text-xs font-semibold ${done === lab.tasks.length ? "text-emerald-600 dark:text-emerald-400" : done ? "text-amber-600 dark:text-amber-400" : "text-red-500"}`}>
                        {done}/{lab.tasks.length} tasks
                      </span>
                    </div>
                    <h3 className="mt-2 text-[0.9375rem] font-semibold">{lab.title.replace(/^Exam lab: /, "")}</h3>
                    <ul className="mt-3 divide-y divide-border">
                      {lab.tasks
                        .filter((task) => filter !== "wrong" || !task.passed)
                        .map((task) => (
                          <li key={task.title} className="flex items-start gap-3 py-2.5 text-sm">
                            <span aria-hidden className={`mt-0.5 font-semibold ${task.passed ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}`}>
                              {task.passed ? "✓" : "✗"}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="font-medium">
                                <GlossaryText text={task.title} />
                              </span>
                              <span className="sr-only">{task.passed ? " (done)" : " (not done)"}</span>
                              <span className="mt-0.5 block text-muted">
                                <GlossaryText text={task.detail} />
                              </span>
                              {!task.passed && task.review && <LabTaskReview review={task.review} />}
                            </span>
                          </li>
                        ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <section className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-xl font-semibold">Answer review</h2>
            <div className="flex gap-1 rounded-md border border-border p-1 text-xs">
              {([
                ["all", `All ${result.results.length}`],
                ["wrong", `Incorrect ${result.results.filter((r) => !r.isCorrect).length}`],
                ["flagged", `Flagged ${result.flagged.length}`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded px-3 py-1.5 font-medium transition ${filter === key ? "bg-foreground text-background" : "text-muted hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {/* Jump straight to the questions that need another look: the ones you got wrong and the ones you flagged. */}
          {result.results.some((item) => !item.isCorrect || result.flagged.includes(item.questionId)) && (
            <div className="mt-4 rounded-md border border-border bg-surface/60 p-3">
              <p className="text-xs text-muted">
                Jump to: <span className="text-red-500">✗ incorrect</span> · <span className="text-amber-600 dark:text-amber-400">⚑ flagged</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.results.map((item, i) => {
                  const wrong = !item.isCorrect;
                  const flag = result.flagged.includes(item.questionId);
                  if (!wrong && !flag) return null;
                  return (
                    <button
                      key={item.questionId}
                      type="button"
                      onClick={() => {
                        if (!shown.includes(item)) setFilter("all");
                        requestAnimationFrame(() => document.getElementById(`review-${item.questionId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
                      }}
                      aria-label={`Question ${i + 1}${wrong ? ", incorrect" : ""}${flag ? ", flagged" : ""}`}
                      className={`inline-flex h-8 min-w-10 items-center justify-center gap-0.5 rounded border px-2 font-mono text-xs transition hover:-translate-y-0.5 ${
                        wrong ? "border-red-400/60 bg-red-500/10 text-red-600 dark:text-red-400" : "border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {i + 1}
                      {flag && <span aria-hidden>⚑</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="mt-5 space-y-4">
            {shown.map((item) => (
              <article id={`review-${item.questionId}`} key={item.questionId} className="scroll-mt-24 rounded-md border border-border bg-surface p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-muted">
                    Question {result.results.indexOf(item) + 1}
                    {item.domain && ` · ${domains[item.domain] ?? item.domain}`}
                    {result.flagged.includes(item.questionId) && <span className="ml-2 normal-case text-amber-600 dark:text-amber-400">⚑ Flagged</span>}
                  </p>
                  <span className={`text-xs font-semibold ${item.isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}`}>
                    {item.isCorrect ? "Correct" : item.selectedOptionText ? "Incorrect" : "Not answered"}
                  </span>
                </div>
                <QuestionText text={item.question} className="mt-3 text-[0.9375rem] font-medium leading-7" />
                {item.choices?.length ? (
                  <ChoiceReview choices={item.choices} explanation={item.explanation} />
                ) : (
                  <>
                    {!item.isCorrect && item.selectedOptionText && (
                      <p className="mt-3 text-sm text-red-500">
                        <span className="text-muted">Your answer:</span> {item.selectedOptionText}
                      </p>
                    )}
                    <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
                      <span className="text-muted">Correct answer:</span> {item.correctOptionText}
                    </p>
                    <p className="mt-3 border-t border-border pt-3 text-sm leading-7 text-muted">
                      <GlossaryText text={item.explanation} />
                    </p>
                  </>
                )}
              </article>
            ))}
            {!shown.length && <p className="text-sm text-muted">Nothing here.</p>}
          </div>
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            Sit a new exam
          </button>
          <Link href="/dashboard/exams" className="rounded-md border border-border px-6 py-3 text-sm font-medium hover:border-emerald-500/40">
            My exam history
          </Link>
        </div>
      </div>
    );
  }

  /* ---------- exam and review ---------- */
  const goTo = (i: number) => {
    setIndex(i);
    setView("exam");
    setPanel(false);
  };
  const navigator = (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1.5">
      {questions.map((q, i) => {
        const isFlagged = flagged.includes(q.id);
        const isAnswered = isComplete(q, answers[q.id]);
        return (
          <button
            key={q.id}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`Question ${i + 1}${isAnswered ? ", answered" : ", not answered"}${isFlagged ? ", flagged" : ""}`}
            className={`relative h-9 rounded border font-mono text-xs transition ${
              i === index && view === "exam"
                ? "border-foreground font-semibold"
                : isAnswered
                  ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-border text-muted hover:border-emerald-500/50"
            }`}
          >
            {i + 1}
            {isFlagged && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500" />}
          </button>
        );
      })}
      {labs.map((lab, i) => {
        const itemIndex = labStart + i;
        const worked = !!labWork[lab.id];
        return (
          <button
            key={lab.id}
            type="button"
            onClick={() => goTo(itemIndex)}
            aria-label={`Lab ${i + 1}${worked ? ", started" : ", not started"}`}
            className={`col-span-2 h-9 rounded border font-mono text-xs transition ${
              itemIndex === index && view === "exam"
                ? "border-foreground font-semibold"
                : worked
                  ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-border text-muted hover:border-emerald-500/50"
            }`}
          >
            Lab {i + 1}
          </button>
        );
      })}
    </div>
  );

  const last = index >= itemCount - 1;
  const flaggedNow = current && !currentLab ? flagged.includes(current.id) : false;

  // Exam mode: a full-window screen with a fixed top bar and bottom bar, so a question
  // fits on screen with little or no scrolling, like a test centre.
  return (
    <div className={`fixed inset-0 z-[70] flex flex-col bg-background text-foreground ${real ? "select-none" : ""}`} role="dialog" aria-modal="true" aria-label={meta.title}>
      <header className="flex shrink-0 items-center gap-x-3 gap-y-1 border-b border-border bg-surface px-3 py-2 sm:gap-x-5 sm:px-5">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{meta.title}</p>
        {view === "exam" && !currentLab && (
          // The question list is open beside the question on wide screens, so the count sits here instead of in its button.
          <span className="hidden font-mono text-xs text-muted lg:inline">
            {answered}/{questions.length} answered{labs.length ? ` · labs ${labsTouched}/${labs.length}` : ""}
          </span>
        )}
        <span role="status" title={saveStatusText(saveState)} className="flex items-center gap-1.5 text-xs text-muted">
          <span
            aria-hidden
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${saveState === "offline" ? "bg-amber-500" : saveState === "saving" ? "animate-pulse bg-emerald-500" : "bg-emerald-500"}`}
          />
          <span className={`hidden md:inline ${saveState === "offline" ? "text-amber-600 dark:text-amber-400" : ""}`}>
            {saveState === "offline" ? "Offline: answers kept on this device" : saveState === "saving" ? "Saving…" : "Saved"}
          </span>
          <span className="md:hidden">{saveState === "offline" ? <span className="text-amber-600 dark:text-amber-400">Offline</span> : <span className="sr-only">{saveStatusText(saveState)}</span>}</span>
        </span>
        {secondsLeft !== null && (
          <span
            role="timer"
            aria-label="Time left"
            className={`rounded px-2 py-1 font-mono text-sm font-semibold tabular-nums ${lowTime ? "bg-red-500/10 text-red-500" : "bg-surface-secondary"}`}
          >
            {clock(secondsLeft)}
          </span>
        )}
        {real ? (
          <button type="button" onClick={() => setConfirm("end")} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium transition hover:border-red-500/60 sm:text-sm">
            End exam
          </button>
        ) : (
        <button
          type="button"
          onClick={() => setPanel(true)}
          className={`rounded-md border border-border px-2.5 py-1.5 text-xs font-medium transition hover:border-emerald-500/60 ${view === "exam" && !currentLab ? "lg:hidden" : ""}`}
        >
          {answered}/{questions.length}
          <span className="hidden sm:inline"> answered · All questions</span>
        </button>
        )}
        {real ? null : view === "exam" ? (
          <button type="button" onClick={() => setView("review")} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90 sm:text-sm">
            <span className="sm:hidden">Submit</span>
            <span className="hidden sm:inline">Review &amp; submit</span>
          </button>
        ) : (
          <button type="button" onClick={() => setView("exam")} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium sm:text-sm">
            Back
          </button>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        <main ref={scroller} className={`min-w-0 flex-1 overflow-y-auto ${view === "exam" && currentLab ? "lg:overflow-hidden" : ""}`}>
          {view === "review" ? (
            <section className="mx-auto max-w-3xl px-4 py-6 sm:px-8">
              <p className="kicker">Before you submit</p>
              <h1 className="mt-2 text-2xl font-semibold">Check your exam</h1>
              <dl className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-border bg-border">
                {[
                  ["Answered", answered],
                  ["Not answered", unanswered],
                  ["Flagged", flagged.length],
                ].map(([label, value]) => (
                  <div key={label} className="bg-surface px-4 py-3">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className={`mt-1 font-display text-2xl ${label === "Not answered" && unanswered ? "text-amber-600" : ""}`}>{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 text-sm text-muted">Pick a number to go back to that question. Flagged questions have an amber dot.</p>
              <div className="mt-3">{navigator}</div>
              {labs.length > labsTouched && (
                <p className="mt-5 rounded-md bg-amber-500/10 p-3.5 text-sm text-amber-700 dark:text-amber-400">
                  You haven&apos;t started {labs.length - labsTouched === 1 ? "1 lab" : `${labs.length - labsTouched} labs`}. Lab tasks you don&apos;t complete earn no marks.
                </p>
              )}
              {unanswered > 0 && <p className="mt-4 rounded-md bg-amber-500/10 p-3.5 text-sm text-amber-700 dark:text-amber-400">{unanswered} {unanswered === 1 ? "question isn't" : "questions aren't"} answered. Unanswered questions count as wrong.</p>}
              {error && <p className="mt-4 rounded-md bg-red-500/10 p-3.5 text-sm text-red-500">{error}</p>}
              <div className="mt-6 flex flex-wrap gap-3">
                <button type="button" onClick={() => setView("exam")} className="rounded-md border border-border px-5 py-2.5 text-sm font-medium hover:border-emerald-500/40">
                  Back to the questions
                </button>
                <button type="button" onClick={submit} disabled={busy} className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                  {busy ? "Marking…" : "Submit exam"}
                </button>
              </div>
            </section>
          ) : currentLab ? (
            <div className="px-4 py-4 sm:px-6 lg:h-full">
              <ExamLab key={currentLab.id} view={currentLab} number={labNumber} labs={liveLabs} saved={labWork[currentLab.id]} onWork={recordLab} />
            </div>
          ) : current ? (
            // min-w-0: a wide exhibit scrolls inside its box instead of widening the screen on phones.
            <section key={current.id} className="rise mx-auto min-w-0 max-w-3xl px-4 py-5 sm:px-8 sm:py-6">
              <p className="font-mono text-xs uppercase tracking-wide text-muted">
                Question {questionNumber} of {questions.length}
                {labs.length && !labsFirst ? ` · then ${labs.length} ${labs.length === 1 ? "lab" : "labs"}` : ""}
              </p>
              <QuestionText text={current.text} className="mt-3 text-base font-medium leading-7 sm:text-[1.0625rem]" />
              <ExamAnswers question={current} answer={answers[current.id]} onAnswer={(value) => choose(current.id, value)} />
              <p className="mt-4 hidden text-xs text-muted lg:block">{real ? (current.kind === "single" ? "Keys: A–D or 1–4 to answer, Enter or → to move on." : "Keys: Enter or → to move on.") : current.kind === "single" ? "Keys: A–D or 1–4 to answer, ← → to move." : "Keys: ← → to move."}</p>
            </section>
          ) : null}
        </main>
        {view === "exam" && !currentLab && !real && (
          <aside className="hidden w-60 shrink-0 overflow-y-auto border-l border-border bg-surface/50 p-4 lg:block">
            <p className="text-xs font-semibold text-muted">All questions</p>
            <div className="mt-3">{navigator}</div>
          </aside>
        )}
      </div>

      {view === "exam" && real && (
        <footer className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-surface px-3 py-2 sm:px-5">
          <span className="font-mono text-xs text-muted">
            {currentLab ? `Lab ${labNumber} of ${labs.length}` : `${questionNumber} / ${questions.length}`}
          </span>
          {current && !currentLab && (
            <button
              type="button"
              onClick={() => toggleFlag(current.id)}
              aria-pressed={flaggedNow}
              title="Flag this question to look at it in the review after the exam. It doesn't let you come back to it."
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                flaggedNow ? "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400" : "border-border text-muted hover:border-amber-500/60"
              }`}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="M5 21V4h11l-2 4 2 4H5" />
              </svg>
              {flaggedNow ? "Flagged for review" : "Flag for review"}
            </button>
          )}
          <span className={`min-w-0 flex-1 text-xs ${needAnswer ? "font-medium text-amber-600 dark:text-amber-400" : "text-muted"}`} role={needAnswer ? "alert" : undefined}>
            {needAnswer ? "Answer this question to go on. The real exam doesn't let you skip one." : <span className="hidden sm:inline">{currentLab ? "No going back: once you leave this lab, you can't return to it." : "No going back: once you press Next, this answer is final."}</span>}
          </span>
          <button type="button" onClick={() => advance()} disabled={busy} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
            {last ? "Finish exam" : index === switchAt && labs.length ? (labsFirst ? "Go to the questions →" : "Go to the labs →") : <>Next →</>}
          </button>
        </footer>
      )}

      {paused && real && <ProctorPause reason={paused.reason} strikes={strikes} ending={paused.ending} onResume={resumeExam} />}

      {confirm && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-4" onClick={() => setConfirm(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="exam-confirm" className="w-full max-w-md rounded-lg border border-border bg-background p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <h2 id="exam-confirm" className="text-lg font-semibold">
              {confirm === "lab" ? "Leave this lab?" : confirm === "finish" ? "Finish the exam?" : "End the exam now?"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {confirm === "lab"
                ? "You can't come back to it. Tasks you haven't completed earn no marks."
                : confirm === "finish"
                  ? "Your exam is marked straight away and you'll see whether you passed."
                  : `Everything you haven't reached yet counts as wrong${itemCount - reached - 1 > 0 ? ` (${itemCount - reached - 1} ${itemCount - reached - 1 === 1 ? "item" : "items"} left after this one)` : ""}. Your exam is marked straight away.`}
            </p>
            {error && <p className="mt-3 rounded-md bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => setConfirm(null)} className="rounded-md border border-border px-4 py-2 text-sm font-medium">
                {confirm === "lab" ? "Stay in the lab" : "Keep going"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => (confirm === "lab" ? advance(true) : void submit())}
                className={`rounded-md px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 ${confirm === "end" ? "bg-red-600" : "bg-primary"}`}
              >
                {busy ? "Marking…" : confirm === "lab" ? "Leave the lab" : confirm === "finish" ? "Finish and mark" : "End and mark"}
              </button>
            </div>
          </div>
        </div>
      )}

      {view === "exam" && !real && (
        <footer className="flex shrink-0 items-center gap-2 border-t border-border bg-surface px-3 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="rounded-md border border-border px-3 py-2 text-sm font-medium disabled:opacity-40 sm:px-4"
          >
            ←<span className="hidden sm:inline"> Previous</span>
          </button>
          {current && !currentLab && (
            <button
              type="button"
              onClick={() => toggleFlag(current.id)}
              aria-pressed={flaggedNow}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-2 text-sm font-medium transition ${
                flaggedNow ? "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400" : "border-border text-muted hover:border-amber-500/60"
              }`}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="M5 21V4h11l-2 4 2 4H5" />
              </svg>
              {flaggedNow ? "Flagged" : "Flag"}
            </button>
          )}
          <span className="mx-auto font-mono text-xs text-muted">
            {currentLab ? `Lab ${labNumber} of ${labs.length}` : `${questionNumber} / ${questions.length}`}
          </span>
          {!last ? (
            <button type="button" onClick={() => setIndex((i) => i + 1)} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
              {index === switchAt && labs.length && !labsFirst ? (
                <>
                  <span className="sm:hidden">Labs →</span>
                  <span className="hidden sm:inline">Go to the labs →</span>
                </>
              ) : (
                <>
                  <span className="hidden sm:inline">Next </span>→
                </>
              )}
            </button>
          ) : (
            <button type="button" onClick={() => setView("review")} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
              Review →
            </button>
          )}
        </footer>
      )}

      {panel && (
        <div className="absolute inset-0 z-10 flex justify-end bg-black/40" onClick={() => setPanel(false)}>
          <div className="h-full w-full max-w-sm overflow-y-auto bg-background p-5 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">All questions</p>
              <button type="button" onClick={() => setPanel(false)} className="rounded-md border border-border px-2.5 py-1 text-xs">
                Close
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">
              {answered} of {questions.length} answered · flagged ones have an amber dot.
            </p>
            <div className="mt-4">{navigator}</div>
          </div>
        </div>
      )}
    </div>
  );
}

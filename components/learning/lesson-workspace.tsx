"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { findLab } from "@/lib/netsim/labs";
import { LessonBody, type LessonData } from "@/components/learning/lesson-body";
import { LockedPanel } from "@/components/billing/locked-panel";
import type { LockState } from "@/lib/billing/lock";
import { CompletionOverlay, type Celebration } from "@/components/learning/completion-overlay";
import { playSound } from "@/components/ui/sounds";
import type { QuizStatus } from "@/lib/lessons/quiz";
import { GlossaryText } from "@/components/ui/glossary-term";

/** locked: the visitor's plan doesn't include it; only the title is sent. */
type Lesson = LessonData & { locked?: boolean };

type CourseModule = {
  id: string;
  title: string;
  position: number;
  lessons: Lesson[];
  /** Included in the free trial (shown as a badge while billing is on). */
  free?: boolean;
  /** The module's practice quiz, shown after its lessons. */
  quiz?: { id: string; title: string; questionCount: number; status?: QuizStatus | null } | null;
};

type LessonWorkspaceProps = {
  courseSlug: string;
  courseName: string;
  courseFullName: string;
  modules: CourseModule[];
  previewMode?: boolean;
  previewBackHref?: string;
  initialCompletedLessonIds?: string[];
  initialLastLessonId?: string | null;
  /** Signed-in students have answers and lesson labs saved to their account. */
  studentSignedIn?: boolean;
  /** Set when some content is locked for this visitor. */
  lock?: LockState | null;
};

export function LessonWorkspace({
  courseSlug,
  courseName,
  courseFullName,
  modules,
  previewMode = false,
  previewBackHref = "/admin",
  initialCompletedLessonIds = [],
  initialLastLessonId = null,
  studentSignedIn = false,
  lock = null,
}: LessonWorkspaceProps) {
  const findLesson = (test: (lesson: Lesson) => boolean) =>
    modules.reduce<{ moduleIndex: number; lessonIndex: number } | null>((found, module, moduleIndex) => {
      if (found) return found;
      const lessonIndex = module.lessons.findIndex(test);
      return lessonIndex >= 0 ? { moduleIndex, lessonIndex } : null;
    }, null);
  // Resume where the student left off, else the first lesson they can open.
  const savedLocation =
    findLesson((lesson) => lesson.id === initialLastLessonId && !lesson.locked) ?? findLesson((lesson) => !lesson.locked);

  const [selectedModule, setSelectedModule] = useState(savedLocation?.moduleIndex ?? 0);
  const [selectedLesson, setSelectedLesson] = useState(savedLocation?.lessonIndex ?? 0);
  const [completedLessons, setCompletedLessons] = useState<string[]>(initialCompletedLessonIds);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Only one module is expanded at a time, so the lesson list stays short.
  const [openModule, setOpenModule] = useState<number | null>(savedLocation?.moduleIndex ?? 0);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const closeCelebration = useCallback(() => setCelebration(null), []);
  // The top bar stays on screen; its height is shared (as --learn-bar) with everything else that sticks.
  const bar = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState(0);

  useEffect(() => {
    const node = bar.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setBarHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Phones: the lesson list is a drawer over the page, so the page behind it must not scroll.
  useEffect(() => {
    if (!sidebarOpen || window.matchMedia("(min-width: 1024px)").matches) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [sidebarOpen]);

  const currentModule = modules[selectedModule];
  const currentLesson = currentModule?.lessons[selectedLesson];

  const totalLessons = modules.reduce(
    (total, module) => total + module.lessons.length,
    0
  );

  const progress =
    totalLessons === 0
      ? 0
      : Math.round((completedLessons.length / totalLessons) * 100);

  const isCompleted = currentLesson
    ? completedLessons.includes(currentLesson.id)
    : false;

  // Lessons with an attached lab use a wide split screen; the lesson list becomes a toggle.
  const hasLab = !!(currentLesson?.labId && !currentLesson.locked && findLab(currentLesson.labId));
  // The page only switches to the wide split screen while the lab is actually open; with the lab
  // closed, a lesson with a lab looks exactly like any other lesson (lesson list on the left).
  const [labOpenNow, setLabOpenNow] = useState(false);
  const wide = hasLab && labOpenNow;

  useEffect(() => {
    if (previewMode || !currentLesson || currentLesson.locked || !studentSignedIn) return;

    fetch(`/api/student/courses/${courseSlug}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId: currentLesson.id }),
    }).catch((error) => console.error("Unable to save last lesson:", error));
  }, [courseSlug, currentLesson?.id, currentLesson?.locked, previewMode, studentSignedIn]);

  function selectLesson(moduleIndex: number, lessonIndex: number) {
    setSelectedModule(moduleIndex);
    setSelectedLesson(lessonIndex);
    setOpenModule(moduleIndex);
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  }

  function markComplete() {
    if (!currentLesson || currentLesson.locked) return;

    setCompletedLessons((previous) =>
      previous.includes(currentLesson.id)
        ? previous
        : [...previous, currentLesson.id]
    );

    if (!previewMode) {
      fetch(`/api/student/courses/${courseSlug}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId: currentLesson.id, completed: true }),
      }).catch((error) => console.error("Unable to save lesson completion:", error));
    }
  }

  // The lesson after the current one, across modules (modules without lessons are already left out).
  const nextLocation = !currentModule
    ? null
    : selectedLesson < currentModule.lessons.length - 1
      ? { moduleIndex: selectedModule, lessonIndex: selectedLesson + 1 }
      : selectedModule < modules.length - 1
        ? { moduleIndex: selectedModule + 1, lessonIndex: 0 }
        : null;

  function goToNextLesson() {
    setCelebration(null);
    if (nextLocation) selectLesson(nextLocation.moduleIndex, nextLocation.lessonIndex);
  }

  const isLastLesson = !nextLocation;

  /** The "Complete lesson" step at the end of a lesson: save it, then show what comes next. */
  function finishLesson(progress: { done: number; total: number }) {
    if (!currentLesson || !currentModule) return;
    const wasCompleted = isCompleted;
    markComplete();
    const kind: Celebration["kind"] = !nextLocation ? "course" : nextLocation.moduleIndex !== selectedModule ? "module" : "lesson";
    const quizPassed = !!currentModule.quiz?.status?.passed;
    // Revisiting a finished lesson: just move on, unless a module or the course ends here
    // (a module whose quiz is already passed counts as moving on too).
    if (wasCompleted && (kind === "lesson" || (kind === "module" && quizPassed))) return goToNextLesson();
    if (!wasCompleted) playSound("complete");
    const nextLesson = nextLocation ? modules[nextLocation.moduleIndex].lessons[nextLocation.lessonIndex] : null;
    const completedCount = completedLessons.includes(currentLesson.id) ? completedLessons.length : completedLessons.length + 1;
    setCelebration({
      kind,
      lessonTitle: currentLesson.title,
      moduleNumber: selectedModule + 1,
      moduleTitle: currentModule.title,
      progress,
      next:
        nextLocation && nextLesson
          ? {
              title: nextLesson.title,
              moduleNumber: nextLocation.moduleIndex + 1,
              moduleTitle: modules[nextLocation.moduleIndex].title,
              locked: !!nextLesson.locked,
            }
          : null,
      quizHref: currentModule.quiz ? `/courses/${courseSlug}/assessments/${currentModule.quiz.id}` : null,
      quizPassed,
      completedLessons: completedCount,
      totalLessons,
    });
  }

  return (
    <main className="min-h-screen bg-background text-foreground" style={{ "--learn-bar": `calc(var(--shell-bar, 0px) + ${barHeight}px)` } as React.CSSProperties}>
      {celebration && (
        <CompletionOverlay
          celebration={celebration}
          onNext={goToNextLesson}
          onClose={closeCelebration}
          assessmentsHref={`/courses/${courseSlug}/assessments`}
          coursesHref="/dashboard/courses"
          previewMode={previewMode}
          stayLabel={hasLab ? "Stay and explore the lab" : undefined}
        />
      )}

      {previewMode && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-6 py-3 text-center text-xs font-semibold text-amber-700 dark:text-amber-300">
          PREVIEW MODE — lesson content is shown as it currently exists in the course editor.
        </div>
      )}

      {studentSignedIn && !previewMode ? (
        /* Signed-in students have the student navigation at the top, so this bar only holds the
           lesson-list button: on phones and tablets, and beside a lab on large screens. */
        <div ref={bar} className={`sticky top-[var(--shell-bar,0px)] z-30 border-b border-border bg-surface/90 px-4 py-2.5 backdrop-blur-xl sm:px-6 ${wide ? "lg:px-7" : "lg:hidden"}`}>
          <div className={`flex items-center justify-between gap-3 ${wide ? "mx-auto max-w-[94.4444rem] min-[2400px]:max-w-[130rem]" : ""}`}>
            <p className="min-w-0 truncate text-sm font-semibold">{courseName}</p>
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-expanded={sidebarOpen}
              aria-controls="lesson-list"
              className="inline-flex shrink-0 items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-medium sm:px-4"
            >
              <span aria-hidden className="flex w-3.5 flex-col gap-[3px] lg:hidden">
                <span className="h-[1.5px] rounded bg-current" />
                <span className="h-[1.5px] rounded bg-current" />
                <span className="h-[1.5px] rounded bg-current" />
              </span>
              <span className="lg:hidden">Lessons</span>
              <span className="hidden lg:inline">{sidebarOpen ? "Hide lessons" : "Show lessons"}</span>
            </button>
          </div>
        </div>
      ) : (
        <div ref={bar} className="sticky top-[var(--shell-bar,0px)] z-30 border-b border-border bg-surface/90 px-4 py-3 backdrop-blur-xl sm:px-6 sm:py-4 lg:px-7">
          <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 ${wide ? "mx-auto max-w-[94.4444rem] min-[2400px]:max-w-[130rem]" : ""}`}>
            <div className="min-w-0 flex-1">
              {previewMode ? (
                <Link
                  href={previewBackHref}
                  className="inline-flex items-center gap-2 text-xs font-medium text-muted transition hover:text-primary"
                >
                  ← Back to course editor
                </Link>
              ) : (
                <Link
                  href={studentSignedIn ? "/dashboard/courses" : `/courses/${courseSlug}`}
                  className="inline-flex items-center gap-2 text-xs font-medium text-muted transition hover:text-primary"
                >
                  {studentSignedIn ? "← My courses" : "← Course overview"}
                </Link>
              )}

              <p className="mt-1.5 truncate text-sm font-semibold sm:mt-2">
                {courseName} Learning Workspace
              </p>
              <p className="mt-1 hidden truncate text-xs text-muted sm:block">{courseFullName}</p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {!previewMode && (
                <Link
                  href={`/courses/${courseSlug}/assessments`}
                  className="rounded-md border border-border px-3 py-2 text-xs font-medium transition hover:border-emerald-500/40 sm:px-4"
                >
                  <span className="sm:hidden">Quizzes</span>
                  <span className="hidden sm:inline">Assessments & Practice</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                aria-expanded={sidebarOpen}
                aria-controls="lesson-list"
                className={`inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-medium sm:px-4 ${wide ? "" : "lg:hidden"}`}
              >
                <span aria-hidden className="flex w-3.5 flex-col gap-[3px] lg:hidden">
                  <span className="h-[1.5px] rounded bg-current" />
                  <span className="h-[1.5px] rounded bg-current" />
                  <span className="h-[1.5px] rounded bg-current" />
                </span>
                <span className="lg:hidden">Lessons</span>
                <span className="hidden lg:inline">{sidebarOpen ? "Hide lessons" : "Show lessons"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`mx-auto grid ${wide ? (sidebarOpen ? "lg:grid-cols-[18.8889rem_1fr] xl:grid-cols-[21.1111rem_1fr] 2xl:grid-cols-[23.3333rem_1fr]" : "max-w-[94.4444rem] min-[2400px]:max-w-[130rem]") : "lg:grid-cols-[18.8889rem_1fr] xl:grid-cols-[21.1111rem_1fr] 2xl:grid-cols-[23.3333rem_1fr]"}`}>
        {/* Phones and tablets: the lesson list slides in from the left over the page. */}
        <div
          aria-hidden
          onClick={() => setSidebarOpen(false)}
          className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${sidebarOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
        />
        <aside
          id="lesson-list"
          aria-label="Course lessons"
          className={`fixed inset-y-0 left-0 z-50 w-[86vw] max-w-sm overflow-y-auto overscroll-contain border-r border-border bg-surface p-5 shadow-2xl transition-[transform,visibility] duration-300 ease-out ${
            sidebarOpen ? "visible translate-x-0" : "invisible -translate-x-full"
          } lg:visible lg:p-7 lg:sticky lg:top-[var(--learn-bar)] lg:z-auto lg:h-[calc(100vh-var(--learn-bar))] lg:w-auto lg:max-w-none lg:translate-x-0 lg:self-start lg:shadow-none lg:transition-none ${
            wide && !sidebarOpen ? "lg:hidden" : "lg:block"
          }`}
        >
          <div className="-mx-5 -mt-5 mb-5 flex items-center justify-between border-b border-border px-5 py-4 lg:hidden">
            <p className="text-sm font-semibold">Lessons</p>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close lessons"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border transition hover:border-emerald-500/40"
            >
              <span aria-hidden>✕</span>
            </button>
          </div>
          <div className="mb-6">
            <p className="text-xs font-semibold tracking-wider text-muted lg:text-[0.8125rem]">
              COURSE PROGRESS
            </p>

            <div className="mt-4 flex items-center justify-between text-xs lg:text-sm">
              <span className="text-muted">Completed</span>
              <span className="font-semibold">{progress}%</span>
            </div>

            <div className="mt-3 h-2 overflow-hidden lg:h-2.5 rounded-full bg-surface-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>

            <p className="mt-2 text-xs text-muted lg:text-sm">
              {completedLessons.length} of {totalLessons} lessons completed
            </p>
          </div>

          {modules.length === 0 ? (
            <p className="text-sm leading-6 text-muted">
              {previewMode ? "No lessons have been added to this course yet." : "No published lessons are available yet."}
            </p>
          ) : (
            <nav aria-label="Course modules" className="space-y-2">
              {modules.map((module, moduleIndex) => {
                const open = openModule === moduleIndex;
                const done = module.lessons.filter((lesson) => completedLessons.includes(lesson.id)).length;
                const current = selectedModule === moduleIndex;
                // Finished modules turn light green with a check, so students can see at a glance what's done.
                const finished = module.lessons.length > 0 && done === module.lessons.length;
                return (
                  <div
                    key={module.id}
                    className={`rounded-xl border transition-colors ${
                      finished
                        ? "border-emerald-300 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/[0.07]"
                        : current
                          ? "border-emerald-500/40"
                          : "border-border"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenModule(open ? null : moduleIndex)}
                      aria-expanded={open}
                      className="flex w-full items-start gap-3 px-3 py-3 text-left lg:px-4 lg:py-4"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-[0.625rem] font-semibold tracking-wider text-muted">
                          <span>
                            MODULE {String(moduleIndex + 1).padStart(2, "0")}
                            {!finished && ` · ${done}/${module.lessons.length}`}
                          </span>
                          {finished && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[0.5625rem] text-white dark:bg-emerald-500/20 dark:text-emerald-300">
                              <span aria-hidden>✓</span> COMPLETED
                            </span>
                          )}
                        </span>
                        <span className={`mt-1 block text-sm font-semibold leading-5 lg:text-[0.9375rem] lg:leading-6 ${current ? "text-primary" : ""}`}>{module.title}</span>
                        {done > 0 && !finished && (
                          <span
                            role="progressbar"
                            aria-label={`${done} of ${module.lessons.length} lessons completed`}
                            aria-valuemin={0}
                            aria-valuemax={module.lessons.length}
                            aria-valuenow={done}
                            className="mt-2 block h-1 overflow-hidden rounded-full bg-surface-secondary"
                          >
                            <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.round((done / module.lessons.length) * 100)}%` }} />
                          </span>
                        )}
                        {module.free && (
                          <span className="mt-1.5 inline-block rounded bg-emerald-500/10 px-1.5 py-0.5 text-[0.5625rem] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
                            FREE TRIAL
                          </span>
                        )}
                      </span>
                      <span aria-hidden className={`mt-1 text-xs text-muted transition ${open ? "rotate-180" : ""}`}>
                        ▾
                      </span>
                    </button>

                    {open && (
                      <div className="space-y-1 px-2 pb-2">
                        {module.lessons.map((lesson, lessonIndex) => {
                          const completed = completedLessons.includes(lesson.id);
                          const active = selectedModule === moduleIndex && selectedLesson === lessonIndex;

                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => selectLesson(moduleIndex, lessonIndex)}
                              aria-current={active ? "page" : undefined}
                              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs transition lg:text-[0.8125rem] ${
                                active ? "bg-emerald-500/10 text-primary" : "text-muted hover:bg-surface-secondary hover:text-foreground"
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[0.625rem] ${
                                  completed
                                    ? "border-emerald-500 bg-emerald-500 text-white"
                                    : active
                                      ? "border-emerald-500 text-emerald-500"
                                      : "border-border"
                                }`}
                              >
                                {completed ? "✓" : lessonIndex + 1}
                              </span>
                              <span className="flex-1 leading-5">{lesson.title}</span>
                              {lesson.locked && (
                                <span aria-label="Locked" className="shrink-0 text-[0.6875rem] opacity-70">🔒</span>
                              )}
                              {lesson.labId && (
                                <span className="shrink-0 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[0.5625rem] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
                                  LAB
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {module.quiz &&
                          (previewMode ? (
                            <p className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs text-muted">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-dashed border-border text-[0.625rem]">?</span>
                              <span className="flex-1">Module quiz · {module.quiz.questionCount} questions (opens for students)</span>
                            </p>
                          ) : (
                            <Link
                              href={`/courses/${courseSlug}/assessments/${module.quiz.id}`}
                              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium text-foreground lg:text-[0.8125rem] transition hover:bg-surface-secondary"
                            >
                              {module.quiz.status?.passed ? (
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[0.625rem] font-bold text-black" aria-label="Passed">
                                  ✓
                                </span>
                              ) : module.quiz.status ? (
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-amber-500 text-[0.625rem] font-bold text-amber-600 dark:text-amber-400" aria-label="Not passed yet">
                                  !
                                </span>
                              ) : (
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-emerald-500/60 text-[0.625rem] text-emerald-500">?</span>
                              )}
                              <span className="flex-1">
                                Module quiz · {module.quiz.questionCount} questions
                                {module.quiz.status?.passed ? (
                                  <span className="block text-[0.6875rem] font-normal text-emerald-600 dark:text-emerald-400">Passed · best {module.quiz.status.best}%</span>
                                ) : module.quiz.status ? (
                                  <span className="block text-[0.6875rem] font-normal text-amber-600 dark:text-amber-400">Not passed yet · last {module.quiz.status.last}% · try again</span>
                                ) : null}
                              </span>
                              <span aria-hidden className="text-muted">→</span>
                            </Link>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          )}
          {!previewMode && (
            <Link
              href={`/contact?type=problem&from=${encodeURIComponent(`/courses/${courseSlug}/learn${currentLesson ? ` · ${currentLesson.title}` : ""}`)}`}
              className="mt-6 flex items-center gap-2 rounded-xl border border-dashed border-border px-4 py-3 text-xs font-medium text-muted transition hover:border-emerald-500/40 hover:text-foreground"
            >
              <span aria-hidden>⚑</span> Report a problem with this lesson
            </Link>
          )}
        </aside>

        <section className={`min-w-0 px-5 py-8 sm:py-12 ${wide ? "sm:px-8" : "sm:px-10 lg:px-14"}`}>
          {currentLesson && currentModule && currentLesson.locked && lock ? (
            <div className="mx-auto max-w-3xl xl:max-w-4xl 2xl:max-w-5xl">
              <div className="mb-8 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>Module {selectedModule + 1}</span>
                <span>/</span>
                <span>{currentModule.title}</span>
              </div>
              <h1 className="mb-8 text-3xl font-semibold tracking-tight sm:text-4xl">{currentLesson.title}</h1>
              <LockedPanel lock={lock} />
              <div className="mt-8 flex justify-end">
                <button
                  type="button"
                  onClick={goToNextLesson}
                  disabled={isLastLesson}
                  className="rounded-md border border-border bg-surface px-6 py-3 text-sm font-medium transition hover:border-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next lesson →
                </button>
              </div>
            </div>
          ) : currentLesson && currentModule ? (
            <div className={wide ? "" : "mx-auto max-w-3xl xl:max-w-4xl 2xl:max-w-5xl"}>
              <LessonBody
                key={currentLesson.id}
                lesson={currentLesson}
                onLabOpenChange={setLabOpenNow}
                mode={previewMode ? "preview" : studentSignedIn ? "student" : "guest"}
                header={
                  <>
                    <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
                      <span className="rounded-md border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[0.625rem] font-semibold tracking-widest text-emerald-600 dark:text-emerald-300">
                        LESSON {String(currentLesson.position || selectedLesson + 1).padStart(2, "0")}
                      </span>
                      <span className="text-xs text-muted">
                        {completedLessons.length} / {totalLessons} completed
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>Module {selectedModule + 1}</span>
                      <span>/</span>
                      <span>{currentModule.title}</span>
                    </div>

                    <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">
                      {currentLesson.title}
                    </h1>

                    {currentLesson.description && (
                      <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
                        <GlossaryText text={currentLesson.description} />
                      </p>
                    )}
                  </>
                }
                onLabFlagAccepted={(progress) => {
                  if (!isCompleted) finishLesson(progress);
                }}
                footer={(progress, flagBox) =>
                  // A lesson with a lab is completed with the lab's flag, in place of the button.
                  flagBox && !isCompleted ? (
                    <div className="mt-8">{flagBox}</div>
                  ) : (
                    <>
                    {/* Redoing the lab of a finished lesson: the flag still has somewhere to go. */}
                    {flagBox && <div className="mt-8">{flagBox}</div>}
                    <div className="mt-8 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5 sm:p-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{isCompleted ? "Lesson completed ✓" : "You've reached the end of this lesson"}</p>
                          <p className="mt-1 text-xs leading-5 text-muted">
                            {progress.total > progress.done
                              ? `${progress.total - progress.done} of ${progress.total} checkpoints still open. You can finish them now or later.`
                              : nextLocation
                                ? `Up next: ${modules[nextLocation.moduleIndex].lessons[nextLocation.lessonIndex].title}`
                                : "This is the last lesson in the course."}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => finishLesson(progress)}
                          className="w-full shrink-0 rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-emerald-500/10 transition duration-200 hover:-translate-y-0.5 hover:opacity-90 sm:w-auto"
                        >
                          {isCompleted ? (nextLocation ? "Continue →" : "Finish course") : "Complete lesson ✓"}
                        </button>
                      </div>
                    </div>
                    </>
                  )
                }
              />
            </div>
          ) : (
            <div className="mx-auto max-w-3xl rounded-2xl xl:max-w-4xl 2xl:max-w-5xl border border-dashed border-border p-10 text-center">
              <h2 className="text-lg font-semibold">
                Lessons are coming soon
              </h2>
              <p className="mt-3 text-sm leading-7 text-muted">
                {previewMode
                  ? "Add lessons in the course editor to see the learning experience here."
                  : "There are no published lessons in this course yet. Check back once the course administrator publishes the learning material."}
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

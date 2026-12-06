"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { findLab } from "@/lib/netsim/labs";
import { LessonBody, type LessonData } from "@/components/learning/lesson-body";

type Lesson = LessonData;

type CourseModule = {
  id: string;
  title: string;
  position: number;
  lessons: Lesson[];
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
}: LessonWorkspaceProps) {
  const savedLocation = modules.reduce<{ moduleIndex: number; lessonIndex: number } | null>(
    (found, module, moduleIndex) => {
      if (found) return found;
      const lessonIndex = module.lessons.findIndex((lesson) => lesson.id === initialLastLessonId);
      return lessonIndex >= 0 ? { moduleIndex, lessonIndex } : null;
    },
    null
  );

  const [selectedModule, setSelectedModule] = useState(savedLocation?.moduleIndex ?? 0);
  const [selectedLesson, setSelectedLesson] = useState(savedLocation?.lessonIndex ?? 0);
  const [completedLessons, setCompletedLessons] = useState<string[]>(initialCompletedLessonIds);
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
  const hasLab = !!(currentLesson?.labId && findLab(currentLesson.labId));

  useEffect(() => {
    if (previewMode || !currentLesson) return;

    fetch(`/api/student/courses/${courseSlug}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId: currentLesson.id }),
    }).catch((error) => console.error("Unable to save last lesson:", error));
  }, [courseSlug, currentLesson?.id, previewMode]);

  function selectLesson(moduleIndex: number, lessonIndex: number) {
    setSelectedModule(moduleIndex);
    setSelectedLesson(lessonIndex);
    setSidebarOpen(false);
  }

  function markComplete() {
    if (!currentLesson) return;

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

  function goToNextLesson() {
    if (!currentModule) return;

    if (selectedLesson < currentModule.lessons.length - 1) {
      selectLesson(selectedModule, selectedLesson + 1);
      return;
    }

    if (selectedModule < modules.length - 1) {
      selectLesson(selectedModule + 1, 0);
    }
  }

  const isLastLesson =
    selectedModule === modules.length - 1 &&
    selectedLesson === (currentModule?.lessons.length ?? 0) - 1;

  return (
    <main className="min-h-screen bg-background text-foreground">

      {previewMode && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-6 py-3 text-center text-xs font-semibold text-amber-700 dark:text-amber-300">
          PREVIEW MODE — lesson content is shown as it currently exists in the course editor.
        </div>
      )}

      <div className="border-b border-border bg-surface/80 px-6 py-4 backdrop-blur-xl">
        <div className={`mx-auto flex items-center justify-between gap-4 ${hasLab ? "max-w-[1700px]" : "max-w-7xl"}`}>
          <div>
            {previewMode ? (
              <Link
                href={previewBackHref}
                className="inline-flex items-center gap-2 text-xs font-medium text-muted transition hover:text-primary"
              >
                ← Back to course editor
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (window.history.length > 1) {
                    window.history.back();
                  } else {
                    window.location.assign("/dashboard/courses");
                  }
                }}
                className="inline-flex items-center gap-2 text-xs font-medium text-muted transition hover:text-primary"
              >
                ← Back
              </button>
            )}

            <p className="mt-2 text-sm font-semibold">
              {courseName} Learning Workspace
            </p>
            <p className="mt-1 text-xs text-muted">{courseFullName}</p>
          </div>

          {!previewMode && (
            <Link
              href={`/courses/${courseSlug}/assessments`}
              className="rounded-full border border-border px-4 py-2 text-xs font-medium transition hover:border-emerald-500/40"
            >
              Assessments & Practice
            </Link>
          )}

          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className={`rounded-full border border-border px-4 py-2 text-xs font-medium ${hasLab ? "" : "lg:hidden"}`}
          >
            {sidebarOpen ? "Hide lessons" : "Show lessons"}
          </button>
        </div>
      </div>

      <div className={`mx-auto grid ${hasLab ? (sidebarOpen ? "max-w-[1700px] lg:grid-cols-[300px_1fr]" : "max-w-[1700px]") : "max-w-7xl lg:grid-cols-[300px_1fr]"}`}>
        <aside
          className={`${
            sidebarOpen ? "block" : "hidden"
          } border-b border-border bg-surface p-5 ${hasLab ? "" : "lg:block"} lg:min-h-[calc(100vh-150px)] lg:border-b-0 lg:border-r`}
        >
          <div className="mb-6">
            <p className="text-xs font-semibold tracking-wider text-muted">
              COURSE PROGRESS
            </p>

            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="text-muted">Completed</span>
              <span className="font-semibold">{progress}%</span>
            </div>

            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>

            <p className="mt-2 text-xs text-muted">
              {completedLessons.length} of {totalLessons} lessons completed
            </p>
          </div>

          {modules.length === 0 ? (
            <p className="text-sm leading-6 text-muted">
              {previewMode ? "No lessons have been added to this course yet." : "No published lessons are available yet."}
            </p>
          ) : (
            <div className="space-y-6">
              {modules.map((module, moduleIndex) => (
                <div key={module.id}>
                  <p className="mb-3 text-xs font-semibold text-muted">
                    MODULE {String(moduleIndex + 1).padStart(2, "0")}
                  </p>

                  <h3 className="mb-3 text-sm font-semibold">
                    {module.title}
                  </h3>

                  <div className="space-y-1">
                    {module.lessons.map((lesson, lessonIndex) => {
                      const completed = completedLessons.includes(lesson.id);
                      const active =
                        selectedModule === moduleIndex &&
                        selectedLesson === lessonIndex;

                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() =>
                            selectLesson(moduleIndex, lessonIndex)
                          }
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-xs transition ${
                            active
                              ? "bg-emerald-500/10 text-primary"
                              : "text-muted hover:bg-surface-secondary hover:text-foreground"
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                              completed
                                ? "border-emerald-500 bg-emerald-500 text-white"
                                : active
                                  ? "border-emerald-500 text-emerald-500"
                                  : "border-border"
                            }`}
                          >
                            {completed ? "✓" : lessonIndex + 1}
                          </span>

                          <span className="flex-1 leading-5">
                            {lesson.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        <section className={`min-w-0 px-5 py-8 sm:py-12 ${hasLab ? "sm:px-8" : "sm:px-10 lg:px-14"}`}>
          {currentLesson && currentModule ? (
            <div className={hasLab ? "" : "mx-auto max-w-3xl"}>
              <LessonBody
                key={currentLesson.id}
                lesson={currentLesson}
                mode={previewMode ? "preview" : studentSignedIn ? "student" : "guest"}
                header={
                  <>
                    <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
                      <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[10px] font-semibold tracking-widest text-emerald-600 dark:text-emerald-300">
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
                        {currentLesson.description}
                      </p>
                    )}
                  </>
                }
                footer={
                  <>
                    <div className="mt-10 flex flex-col gap-4 border-t border-border pt-7 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold">
                          {isCompleted ? "Lesson completed" : "Finished this lesson?"}
                        </p>

                        <p className="mt-1 text-xs text-muted">
                          {isCompleted
                            ? "You can revisit this lesson whenever you want."
                            : "Mark this lesson complete when you're ready."}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={markComplete}
                        disabled={isCompleted}
                        className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-emerald-500/10 transition duration-200 hover:-translate-y-0.5 hover:opacity-90 disabled:cursor-default disabled:opacity-60"
                      >
                        {isCompleted ? "Completed ✓" : "Mark as complete"}
                      </button>
                    </div>

                    <div className="mt-8 flex justify-end">
                      <button
                        type="button"
                        onClick={goToNextLesson}
                        disabled={isLastLesson}
                        className="rounded-full border border-border bg-surface px-6 py-3 text-sm font-medium transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Next lesson →
                      </button>
                    </div>
                  </>
                }
              />
            </div>
          ) : (
            <div className="mx-auto max-w-3xl rounded-2xl border border-dashed border-border p-10 text-center">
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

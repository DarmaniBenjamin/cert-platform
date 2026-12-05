"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/ui/site-header";

type Lesson = {
  id: string;
  title: string;
  description: string | null;
  content: string;
  position: number;
};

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
};

export function LessonWorkspace({
  courseSlug,
  courseName,
  courseFullName,
  modules,
  previewMode = false,
  previewBackHref = "/admin",
}: LessonWorkspaceProps) {
  const [selectedModule, setSelectedModule] = useState(0);
  const [selectedLesson, setSelectedLesson] = useState(0);
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [lessonNotes, setLessonNotes] = useState<Record<string, string>>({});
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const progressStorageKey = `certpath-progress-${courseSlug}`;

  useEffect(() => {
    if (previewMode) {
      setProgressLoaded(true);
      return;
    }

    const validLessonIds = new Set(
      modules.flatMap((module) => module.lessons.map((lesson) => lesson.id))
    );

    try {
      const savedProgress = localStorage.getItem(progressStorageKey);
      const savedNotes = localStorage.getItem(`${progressStorageKey}-notes`);

      if (savedProgress) {
        const parsed: unknown = JSON.parse(savedProgress);

        if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) {
          setCompletedLessons(parsed.filter((id) => validLessonIds.has(id)));
        }
      }

      if (savedNotes) {
        const parsed: unknown = JSON.parse(savedNotes);

        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const validNotes = Object.fromEntries(
            Object.entries(parsed).filter(
              ([id, note]) => validLessonIds.has(id) && typeof note === "string"
            )
          );
          setLessonNotes(validNotes);
        }
      }
    } catch (error) {
      console.error("Unable to load lesson progress:", error);
    } finally {
      setProgressLoaded(true);
    }
  }, [modules, previewMode, progressStorageKey]);

  useEffect(() => {
    if (!progressLoaded || previewMode) return;

    const validLessonIds = new Set(
      modules.flatMap((module) => module.lessons.map((lesson) => lesson.id))
    );
    const validProgress = completedLessons.filter((id) => validLessonIds.has(id));

    if (validProgress.length !== completedLessons.length) {
      setCompletedLessons(validProgress);
      return;
    }

    try {
      localStorage.setItem(
        progressStorageKey,
        JSON.stringify(validProgress)
      );
    } catch (error) {
      console.error("Unable to save lesson progress:", error);
    }
  }, [completedLessons, modules, previewMode, progressLoaded, progressStorageKey]);

  useEffect(() => {
    if (!progressLoaded || previewMode) return;

    try {
      localStorage.setItem(
        `${progressStorageKey}-notes`,
        JSON.stringify(lessonNotes)
      );
    } catch (error) {
      console.error("Unable to save lesson notes:", error);
    }
  }, [lessonNotes, previewMode, progressLoaded, progressStorageKey]);

  const currentModule = modules[selectedModule];
  const currentLesson = currentModule?.lessons[selectedLesson];
  const currentNote = currentLesson ? lessonNotes[currentLesson.id] ?? "" : "";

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
  }

  function updateCurrentNote(value: string) {
    if (!currentLesson || previewMode) return;

    setLessonNotes((previous) => ({
      ...previous,
      [currentLesson.id]: value,
    }));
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
      <SiteHeader />

      {previewMode && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-6 py-3 text-center text-xs font-semibold text-amber-700 dark:text-amber-300">
          PREVIEW MODE — lesson content is shown as it currently exists in the course editor.
        </div>
      )}

      <div className="border-b border-border bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div>
            <Link
              href={previewMode ? previewBackHref : "/courses"}
              className="text-xs text-muted transition hover:text-primary"
            >
              {previewMode ? "← Back to course editor" : "← All certification programs"}
            </Link>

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
            className="rounded-full border border-border px-4 py-2 text-xs font-medium lg:hidden"
          >
            {sidebarOpen ? "Hide lessons" : "Show lessons"}
          </button>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl lg:grid-cols-[300px_1fr]">
        <aside
          className={`${
            sidebarOpen ? "block" : "hidden"
          } border-b border-border bg-surface p-5 lg:block lg:min-h-[calc(100vh-150px)] lg:border-b-0 lg:border-r`}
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

        <section className="min-w-0 px-6 py-10 sm:px-10 lg:px-14">
          {currentLesson && currentModule ? (
            <div className="mx-auto max-w-3xl">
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

              <div className="mt-8 space-y-6">
                {currentLesson.content
                  .split(/\n\s*\n/)
                  .filter((paragraph) => paragraph.trim().length > 0)
                  .map((paragraph, index) => (
                    <p
                      key={index}
                      className="whitespace-pre-wrap text-sm leading-8 text-muted sm:text-base"
                    >
                      {paragraph}
                    </p>
                  ))}
              </div>

              {!previewMode && (
                <section className="mt-10 rounded-2xl border border-border bg-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold">My lesson notes</h2>
                      <p className="mt-1 text-xs text-muted">
                        Private notes saved in this browser for this lesson.
                      </p>
                    </div>
                    <span className="text-xs text-muted">
                      {currentNote.length} characters
                    </span>
                  </div>
                  <textarea
                    value={currentNote}
                    onChange={(event) => updateCurrentNote(event.target.value)}
                    placeholder="Write down key points, commands to remember, or questions to revisit..."
                    rows={5}
                    className="mt-4 w-full resize-y rounded-xl border border-border bg-background px-4 py-3 text-sm leading-6 text-foreground outline-none transition placeholder:text-muted focus:border-emerald-500"
                    aria-label="Personal lesson notes"
                  />
                  <p className="mt-2 text-xs text-muted">
                    Notes are stored locally and remain available when you return on this device.
                  </p>
                </section>
              )}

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
                  className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-default disabled:opacity-60"
                >
                  {isCompleted ? "Completed ✓" : "Mark as complete"}
                </button>
              </div>

              <div className="mt-8 flex justify-end">
                <button
                  type="button"
                  onClick={goToNextLesson}
                  disabled={isLastLesson}
                  className="rounded-full border border-border px-6 py-3 text-sm font-medium transition hover:border-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next lesson →
                </button>
              </div>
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

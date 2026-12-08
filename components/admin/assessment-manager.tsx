"use client";

import { useState, type FormEvent } from "react";
import { DeleteContentButton } from "@/components/admin/delete-content-button";

type LessonItem = {
  id: string;
  title: string;
};

type ModuleItem = {
  id: string;
  title: string;
  lessons: LessonItem[];
};

type CourseItem = {
  id: string;
  name: string;
  modules: ModuleItem[];
};

type QuestionItem = {
  id: string;
  text: string;
  topic: string;
  difficulty: string;
  courseId: string;
  lessonId: string | null;
  course: { name: string };
};

type AssessmentItem = {
  id: string;
  title: string;
  type: string;
  passingScore: number;
  questionCount: number;
  isPublished: boolean;
  timeLimitMinutes?: number | null;
  course: { name: string };
  module: { title: string } | null;
  lesson: { title: string } | null;
  _count: { questions: number };
};

type AssessmentManagerProps = {
  initialCourses: CourseItem[];
  initialQuestions: QuestionItem[];
  initialAssessments: AssessmentItem[];
};

export function AssessmentManager({
  initialCourses,
  initialQuestions,
  initialAssessments,
}: AssessmentManagerProps) {
  const [assessments, setAssessments] = useState(initialAssessments);
  const [courseId, setCourseId] = useState(initialCourses[0]?.id ?? "");
  const [moduleId, setModuleId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("LESSON");
  const [passingScore, setPassingScore] = useState(100);
  const [questionCount, setQuestionCount] = useState(5);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleAnswers, setShuffleAnswers] = useState(true);
  const [isPublished, setIsPublished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function togglePublished(id: string, isPublished: boolean) {
    setError("");
    const response = await fetch(`/api/admin/assessments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(result.error || "Unable to update.");
      return;
    }
    setAssessments((items) => items.map((item) => (item.id === id ? { ...item, isPublished } : item)));
  }

  const selectedCourse = initialCourses.find(
    (course) => course.id === courseId
  );

  const availableModules = selectedCourse?.modules ?? [];

  const selectedModule = availableModules.find(
    (module) => module.id === moduleId
  );

  const availableLessons = selectedModule?.lessons ?? [];

  const availableQuestions = (() => {
    return initialQuestions.filter((question) => {
      if (question.courseId !== courseId) return false;

      if (type === "LESSON") {
        return (
          question.lessonId === null ||
          (lessonId !== "" && question.lessonId === lessonId)
        );
      }

      if (type === "PRACTICE") {
        const moduleLessonIds = new Set(
          (selectedModule?.lessons ?? []).map((lesson) => lesson.id)
        );

        return (
          question.lessonId === null ||
          (question.lessonId !== null &&
            moduleLessonIds.has(question.lessonId))
        );
      }

      return true;
    });
  })();

  const inputClass =
    "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-emerald-500";

  function toggleQuestion(questionId: string) {
    setSelectedQuestionIds((previous) =>
      previous.includes(questionId)
        ? previous.filter((id) => id !== questionId)
        : [...previous, questionId]
    );
  }

  function changeCourse(nextCourseId: string) {
    setCourseId(nextCourseId);
    setModuleId("");
    setLessonId("");
    setSelectedQuestionIds([]);
  }

  function changeType(nextType: string) {
    setType(nextType);
    setModuleId("");
    setLessonId("");
    setSelectedQuestionIds([]);
    setPassingScore(nextType === "MOCK" ? 90 : 100);
  }

  function changeModule(nextModuleId: string) {
    setModuleId(nextModuleId);
    setLessonId("");
    setSelectedQuestionIds([]);
  }

  function changeLesson(nextLessonId: string) {
    setLessonId(nextLessonId);
    setSelectedQuestionIds([]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          type,
          passingScore,
          questionCount,
          shuffleQuestions,
          shuffleAnswers,
          isPublished,
          courseId,
          moduleId: type === "LESSON" || type === "PRACTICE" ? moduleId : null,
          lessonId: type === "LESSON" ? lessonId : null,
          questionIds: selectedQuestionIds,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to create assessment.");
      }

      setAssessments((previous) => [result.assessment, ...previous]);
      setTitle("");
      setDescription("");
      setSelectedQuestionIds([]);
      setQuestionCount(5);
      setIsPublished(false);
      setMessage("Assessment created successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-10 grid items-start gap-8 xl:grid-cols-[1.1fr_0.9fr]">
      <section className="rounded-2xl border border-border bg-surface p-6 lg:p-8">
        <h2 className="text-xl font-semibold">Create an assessment</h2>
        <p className="mt-2 text-sm text-muted">
          Build lesson quizzes, module practice assessments and final mock exams.
        </p>

        {initialCourses.length === 0 ? (
          <p className="mt-6 rounded-xl border border-dashed border-border p-6 text-sm text-muted">
            Create a course before building an assessment.
          </p>
        ) : initialQuestions.length === 0 ? (
          <p className="mt-6 rounded-xl border border-dashed border-border p-6 text-sm text-muted">
            Add questions to your question bank before building an assessment.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-6">
            <label className="block text-sm font-medium">
              Assessment title *
              <input
                required
                maxLength={150}
                className={inputClass}
                placeholder="Example: Network Fundamentals Quiz"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>

            <label className="block text-sm font-medium">
              Description
              <textarea
                rows={3}
                maxLength={1000}
                className={inputClass}
                placeholder="Describe what this assessment covers..."
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Course *
                <select
                  className={inputClass}
                  value={courseId}
                  onChange={(event) => changeCourse(event.target.value)}
                >
                  {initialCourses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-medium">
                Assessment type
                <select
                  className={inputClass}
                  value={type}
                  onChange={(event) => changeType(event.target.value)}
                >
                  <option value="LESSON">Lesson assessment</option>
                  <option value="PRACTICE">Module practice quiz</option>
                  <option value="MOCK">Final mock exam</option>
                </select>
              </label>
            </div>

            {type === "LESSON" && (
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Module *
                  <select
                    required
                    className={inputClass}
                    value={moduleId}
                    onChange={(event) => changeModule(event.target.value)}
                  >
                    <option value="">Choose a module</option>
                    {availableModules.map((module) => (
                      <option key={module.id} value={module.id}>
                        {module.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium">
                  Lesson *
                  <select
                    required
                    className={inputClass}
                    value={lessonId}
                    onChange={(event) => changeLesson(event.target.value)}
                    disabled={!moduleId}
                  >
                    <option value="">Choose a lesson</option>
                    {availableLessons.map((lesson) => (
                      <option key={lesson.id} value={lesson.id}>
                        {lesson.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {type === "PRACTICE" && (
              <label className="block text-sm font-medium">
                Module *
                <select
                  required
                  className={inputClass}
                  value={moduleId}
                  onChange={(event) => changeModule(event.target.value)}
                >
                  <option value="">Choose a module</option>
                  {availableModules.map((module) => (
                    <option key={module.id} value={module.id}>
                      {module.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {type === "MOCK" && (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-muted">
                This exam is course-wide. Questions can come from any module
                and lesson in the course.
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Passing score (%)
                <input
                  required
                  type="number"
                  min={1}
                  max={100}
                  className={inputClass}
                  value={passingScore}
                  onChange={(event) =>
                    setPassingScore(Number(event.target.value))
                  }
                />
              </label>

              <label className="block text-sm font-medium">
                Questions to present
                <input
                  required
                  type="number"
                  min={1}
                  max={Math.max(selectedQuestionIds.length, 1)}
                  className={inputClass}
                  value={questionCount}
                  onChange={(event) =>
                    setQuestionCount(Number(event.target.value))
                  }
                />
              </label>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Select questions *</h3>
                <span className="text-xs text-muted">
                  {selectedQuestionIds.length} selected
                </span>
              </div>

              <p className="mt-1 text-xs text-muted">
                {type === "LESSON"
                  ? "Questions assigned to this lesson and general course questions are available."
                  : type === "PRACTICE"
                    ? "Questions assigned to this module and general course questions are available."
                    : "All questions in this course are available."}
              </p>

              <div className="mt-3 max-h-80 space-y-2 overflow-y-auto rounded-xl border border-border p-3">
                {type === "LESSON" && !lessonId ? (
                  <p className="p-4 text-sm text-muted">
                    Choose a module and lesson first.
                  </p>
                ) : type === "PRACTICE" && !moduleId ? (
                  <p className="p-4 text-sm text-muted">
                    Choose a module first.
                  </p>
                ) : availableQuestions.length === 0 ? (
                  <p className="p-4 text-sm text-muted">
                    No matching questions are available for this selection.
                  </p>
                ) : (
                  availableQuestions.map((question) => {
                    const checked = selectedQuestionIds.includes(question.id);

                    return (
                      <label
                        key={question.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                          checked
                            ? "border-emerald-500/40 bg-emerald-500/5"
                            : "border-border hover:border-emerald-500/30"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleQuestion(question.id)}
                          className="mt-1 h-4 w-4 accent-emerald-500"
                        />

                        <span className="min-w-0">
                          <span className="block text-sm font-medium">
                            {question.text}
                          </span>
                          <span className="mt-1 block text-xs text-muted">
                            {question.topic} · {question.difficulty}
                          </span>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>

              {selectedQuestionIds.length > 0 &&
                questionCount > selectedQuestionIds.length && (
                  <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                    Select at least {questionCount} questions or reduce the
                    number of questions to present.
                  </p>
                )}
            </div>

            <div className="space-y-3 rounded-xl border border-border p-4">
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(event) =>
                    setShuffleQuestions(event.target.checked)
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
                Randomize question order
              </label>

              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={shuffleAnswers}
                  onChange={(event) =>
                    setShuffleAnswers(event.target.checked)
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
                Randomize answer order
              </label>

              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(event) => setIsPublished(event.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                Publish assessment immediately
              </label>
            </div>

            {error && (
              <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
                {error}
              </p>
            )}

            {message && (
              <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={
                saving ||
                selectedQuestionIds.length === 0 ||
                questionCount > selectedQuestionIds.length ||
                (type === "LESSON" && (!moduleId || !lessonId)) ||
                (type === "PRACTICE" && !moduleId)
              }
              className="w-full rounded-md bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving assessment..." : "Create assessment"}
            </button>
          </form>
        )}
      </section>

      <section>
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Created assessments</h2>
            <p className="mt-1 text-sm text-muted">
              Assessments saved in your database.
            </p>
          </div>
          <span className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-semibold">
            {assessments.length}
          </span>
        </div>

        {assessments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="font-medium">No assessments yet</p>
            <p className="mt-2 text-sm text-muted">
              Your created assessments will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {assessments.map((assessment) => (
              <article
                key={assessment.id}
                className="rounded-2xl border border-border bg-surface p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {assessment.type === "MOCK"
                      ? `Mock exam${assessment.timeLimitMinutes ? ` · ${assessment.timeLimitMinutes} min` : ""}`
                      : assessment.type === "PRACTICE"
                        ? "Module practice quiz"
                        : "Lesson assessment"}
                  </span>

                  <button
                    type="button"
                    title={assessment.isPublished ? "Click to unpublish" : "Click to publish"}
                    onClick={() => togglePublished(assessment.id, !assessment.isPublished)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition hover:opacity-80 ${
                      assessment.isPublished
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "bg-surface-secondary text-muted"
                    }`}
                  >
                    {assessment.isPublished ? "Published · unpublish" : "Draft · publish"}
                  </button>
                </div>

                <h3 className="mt-4 font-semibold">{assessment.title}</h3>
                <p className="mt-1 text-sm text-muted">
                  {assessment.course.name}
                </p>

                {assessment.lesson && (
                  <p className="mt-2 text-xs text-muted">
                    Lesson: {assessment.lesson.title}
                  </p>
                )}

                {assessment.module && (
                  <p className="mt-2 text-xs text-muted">
                    Module: {assessment.module.title}
                  </p>
                )}

                <div className="mt-4">
                  <DeleteContentButton
                    endpoint={`/api/admin/assessments/${assessment.id}`}
                    confirmMessage={`Delete assessment "${assessment.title}"?`}
                    onDeleted={() => setAssessments((items) => items.filter((item) => item.id !== assessment.id))}
                  />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4">
                  <div>
                    <p className="text-lg font-semibold tabular-nums">
                      {assessment.passingScore}%
                    </p>
                    <p className="text-xs text-muted">Pass mark</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold tabular-nums">
                      {assessment.questionCount}
                    </p>
                    <p className="text-xs text-muted">To present</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold tabular-nums">
                      {assessment._count.questions}
                    </p>
                    <p className="text-xs text-muted">In question pool</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

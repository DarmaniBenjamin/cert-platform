"use client";

import { useMemo, useState, type FormEvent } from "react";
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

type AnswerOption = {
  id: string;
  text: string;
  isCorrect: boolean;
  /** Order questions: the item's place in the right order. */
  position?: number;
  /** Match questions: the item's partner. */
  match?: string | null;
};

type QuestionItem = {
  id: string;
  text: string;
  explanation: string;
  topic: string;
  difficulty: string;
  /** single, multi ("choose two"), order or match: see lib/assessments/kinds.ts. */
  kind?: string;
  course: { name: string };
  lesson: { title: string; moduleId?: string } | null;
  options: AnswerOption[];
};

type QuestionManagerProps = {
  initialCourses: CourseItem[];
  initialQuestions: QuestionItem[];
};

const emptyOptions = ["", "", "", ""];
const PAGE = 25;
const NO_LESSON = "__none";

export function QuestionManager({
  initialCourses,
  initialQuestions,
}: QuestionManagerProps) {
  const [questions, setQuestions] = useState(initialQuestions);
  const [courseId, setCourseId] = useState(
    initialCourses[0]?.id ?? ""
  );
  const [lessonId, setLessonId] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("Beginner");
  const [explanation, setExplanation] = useState("");
  const [options, setOptions] = useState(emptyOptions);
  const [correctAnswer, setCorrectAnswer] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const modules = initialCourses.flatMap((course) => course.modules);
  const lessonModule = useMemo(
    () => new Map(modules.flatMap((module) => module.lessons.map((lesson) => [lesson.title, module.id] as const))),
    [modules]
  );
  const filtered = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return questions.filter((question) => {
      const moduleId = question.lesson ? (question.lesson.moduleId ?? lessonModule.get(question.lesson.title) ?? "") : NO_LESSON;
      if (moduleFilter && moduleId !== moduleFilter) return false;
      if (difficultyFilter && question.difficulty !== difficultyFilter) return false;
      if (!words.length) return true;
      const haystack = [question.text, question.topic, question.explanation, question.lesson?.title ?? "", ...question.options.map((o) => o.text)].join(" ").toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [questions, search, moduleFilter, difficultyFilter, lessonModule]);
  const shown = filtered.slice(0, limit);

  const selectedCourse = initialCourses.find(
    (course) => course.id === courseId
  );

  const availableLessons =
    selectedCourse?.modules.flatMap((module) =>
      module.lessons.map((lesson) => ({
        ...lesson,
        moduleTitle: module.title,
      }))
    ) ?? [];

  const inputClass =
    "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-emerald-500";

  function updateOption(index: number, value: string) {
    setOptions((previous) =>
      previous.map((option, optionIndex) =>
        optionIndex === index ? value : option
      )
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/questions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: questionText,
          topic,
          difficulty,
          explanation,
          courseId,
          lessonId: lessonId || null,
          options: options.map((option, index) => ({
            text: option,
            isCorrect: index === correctAnswer,
          })),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save question.");
      }

      setQuestions((previous) => [
        result.question,
        ...previous,
      ]);

      setQuestionText("");
      setTopic("");
      setDifficulty("Beginner");
      setExplanation("");
      setOptions(emptyOptions);
      setCorrectAnswer(0);
      setLessonId("");
      setMessage("Question saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          <span className="font-semibold text-foreground">{questions.length}</span> questions in this course
        </p>
        <button
          type="button"
          onClick={() => setShowForm((value) => !value)}
          aria-expanded={showForm}
          className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
        >
          {showForm ? "Close" : "+ New question"}
        </button>
      </div>

      {showForm && (
        <section className="rounded-md border border-border bg-surface p-6 lg:p-8">
          <h2 className="text-xl font-semibold">Create a question</h2>
          <p className="mt-2 text-sm text-muted">Add a question and its four possible answers.</p>
        {initialCourses.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-border p-6">
              <p className="font-medium">No courses available</p>
              <p className="mt-2 text-sm text-muted">
                Create a course before adding questions.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-7 space-y-6">
              <label className="block text-sm font-medium">
                Course *
                <select
                  required
                  className={inputClass}
                  value={courseId}
                  onChange={(event) => {
                    setCourseId(event.target.value);
                    setLessonId("");
                  }}
                >
                  {initialCourses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-medium">
                Lesson
                <select
                  className={inputClass}
                  value={lessonId}
                  onChange={(event) => setLessonId(event.target.value)}
                >
                  <option value="">General course question</option>
                  {availableLessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {lesson.moduleTitle} — {lesson.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-medium">
                Question *
                <textarea
                  required
                  rows={4}
                  maxLength={2000}
                  className={inputClass}
                  placeholder="Enter your question..."
                  value={questionText}
                  onChange={(event) =>
                    setQuestionText(event.target.value)
                  }
                />
              </label>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Topic *
                  <input
                    required
                    maxLength={120}
                    className={inputClass}
                    placeholder="Example: IPv4 Addressing"
                    value={topic}
                    onChange={(event) => setTopic(event.target.value)}
                  />
                </label>

                <label className="block text-sm font-medium">
                  Difficulty
                  <select
                    className={inputClass}
                    value={difficulty}
                    onChange={(event) =>
                      setDifficulty(event.target.value)
                    }
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </label>
              </div>

              <div>
                <div className="mb-3">
                  <h3 className="text-sm font-semibold">
                    Answer choices *
                  </h3>
                  <p className="mt-1 text-xs text-muted">
                    Select the radio button beside the correct answer.
                  </p>
                </div>

                <div className="space-y-3">
                  {options.map((option, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-3"
                    >
                      <input
                        type="radio"
                        name="correct-answer"
                        aria-label={`Option ${index + 1} is correct`}
                        checked={correctAnswer === index}
                        onChange={() => setCorrectAnswer(index)}
                        className="h-4 w-4 accent-emerald-500"
                      />

                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-sm font-semibold text-muted">
                        {String.fromCharCode(65 + index)}
                      </div>

                      <input
                        required
                        maxLength={500}
                        className="min-w-0 flex-1 rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-emerald-500"
                        placeholder={`Answer ${String.fromCharCode(65 + index)}`}
                        value={option}
                        onChange={(event) =>
                          updateOption(index, event.target.value)
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>

              <label className="block text-sm font-medium">
                Explanation *
                <textarea
                  required
                  rows={4}
                  maxLength={3000}
                  className={inputClass}
                  placeholder="Explain why the correct answer is right..."
                  value={explanation}
                  onChange={(event) =>
                    setExplanation(event.target.value)
                  }
                />
              </label>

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
                disabled={saving}
                className="w-full rounded-md bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving question..." : "Save question"}
              </button>
            </form>
          )}
        </section>
      )}
      {!showForm && message && <p className="rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}

      <section>
        <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 border-b border-border bg-background/95 px-1 py-3 backdrop-blur">
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search questions, answers, topics…"
            aria-label="Search questions"
            className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-emerald-500 sm:min-w-[16rem]"
          />
          <select
            value={moduleFilter}
            onChange={(event) => {
              setModuleFilter(event.target.value);
              setLimit(PAGE);
            }}
            aria-label="Module"
            className="max-w-[16rem] rounded-md border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="">All modules</option>
            {modules.map((module, index) => (
              <option key={module.id} value={module.id}>
                {index + 1}. {module.title}
              </option>
            ))}
            <option value={NO_LESSON}>Not linked to a lesson (exam questions)</option>
          </select>
          <select
            value={difficultyFilter}
            onChange={(event) => {
              setDifficultyFilter(event.target.value);
              setLimit(PAGE);
            }}
            aria-label="Difficulty"
            className="rounded-md border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="">Any difficulty</option>
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
          <span className="ml-auto font-mono text-xs text-muted">
            {filtered.length === questions.length ? `${questions.length} questions` : `${filtered.length} of ${questions.length}`}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-4 rounded-md border border-dashed border-border p-10 text-center">
            <p className="font-medium">{questions.length ? "No questions match" : "No questions yet"}</p>
            <p className="mt-2 text-sm text-muted">{questions.length ? "Try other words or clear the filters." : "Your saved questions will appear here."}</p>
          </div>
        ) : (
          <ul className="divide-y divide-border border-b border-border">
            {shown.map((question) => {
              const isOpen = open === question.id;
              return (
                <li key={question.id}>
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : question.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start gap-3 py-3 text-left transition hover:bg-surface/60"
                  >
                    <span className={`mt-1 text-[0.625rem] text-muted transition ${isOpen ? "rotate-90" : ""}`} aria-hidden>
                      ▶
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-medium leading-6 ${isOpen ? "" : "line-clamp-2"}`}>{question.text}</span>
                      <span className="mt-1 block truncate text-xs text-muted">
                        {question.lesson ? question.lesson.title : "Exam question"} · {question.topic}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 font-mono text-[0.625rem] uppercase ${
                        question.difficulty === "Advanced"
                          ? "bg-red-500/10 text-red-600 dark:text-red-400"
                          : question.difficulty === "Intermediate"
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                            : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {question.difficulty}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="mb-4 ml-6 space-y-3">
                      {question.kind && question.kind !== "single" && (
                        <p className="text-xs text-muted">
                          {question.kind === "multi" ? "Choose-several question" : question.kind === "order" ? "Put-in-order question: shown in the right order" : "Match question: each item and its partner"}
                          {" · used in practice exams, edited in the course's content files"}
                        </p>
                      )}
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(question.kind === "order" ? [...question.options].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)) : question.options).map((option, index) => (
                          <div
                            key={option.id}
                            className={`rounded border px-3 py-2 text-sm ${
                              option.isCorrect || question.kind === "order" || question.kind === "match" ? "border-emerald-500/40 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300" : "border-border text-muted"
                            }`}
                          >
                            {question.kind === "order" ? index + 1 : String.fromCharCode(65 + index)}. {option.text}
                            {question.kind === "match" && option.match ? ` → ${option.match}` : option.isCorrect && " ✓"}
                          </div>
                        ))}
                      </div>
                      <p className="rounded bg-surface-secondary p-3 text-sm leading-6 text-muted">
                        <span className="font-semibold text-foreground">Why: </span>
                        {question.explanation}
                      </p>
                      <DeleteContentButton
                        endpoint={`/api/admin/questions/${question.id}`}
                        confirmMessage="Delete this question from the question bank?"
                        onDeleted={() => setQuestions((items) => items.filter((item) => item.id !== question.id))}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {filtered.length > limit && (
          <button
            type="button"
            onClick={() => setLimit((value) => value + PAGE)}
            className="mt-4 w-full rounded-md border border-border py-2.5 text-sm font-medium text-muted transition hover:border-emerald-500/40 hover:text-foreground"
          >
            Show {Math.min(PAGE, filtered.length - limit)} more ({filtered.length - limit} left)
          </button>
        )}
      </section>
    </div>
  );
}

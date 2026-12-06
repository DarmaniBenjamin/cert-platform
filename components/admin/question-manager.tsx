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

type AnswerOption = {
  id: string;
  text: string;
  isCorrect: boolean;
};

type QuestionItem = {
  id: string;
  text: string;
  explanation: string;
  topic: string;
  difficulty: string;
  course: { name: string };
  lesson: { title: string } | null;
  options: AnswerOption[];
};

type QuestionManagerProps = {
  initialCourses: CourseItem[];
  initialQuestions: QuestionItem[];
};

const emptyOptions = ["", "", "", ""];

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
    <div className="mt-10 grid items-start gap-8 xl:grid-cols-[1.1fr_0.9fr]">
      <section className="rounded-2xl border border-border bg-surface p-6 lg:p-8">
        <div>
          <h2 className="text-xl font-semibold">Create a question</h2>
          <p className="mt-2 text-sm text-muted">
            Add a question and its four possible answers.
          </p>
        </div>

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
              className="w-full rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving question..." : "Save question"}
            </button>
          </form>
        )}
      </section>

      <section>
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Saved questions</h2>
            <p className="mt-1 text-sm text-muted">
              Questions currently stored in your database.
            </p>
          </div>

          <span className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-semibold">
            {questions.length}
          </span>
        </div>

        {questions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="font-medium">No questions yet</p>
            <p className="mt-2 text-sm text-muted">
              Your saved questions will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {questions.map((question) => (
              <article
                key={question.id}
                className="rounded-2xl border border-border bg-surface p-5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {question.course.name}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-3 py-1 text-xs text-muted">
                    {question.difficulty}
                  </span>
                </div>

                <h3 className="mt-4 font-semibold leading-6">
                  {question.text}
                </h3>

                <p className="mt-2 text-xs text-muted">
                  Topic: {question.topic}
                </p>

                {question.lesson && (
                  <p className="mt-1 text-xs text-muted">
                    Lesson: {question.lesson.title}
                  </p>
                )}

                <div className="mt-4 space-y-2">
                  {question.options.map((option, index) => (
                    <div
                      key={option.id}
                      className={`rounded-lg border px-3 py-2 text-sm ${
                        option.isCorrect
                          ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300"
                          : "border-border text-muted"
                      }`}
                    >
                      {String.fromCharCode(65 + index)}. {option.text}
                      {option.isCorrect && " ✓"}
                    </div>
                  ))}
                </div>

                <div className="mt-4">
                  <DeleteContentButton
                    endpoint={`/api/admin/questions/${question.id}`}
                    confirmMessage="Delete this question from the question bank?"
                    onDeleted={() => setQuestions((items) => items.filter((item) => item.id !== question.id))}
                  />
                </div>

                <div className="mt-4 rounded-xl bg-surface-secondary p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Explanation
                  </p>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    {question.explanation}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

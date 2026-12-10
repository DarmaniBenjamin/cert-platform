"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { playSound } from "@/components/ui/sounds";
import { QuestionText } from "@/components/learning/question-text";
import { GlossaryText } from "@/components/ui/glossary-term";

type AssessmentQuestion = {
  id: string;
  text: string;
  options: { id: string; text: string }[];
};

type Assessment = {
  id: string;
  title: string;
  description: string | null;
  type: string;
  passingScore: number;
  questions: AssessmentQuestion[];
};

type Result = {
  score: number;
  correctCount: number;
  totalQuestions: number;
  passingScore: number;
  passed: boolean;
  results: {
    questionId: string;
    question: string;
    selectedOptionText: string | null;
    correctOptionText: string;
    isCorrect: boolean;
    explanation: string;
  }[];
};

export function AssessmentRunner({
  slug,
  assessmentId,
}: {
  slug: string;
  assessmentId: string;
}) {
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const endpoint = `/api/courses/${slug}/assessments/${assessmentId}`;
  const answeredCount = assessment
    ? assessment.questions.filter((question) => Boolean(answers[question.id])).length
    : 0;
  const completion = assessment?.questions.length
    ? Math.round((answeredCount / assessment.questions.length) * 100)
    : 0;

  useEffect(() => {
    let active = true;

    fetch(endpoint)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load assessment.");
        return data.assessment as Assessment;
      })
      .then((data) => {
        if (active) setAssessment(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load assessment.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [endpoint]);

  async function submitAssessment() {
    if (!assessment || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: assessment.questions.map((question) => ({
            questionId: question.id,
            optionId: answers[question.id],
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit assessment.");
      }

      setResult(data.result as Result);
      if ((data.result as Result).passed) playSound("complete");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit assessment.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="py-20 text-center text-sm text-muted">Loading assessment...</p>;
  }

  if (error && !assessment) {
    return <p className="py-20 text-center text-sm text-red-500">{error}</p>;
  }

  if (!assessment) return null;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center gap-5">
        <Link href={`/courses/${slug}/learn`} className="text-sm text-muted hover:text-primary">
          ← Back to learning
        </Link>
        <Link
          href={`/courses/${slug}/assessments`}
          className="text-sm text-muted hover:text-primary"
        >
          All assessments
        </Link>
      </div>

      <div className="mt-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600">
          {assessment.type === "MOCK" ? "Mock examination" : assessment.type === "PRACTICE" ? "Practice assessment" : "Lesson assessment"}
        </p>
        <h1 className="mt-3 text-3xl font-semibold">{assessment.title}</h1>
        {assessment.description && <p className="mt-3 text-sm leading-7 text-muted">{assessment.description}</p>}
        <p className="mt-4 text-xs text-muted">
          {assessment.questions.length} questions · Passing score: {assessment.passingScore}%
        </p>

        {!result && (
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Assessment progress</span>
              <span>{answeredCount} of {assessment.questions.length} answered ({completion}%)</span>
            </div>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-surface-secondary"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={completion}
              aria-label="Assessment completion"
            >
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${completion}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {result ? (
        <section className="mt-10">
          <div className="rounded-2xl border border-border bg-surface p-8 text-center">
            <p className="text-sm text-muted">Your score</p>
            <p className="mt-2 text-5xl font-bold tabular-nums">{result.score}%</p>
            <p className={`mt-3 text-sm font-semibold ${result.passed ? "text-emerald-600" : "text-amber-600"}`}>
              {result.passed ? "Assessment passed" : "Not passed yet"}
            </p>
            <p className="mt-2 text-sm text-muted">
              {result.correctCount} out of {result.totalQuestions} correct · Required: {result.passingScore}%
            </p>
          </div>

          <h2 className="mt-10 text-xl font-semibold">Answer review</h2>
          <div className="mt-5 space-y-4">
            {result.results.map((item, index) => (
              <article key={item.questionId} className="rounded-2xl border border-border bg-surface p-6">
                <p className="text-xs font-semibold text-muted">QUESTION {index + 1}</p>
                <QuestionText text={item.question} className="mt-2 font-medium" />
                <p className={`mt-4 text-sm font-semibold ${item.isCorrect ? "text-emerald-600" : "text-red-500"}`}>
                  {item.isCorrect ? "Correct" : "Incorrect"}
                </p>
                <p className="mt-2 text-sm text-muted">Your answer: {item.selectedOptionText}</p>
                {!item.isCorrect && <p className="mt-2 text-sm text-muted">Correct answer: {item.correctOptionText}</p>}
                <p className="mt-3 border-t border-border pt-3 text-sm leading-7 text-muted">
                  <GlossaryText text={item.explanation} />
                </p>
              </article>
            ))}
          </div>

          <Link
            href={`/courses/${slug}/assessments`}
            className="mt-5 inline-flex rounded-md border border-border px-6 py-3 text-sm font-medium hover:border-emerald-500/40"
          >
            Return to assessments
          </Link>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-8 rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Try again
          </button>
        </section>
      ) : (
        <section className="mt-10 space-y-5">
          <div className="rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm font-semibold">Question navigator</p>
            <p className="mt-1 text-xs text-muted">
              Select a number to jump to that question.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {assessment.questions.map((question, index) => {
                const answered = Boolean(answers[question.id]);

                return (
                  <button
                    key={question.id}
                    type="button"
                    onClick={() => {
                      document
                        .getElementById(`assessment-question-${question.id}`)
                        ?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    aria-label={`Go to question ${index + 1}${answered ? ", answered" : ", unanswered"}`}
                    className={`flex h-10 w-10 items-center justify-center rounded-lg border text-xs font-semibold transition ${
                      answered
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-600"
                        : "border-border text-muted hover:border-emerald-500/50"
                    }`}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {assessment.questions.map((question, index) => (
            <article
              key={question.id}
              id={`assessment-question-${question.id}`}
              className="scroll-mt-24 rounded-2xl border border-border bg-surface p-6"
            >
              <p className="text-xs font-semibold text-muted">QUESTION {index + 1} OF {assessment.questions.length}</p>
              <QuestionText text={question.text} className="mt-3 text-base font-semibold leading-7" />
              <div className="mt-5 space-y-3">
                {question.options.map((option) => (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition ${
                      answers[question.id] === option.id
                        ? "border-emerald-500 bg-emerald-500/5"
                        : "border-border hover:border-emerald-500/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name={question.id}
                      value={option.id}
                      checked={answers[question.id] === option.id}
                      onChange={() => setAnswers((previous) => ({ ...previous, [question.id]: option.id }))}
                      className="mt-0.5 accent-emerald-500"
                    />
                    <span>{option.text}</span>
                  </label>
                ))}
              </div>
            </article>
          ))}

          {error && <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-500">{error}</p>}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
            <p className="text-sm text-muted">
              {answeredCount} of {assessment.questions.length} answered
            </p>
            <button
              type="button"
              onClick={submitAssessment}
              disabled={submitting || Object.keys(answers).length !== assessment.questions.length}
              className="rounded-md bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit assessment"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

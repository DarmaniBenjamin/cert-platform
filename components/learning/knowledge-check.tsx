
"use client";

import { useState } from "react";
import Link from "next/link";

const questions = [
  {
    id: 1,
    question: "What is the primary purpose of a computer network?",
    options: [
      "To increase the physical size of a computer",
      "To allow devices to communicate and share resources",
      "To prevent computers from accessing the internet",
      "To replace the operating system",
    ],
    correctAnswer: 1,
    explanation:
      "A computer network connects devices so they can communicate, exchange data, and share resources such as files, printers, and internet access.",
  },
  {
    id: 2,
    question: "Which type of network typically covers a small geographical area such as an office or home?",
    options: [
      "WAN",
      "MAN",
      "LAN",
      "PAN",
    ],
    correctAnswer: 2,
    explanation:
      "A Local Area Network (LAN) connects devices within a limited geographical area, such as a home, office, or school.",
  },
  {
    id: 3,
    question: "Which networking device primarily forwards Ethernet frames using MAC addresses?",
    options: [
      "Router",
      "Switch",
      "Modem",
      "Firewall",
    ],
    correctAnswer: 1,
    explanation:
      "An Ethernet switch learns MAC addresses and uses its MAC address table to forward frames to the appropriate ports.",
  },
  {
    id: 4,
    question: "Which device is primarily responsible for forwarding traffic between different IP networks?",
    options: [
      "Switch",
      "Hub",
      "Router",
      "Wireless access point",
    ],
    correctAnswer: 2,
    explanation:
      "A router forwards packets between different IP networks using routing information.",
  },
  {
    id: 5,
    question: "What does WAN stand for?",
    options: [
      "Wireless Access Network",
      "Wide Area Network",
      "Wired Application Node",
      "Web Access Network",
    ],
    correctAnswer: 1,
    explanation:
      "WAN stands for Wide Area Network. It connects networks across large geographical areas, often between cities, countries, or continents.",
  },
];

export function KnowledgeCheck() {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const correctCount = questions.filter(
    (question) => answers[question.id] === question.correctAnswer
  ).length;

  const score = Math.round((correctCount / questions.length) * 100);
  const passed = submitted && score === 100;

  function selectAnswer(questionId: number, answerIndex: number) {
    if (submitted) return;

    setAnswers((previous) => ({
      ...previous,
      [questionId]: answerIndex,
    }));
  }

  function submitAnswers() {
    if (Object.keys(answers).length !== questions.length) return;

    setSubmitted(true);
  }

  function retryAssessment() {
    setAnswers({});
    setSubmitted(false);
  }

  return (
    <main className="min-h-screen bg-background px-5 py-10 text-foreground sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/courses/ccna/learn"
          className="text-sm text-muted transition hover:text-primary"
        >
          ← Back to CCNA lessons
        </Link>

        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            CCNA · Knowledge Check
          </p>

          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            Networking Fundamentals
          </h1>

          <p className="mt-3 leading-7 text-muted">
            Test your understanding of basic networking concepts and
            networking devices. Answer all five questions to complete
            this assessment.
          </p>
        </div>

        <div className="mt-8 rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted">Questions answered</span>
            <span className="text-sm font-semibold">
              {Object.keys(answers).length} / {questions.length}
            </span>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-secondary">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{
                width: `${(Object.keys(answers).length / questions.length) * 100}%`,
              }}
            />
          </div>

          <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm">
            <span className="text-muted">Passing requirement</span>
            <span className="font-semibold text-primary">100%</span>
          </div>
        </div>

        <div className="mt-8 space-y-6">
          {questions.map((question, questionIndex) => {
            const selectedAnswer = answers[question.id];
            const isCorrect =
              selectedAnswer === question.correctAnswer;

            return (
              <section
                key={question.id}
                className="rounded-2xl border border-border bg-surface p-6"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Question {questionIndex + 1}
                </p>

                <h2 className="mt-3 text-lg font-semibold leading-7">
                  {question.question}
                </h2>

                <div className="mt-5 space-y-3">
                  {question.options.map((option, optionIndex) => {
                    const isSelected = selectedAnswer === optionIndex;
                    const isCorrectOption =
                      question.correctAnswer === optionIndex;

                    let optionStyle =
                      "border-border bg-background hover:border-primary/50";

                    if (isSelected && !submitted) {
                      optionStyle =
                        "border-primary bg-primary/10";
                    }

                    if (submitted && isCorrectOption) {
                      optionStyle =
                        "border-emerald-500 bg-emerald-500/10";
                    } else if (
                      submitted &&
                      isSelected &&
                      !isCorrect
                    ) {
                      optionStyle =
                        "border-red-500 bg-red-500/10";
                    }

                    return (
                      <button
                        key={optionIndex}
                        type="button"
                        disabled={submitted}
                        onClick={() =>
                          selectAnswer(question.id, optionIndex)
                        }
                        className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left text-sm transition ${optionStyle} disabled:cursor-default`}
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border text-xs font-semibold">
                          {String.fromCharCode(65 + optionIndex)}
                        </span>

                        <span className="flex-1">{option}</span>

                        {submitted && isCorrectOption && (
                          <span className="font-semibold text-emerald-500">
                            ✓
                          </span>
                        )}

                        {submitted &&
                          isSelected &&
                          !isCorrect && (
                            <span className="font-semibold text-red-500">
                              ✕
                            </span>
                          )}
                      </button>
                    );
                  })}
                </div>

                {submitted && (
                  <div className="mt-5 rounded-xl border border-border bg-surface-secondary p-4">
                    <p
                      className={`text-sm font-semibold ${
                        isCorrect ? "text-emerald-500" : "text-red-500"
                      }`}
                    >
                      {isCorrect ? "Correct answer!" : "Incorrect answer"}
                    </p>

                    <p className="mt-2 text-sm leading-7 text-muted">
                      {question.explanation}
                    </p>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {!submitted ? (
          <button
            type="button"
            onClick={submitAnswers}
            disabled={Object.keys(answers).length !== questions.length}
            className="mt-8 w-full rounded-full bg-primary px-6 py-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Submit assessment
          </button>
        ) : (
          <section className="mt-8 rounded-2xl border border-border bg-surface p-7 text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-muted">
              Your result
            </p>

            <p className="mt-3 text-5xl font-bold tabular-nums">
              {score}%
            </p>

            <p className="mt-3 text-sm text-muted">
              {correctCount} out of {questions.length} answers correct
            </p>

            {passed ? (
              <>
                <p className="mt-5 font-semibold text-emerald-500">
                  Assessment passed!
                </p>
                <p className="mt-2 text-sm text-muted">
                  Excellent work. You achieved the required 100%.
                </p>
              </>
            ) : (
              <>
                <p className="mt-5 font-semibold text-red-500">
                  Not passed yet
                </p>
                <p className="mt-2 text-sm text-muted">
                  Review the explanations and retry. You need 100% to pass.
                </p>
              </>
            )}

            <button
              type="button"
              onClick={retryAssessment}
              className="mt-7 rounded-full bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            >
              Try again
            </button>
          </section>
        )}
      </div>
    </main>
  );
}

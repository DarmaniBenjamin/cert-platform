/** How a student has done on a quiz so far: passed at any attempt, best score, latest score. */
export type QuizStatus = { passed: boolean; best: number; last: number };

/** A module's practice quiz as shown in the lesson list. */
export function toQuiz(
  assessment: { id: string; title: string; questionCount: number; _count: { questions: number } } | undefined,
  status: QuizStatus | null = null
) {
  if (!assessment || assessment._count.questions === 0) return null;
  return {
    id: assessment.id,
    title: assessment.title,
    // A quiz draws questionCount questions from its pool, never more than the pool holds.
    questionCount: Math.min(assessment.questionCount, assessment._count.questions),
    status,
  };
}

/** Sums up a student's attempts (newest first) at each quiz. */
export function quizStatuses(attempts: { assessmentId: string; score: number; passed: boolean }[]) {
  const statuses = new Map<string, QuizStatus>();
  for (const attempt of attempts) {
    const status = statuses.get(attempt.assessmentId);
    if (!status) statuses.set(attempt.assessmentId, { passed: attempt.passed, best: attempt.score, last: attempt.score });
    else {
      status.passed ||= attempt.passed;
      status.best = Math.max(status.best, attempt.score);
    }
  }
  return statuses;
}

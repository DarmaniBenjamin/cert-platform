/** A module's practice quiz as shown in the lesson list. */
export function toQuiz(
  assessment: { id: string; title: string; questionCount: number; _count: { questions: number } } | undefined
) {
  if (!assessment || assessment._count.questions === 0) return null;
  return {
    id: assessment.id,
    title: assessment.title,
    // A quiz draws questionCount questions from its pool, never more than the pool holds.
    questionCount: Math.min(assessment.questionCount, assessment._count.questions),
  };
}

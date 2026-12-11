/**
 * Question formats beyond plain multiple choice, as on the real CCNA:
 *
 * - single: one correct answer. The answer is the option id.
 * - multi:  "Choose two" (or three). The answer is the chosen option ids joined by commas.
 * - order:  put the items in the right order. The answer is the option ids in the chosen order,
 *           joined by commas; an empty place is left blank ("a,,c").
 * - match:  drag each item to its partner. The answer is "itemId=targetId" pairs joined by commas.
 *           Target ids are codes made on the server, so the page can't tell which target belongs
 *           to which item.
 *
 * Shared by the server (checking and grading) and the exam page (showing and answering).
 */
export const QUESTION_KINDS = ["single", "multi", "order", "match"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export const isQuestionKind = (value: unknown): value is QuestionKind => QUESTION_KINDS.includes(value as QuestionKind);

/** A question as the exam page gets it: nothing says which answers are right. */
export type PresentedQuestion = {
  id: string;
  text: string;
  domain: string | null;
  kind: QuestionKind;
  options: { id: string; text: string }[];
  /** multi: how many to choose. */
  pick?: number;
  /** match: what the items are matched to, in a shuffled order. */
  targets?: { id: string; text: string }[];
};

export const splitAnswer = (answer: string | undefined) => (answer ? answer.split(",") : []);

/** match: the answer as { itemId: targetId }. */
export function matchPairs(answer: string | undefined) {
  const pairs: Record<string, string> = {};
  for (const part of splitAnswer(answer)) {
    const [item, target] = part.split("=");
    if (item && target) pairs[item] = target;
  }
  return pairs;
}

export const writeMatch = (pairs: Record<string, string>) =>
  Object.entries(pairs)
    .filter(([, target]) => target)
    .map(([item, target]) => `${item}=${target}`)
    .join(",");

/** Whether a question has been fully answered (a half-finished order or match doesn't count). */
export function isComplete(question: Pick<PresentedQuestion, "kind" | "options" | "pick">, answer: string | undefined) {
  if (!answer) return false;
  switch (question.kind) {
    case "multi":
      return splitAnswer(answer).length === (question.pick ?? 2);
    case "order": {
      const list = splitAnswer(answer);
      return list.length === question.options.length && list.every(Boolean);
    }
    case "match":
      return Object.keys(matchPairs(answer)).length === question.options.length;
    default:
      return true;
  }
}

/** The instruction shown above the answers. */
export function kindInstruction(question: Pick<PresentedQuestion, "kind" | "pick">) {
  switch (question.kind) {
    case "multi":
      return `Choose ${["", "one", "two", "three", "four"][question.pick ?? 2] ?? question.pick}.`;
    case "order":
      return "Put these in the correct order: drag them into the numbered places, or tap them in order.";
    case "match":
      return "Match each item on the left to the correct answer: drag the answers into place, or choose from each list.";
    default:
      return null;
  }
}

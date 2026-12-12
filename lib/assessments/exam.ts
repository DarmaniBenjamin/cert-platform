import "server-only";
import { randomInt } from "node:crypto";
import { matchPairs, splitAnswer, type PresentedQuestion, type QuestionKind } from "@/lib/assessments/kinds";

/**
 * Helpers shared by assessments and mock exams: drawing questions, ordering
 * answers and grading.
 */

/** "1.0" for a question linked to objective 1.2.a. Uses the first objective that has a code. */
export function domainOfCodes(codes: string[]) {
  const first = codes.find((code) => /^\d+/.test(code));
  return first ? `${first.split(".")[0]}.0` : null;
}

/** Fisher–Yates with a cryptographic random source. */
export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1);
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

/** A fixed order for a seed: the same seed always gives the same order. */
export function stableOrder<T>(items: T[], seed: string, getId: (item: T) => string): T[] {
  const hash = (value: string) => {
    let result = 2166136261;
    for (let index = 0; index < value.length; index++) {
      result ^= value.charCodeAt(index);
      result = Math.imul(result, 16777619);
    }
    return result >>> 0;
  };
  return [...items].sort((a, b) => hash(`${seed}:${getId(a)}`) - hash(`${seed}:${getId(b)}`) || getId(a).localeCompare(getId(b)));
}

export function parseWeights(value: string | null | undefined): Record<string, number> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    const weights: Record<string, number> = {};
    for (const [code, weight] of Object.entries(parsed)) if (typeof weight === "number" && weight > 0) weights[code] = weight;
    return Object.keys(weights).length ? weights : null;
  } catch {
    return null;
  }
}

/**
 * How many questions to take from each domain. Shares follow the weights; a
 * domain with too few questions gives its spare places to the others.
 */
export function quotas(count: number, weights: Record<string, number>, available: Record<string, number>) {
  const result: Record<string, number> = {};
  let remaining = Math.min(count, Object.keys(weights).reduce((sum, code) => sum + (available[code] ?? 0), 0));
  let open = Object.keys(weights).filter((code) => (available[code] ?? 0) > 0);
  for (const code of Object.keys(weights)) result[code] = 0;
  while (remaining > 0 && open.length) {
    const total = open.reduce((sum, code) => sum + weights[code], 0);
    const shares = open.map((code) => ({ code, exact: (remaining * weights[code]) / total }));
    let handed = 0;
    for (const share of shares) {
      const room = (available[share.code] ?? 0) - result[share.code];
      const take = Math.min(room, Math.floor(share.exact));
      result[share.code] += take;
      handed += take;
    }
    // Places left by rounding go to the largest remainders that still have room.
    for (const share of shares.sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
      if (handed >= remaining) break;
      if (result[share.code] < (available[share.code] ?? 0)) {
        result[share.code] += 1;
        handed += 1;
      }
    }
    remaining -= handed;
    open = open.filter((code) => result[code] < (available[code] ?? 0));
    if (handed === 0) break;
  }
  return result;
}

/** A random draw of count questions; with weights, spread across domains by them. */
export function drawQuestions<T extends { id: string; domain: string | null }>(pool: T[], count: number, weights: Record<string, number> | null): T[] {
  if (!weights) return shuffle(pool).slice(0, count);
  const byDomain = new Map<string, T[]>();
  for (const question of pool) {
    if (!question.domain || !(question.domain in weights)) continue;
    byDomain.set(question.domain, [...(byDomain.get(question.domain) ?? []), question]);
  }
  const available = Object.fromEntries([...byDomain].map(([code, list]) => [code, list.length]));
  const take = quotas(count, weights, available);
  return shuffle(Object.entries(take).flatMap(([code, n]) => shuffle(byDomain.get(code) ?? []).slice(0, n)));
}

export type GradableOption = { id: string; text: string; isCorrect: boolean; position: number; match: string | null; why: string | null };

/** One option of a single or choose-several question in the answer review: whether it was right, picked, and why. */
export type ReviewChoice = { text: string; correct: boolean; picked: boolean; why: string | null };

export type GradableQuestion = {
  id: string;
  text: string;
  explanation: string;
  domain: string | null;
  kind: QuestionKind;
  options: GradableOption[];
};

/**
 * Match targets get a code that only the server can work out from the item it belongs to,
 * so the page can't pair items with targets by looking at ids. The salt never leaves the server.
 */
const TARGET_SALT = process.env.LAB_FLAG_SECRET?.trim() || "passpath-match-targets";
function fnv(value: string) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}
export const targetId = (seed: string, optionId: string) => `t${fnv(`${TARGET_SALT}:${seed}:${optionId}`).toString(36)}${fnv(`${optionId}:${seed}:${TARGET_SALT}`).toString(36)}`;

const correctOrder = (question: GradableQuestion) => [...question.options].sort((a, b) => a.position - b.position);

/** The question as the student sees it: nothing marks the right answers. */
export function presentQuestion(question: GradableQuestion, seed: string, shuffleAnswers: boolean): PresentedQuestion {
  const options = question.options.map(({ id, text }) => ({ id, text }));
  const base = { id: question.id, text: question.text, domain: question.domain, kind: question.kind };
  const mixed = stableOrder(options, `${seed}:${question.id}`, (o) => o.id);
  switch (question.kind) {
    case "multi":
      return { ...base, options: shuffleAnswers ? mixed : options, pick: question.options.filter((o) => o.isCorrect).length };
    case "order":
      // Always mixed: the stored order is the answer.
      return { ...base, options: mixed };
    case "match": {
      const targets = question.options.map((o) => ({ id: targetId(seed, o.id), text: o.match ?? "" }));
      return { ...base, options, targets: stableOrder(targets, `${seed}:${question.id}:targets`, (t) => t.id) };
    }
    default:
      return { ...base, options: shuffleAnswers ? mixed : options };
  }
}

/** Whether an answer is well formed for its question (only its own options and targets). Blank is fine. */
export function validAnswer(question: GradableQuestion, answer: string, seed: string) {
  const ids = new Set(question.options.map((o) => o.id));
  switch (question.kind) {
    case "multi": {
      const list = splitAnswer(answer);
      return list.length <= question.options.length && new Set(list).size === list.length && list.every((id) => ids.has(id));
    }
    case "order": {
      const list = splitAnswer(answer);
      const filled = list.filter(Boolean);
      return list.length <= question.options.length && new Set(filled).size === filled.length && filled.every((id) => ids.has(id));
    }
    case "match": {
      const targets = new Set(question.options.map((o) => targetId(seed, o.id)));
      const pairs = Object.entries(matchPairs(answer));
      return pairs.length === splitAnswer(answer).length && pairs.every(([item, target]) => ids.has(item) && targets.has(target));
    }
    default:
      return ids.has(answer);
  }
}

/**
 * Every option of a single or choose-several question, in the order the course wrote them, with
 * its reason. Only sent once the answers are in. Empty when no option has a reason yet, so the
 * review keeps its shorter form.
 */
function choicesOf(question: GradableQuestion, picked: Set<string>): ReviewChoice[] {
  if (!question.options.some((o) => o.why)) return [];
  return question.options.map((o) => ({ text: o.text, correct: o.isCorrect, picked: picked.has(o.id), why: o.why }));
}

/** Marks one answer, with the answer given and the right answer written out for the review. */
function markAnswer(question: GradableQuestion, answer: string | undefined, seed: string) {
  const byId = new Map(question.options.map((o) => [o.id, o]));
  switch (question.kind) {
    case "multi": {
      const chosen = splitAnswer(answer).map((id) => byId.get(id)).filter((o): o is GradableOption => !!o);
      const right = question.options.filter((o) => o.isCorrect);
      return {
        choices: choicesOf(question, new Set(chosen.map((o) => o.id))),
        isCorrect: chosen.length === right.length && chosen.every((o) => o.isCorrect),
        selected: chosen.length ? chosen.map((o) => o.text).join(" · ") : null,
        correct: right.map((o) => o.text).join(" · "),
      };
    }
    case "order": {
      const chosen = splitAnswer(answer).map((id) => byId.get(id));
      const right = correctOrder(question);
      return {
        isCorrect: chosen.length === right.length && chosen.every((o, index) => o?.id === right[index].id),
        selected: chosen.some(Boolean) ? chosen.map((o, index) => `${index + 1}. ${o?.text ?? "(empty)"}`).join(" · ") : null,
        correct: right.map((o, index) => `${index + 1}. ${o.text}`).join(" · "),
      };
    }
    case "match": {
      const pairs = matchPairs(answer);
      const targetText = new Map(question.options.map((o) => [targetId(seed, o.id), o.match ?? ""]));
      const given = Object.keys(pairs).length > 0;
      return {
        isCorrect: question.options.every((o) => pairs[o.id] === targetId(seed, o.id)),
        selected: given ? question.options.map((o) => `${o.text} → ${targetText.get(pairs[o.id]) ?? "(empty)"}`).join(" · ") : null,
        correct: question.options.map((o) => `${o.text} → ${o.match}`).join(" · "),
      };
    }
    default: {
      const selected = byId.get(answer ?? "") ?? null;
      return {
        choices: choicesOf(question, new Set(selected ? [selected.id] : [])),
        isCorrect: !!selected?.isCorrect,
        selected: selected?.text ?? null,
        correct: question.options.find((o) => o.isCorrect)!.text,
      };
    }
  }
}

/**
 * Grades answers ({questionId: answer}, written as in lib/assessments/kinds.ts); unanswered
 * questions count as wrong. seed: the one the questions were shown with (match questions need it).
 */
export function grade(questions: GradableQuestion[], answers: Record<string, string>, seed = "") {
  let correctCount = 0;
  const domains = new Map<string, { correct: number; total: number }>();
  const results = questions.map((question) => {
    const mark = markAnswer(question, answers[question.id], seed);
    const isCorrect = mark.isCorrect;
    if (isCorrect) correctCount++;
    if (question.domain) {
      const entry = domains.get(question.domain) ?? { correct: 0, total: 0 };
      entry.total++;
      if (isCorrect) entry.correct++;
      domains.set(question.domain, entry);
    }
    return {
      questionId: question.id,
      question: question.text,
      domain: question.domain,
      selectedOptionText: mark.selected,
      correctOptionText: mark.correct,
      isCorrect,
      explanation: question.explanation,
      choices: "choices" in mark ? mark.choices : [],
    };
  });
  const total = questions.length;
  return {
    correctCount,
    totalQuestions: total,
    score: total ? Math.round((correctCount / total) * 100) : 0,
    results,
    domainScores: [...domains].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([code, value]) => ({ code, ...value })),
  };
}

/**
 * Whether a question can be asked: single, at least two options and exactly one correct; multi,
 * at least three options and two or more correct (not all); order, at least three items in distinct
 * places; match, at least two items, each with its own partner.
 */
export function isUsable(question: { kind?: string; options: { isCorrect: boolean; position?: number; match?: string | null }[] }) {
  const { options } = question;
  const correct = options.filter((option) => option.isCorrect).length;
  switch (question.kind ?? "single") {
    case "multi":
      return options.length >= 3 && correct >= 2 && correct < options.length;
    case "order":
      return options.length >= 3 && new Set(options.map((option) => option.position)).size === options.length;
    case "match":
      return options.length >= 2 && options.every((option) => option.match) && new Set(options.map((option) => option.match)).size === options.length;
    case "single":
      return options.length >= 2 && correct === 1;
    default:
      return false;
  }
}

/** Prisma select for a question with what grading and domains need. */
export const gradableSelect = {
  id: true,
  text: true,
  explanation: true,
  kind: true,
  options: { select: { id: true, text: true, isCorrect: true, position: true, match: true, why: true } },
  objectives: { select: { objective: { select: { code: true } } } },
} as const;

export function toGradable(question: {
  id: string;
  text: string;
  explanation: string;
  kind: string;
  options: GradableOption[];
  objectives: { objective: { code: string } }[];
}): GradableQuestion {
  return {
    id: question.id,
    text: question.text,
    explanation: question.explanation,
    kind: (["multi", "order", "match"].includes(question.kind) ? question.kind : "single") as QuestionKind,
    options: question.options,
    domain: domainOfCodes(question.objectives.map((link) => link.objective.code)),
  };
}

export const safeJson = <T,>(value: string | null | undefined, fallback: T): T => {
  try {
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
};

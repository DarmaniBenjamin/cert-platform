import "server-only";
import { randomInt } from "node:crypto";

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

export type GradableQuestion = {
  id: string;
  text: string;
  explanation: string;
  domain: string | null;
  options: { id: string; text: string; isCorrect: boolean }[];
};

/** Grades answers ({questionId: optionId}); unanswered questions count as wrong. */
export function grade(questions: GradableQuestion[], answers: Record<string, string>) {
  let correctCount = 0;
  const domains = new Map<string, { correct: number; total: number }>();
  const results = questions.map((question) => {
    const correctOption = question.options.find((option) => option.isCorrect)!;
    const selected = question.options.find((option) => option.id === answers[question.id]) ?? null;
    const isCorrect = !!selected?.isCorrect;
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
      selectedOptionText: selected?.text ?? null,
      correctOptionText: correctOption.text,
      isCorrect,
      explanation: question.explanation,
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

/** A question is usable when it has at least two options and exactly one correct one. */
export const isUsable = (question: { options: { isCorrect: boolean }[] }) =>
  question.options.length >= 2 && question.options.filter((option) => option.isCorrect).length === 1;

/** Prisma select for a question with what grading and domains need. */
export const gradableSelect = {
  id: true,
  text: true,
  explanation: true,
  options: { select: { id: true, text: true, isCorrect: true } },
  objectives: { select: { objective: { select: { code: true } } } },
} as const;

export function toGradable(question: {
  id: string;
  text: string;
  explanation: string;
  options: { id: string; text: string; isCorrect: boolean }[];
  objectives: { objective: { code: string } }[];
}): GradableQuestion {
  return {
    id: question.id,
    text: question.text,
    explanation: question.explanation,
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

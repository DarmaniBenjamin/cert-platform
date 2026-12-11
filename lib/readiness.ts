import "server-only";
import { prisma } from "@/lib/prisma";
import { domainOfCodes, parseWeights, safeJson } from "@/lib/assessments/exam";
import { lessonHref } from "@/lib/assessments/study";

/** How many recent mock exam attempts count towards readiness: recent work shows where you are now. */
const RECENT_EXAMS = 5;
/** Below this many answered exam questions in a domain, its exam accuracy isn't trusted yet. */
const MIN_ANSWERS = 10;

export type DomainReadiness = {
  code: string;
  title: string;
  /** Share of the real exam, in percent. */
  weight: number;
  lessons: { done: number; total: number };
  /** Recent mock exam results for the domain; null when there are too few answers to judge. */
  exam: { correct: number; total: number } | null;
  /** 0 to 100. */
  score: number;
  next: { number: string; title: string; href: string }[];
  topicExam: { id: string; title: string } | null;
};

export type Verdict = "ready" | "close" | "building" | "start";

/**
 * Exam readiness for one course, per exam domain:
 * - lessons: the share of the domain's lessons completed;
 * - exams: accuracy in the domain across the last few mock exams (questions and lab tasks).
 * score = 35% lessons + 65% exams. Without enough exam answers a domain counts lessons at half
 * weight only (at most 50%), because finishing lessons alone doesn't prove exam readiness.
 * Null for a course with no weighted full mock exam (nothing to be ready for).
 */
export async function courseReadiness(studentId: string, courseId: string) {
  const [course, done, attempts] = await Promise.all([
    prisma.course.findUnique({
      where: { id: courseId },
      select: {
        slug: true,
        name: true,
        objectives: { where: { code: { endsWith: ".0" } }, select: { code: true, title: true } },
        modules: {
          orderBy: { position: "asc" },
          select: {
            position: true,
            lessons: {
              where: { isPublished: true },
              orderBy: { position: "asc" },
              select: { id: true, title: true, position: true, objectives: { select: { objective: { select: { code: true } } } } },
            },
          },
        },
        assessments: {
          where: { type: "MOCK", isPublished: true },
          orderBy: { createdAt: "asc" },
          select: { id: true, title: true, domainWeights: true, passingScore: true, questionCount: true },
        },
      },
    }),
    prisma.lessonProgress.findMany({ where: { studentId, lesson: { module: { courseId } } }, select: { lessonId: true } }),
    prisma.assessmentAttempt.findMany({
      where: { studentId, assessment: { courseId, type: "MOCK" }, domainScores: { not: null } },
      orderBy: { createdAt: "desc" },
      take: RECENT_EXAMS,
      select: { assessmentId: true, passed: true, domainScores: true },
    }),
  ]);
  if (!course) return null;

  // The full exam: the mock exam weighted across the most domains (then the longest).
  const weighted = course.assessments.map((a) => ({ ...a, weights: parseWeights(a.domainWeights) ?? {} }));
  const full = [...weighted].sort((a, b) => Object.keys(b.weights).length - Object.keys(a.weights).length || b.questionCount - a.questionCount)[0];
  if (!full || Object.keys(full.weights).length < 2) return null;
  const totalWeight = Object.values(full.weights).reduce((sum, w) => sum + w, 0);
  const titles = new Map(course.objectives.map((o) => [o.code, o.title]));
  const completed = new Set(done.map((row) => row.lessonId));

  // Recent exam accuracy per domain.
  const examByDomain = new Map<string, { correct: number; total: number }>();
  for (const attempt of attempts) {
    for (const entry of safeJson<{ code: string; correct: number; total: number }[]>(attempt.domainScores, [])) {
      const sum = examByDomain.get(entry.code) ?? { correct: 0, total: 0 };
      sum.correct += entry.correct;
      sum.total += entry.total;
      examByDomain.set(entry.code, sum);
    }
  }

  const domains: DomainReadiness[] = Object.keys(full.weights)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((code) => {
      const lessons = course.modules.flatMap((mod) =>
        mod.lessons
          .filter((lesson) => domainOfCodes(lesson.objectives.map((link) => link.objective.code)) === code)
          .map((lesson) => ({ ...lesson, number: `${mod.position}.${lesson.position}` }))
      );
      const doneCount = lessons.filter((lesson) => completed.has(lesson.id)).length;
      const coverage = lessons.length ? doneCount / lessons.length : 0;
      const exam = examByDomain.get(code);
      const trusted = exam && exam.total >= MIN_ANSWERS ? exam : null;
      const score = Math.round(100 * (trusted ? 0.35 * coverage + 0.65 * (trusted.correct / trusted.total) : 0.5 * coverage));
      const topic = weighted.find((a) => Object.keys(a.weights).length === 1 && a.weights[code]);
      return {
        code,
        title: titles.get(code) ?? `Domain ${code}`,
        weight: Math.round((full.weights[code] / totalWeight) * 100),
        lessons: { done: doneCount, total: lessons.length },
        exam: trusted,
        score,
        next: lessons
          .filter((lesson) => !completed.has(lesson.id))
          .slice(0, 3)
          .map((lesson) => ({ number: lesson.number, title: lesson.title, href: lessonHref(course.slug, lesson.id) })),
        topicExam: topic ? { id: topic.id, title: topic.title } : null,
      };
    });

  const overall = Math.round(domains.reduce((sum, d) => sum + d.score * full.weights[d.code], 0) / totalWeight);
  const fullAttempts = attempts.filter((a) => a.assessmentId === full.id);
  const fullPasses = fullAttempts.filter((a) => a.passed).length;
  const weakest = [...domains].sort((a, b) => a.score - b.score)[0];
  const verdict: Verdict =
    overall >= 85 && domains.every((d) => d.score >= 75) && fullPasses >= 2 ? "ready" : overall >= 70 ? "close" : overall >= 30 ? "building" : "start";

  return {
    course: { slug: course.slug, name: course.name },
    overall,
    verdict,
    domains,
    weakest,
    fullExam: { id: full.id, title: full.title, passingScore: full.passingScore, recentAttempts: fullAttempts.length, recentPasses: fullPasses },
    examsCounted: attempts.length,
  };
}
